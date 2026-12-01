"""Local CTF learning platform API. GitHub Pages only serves the static UI."""

from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
INSTANCE = ROOT / "instance"
DB_PATH = INSTANCE / "cybercity.sqlite3"
CHALLENGES_PATH = ROOT / "challenges.json"
FLAGS_PATH = INSTANCE / "flags.json"
MAX_BODY = 8192
SESSION_TTL = 60 * 60 * 24 * 14
PASSWORD_ROUNDS = 600_000
STATIC_FILES = {"index.html", "404.html", "style.css", "app.js", "challenges.json", "favicon.svg", "og-image.svg"}
RATE_LIMIT = {}
def load_flags():
    configured = os.environ.get("CTF_FLAGS_JSON")
    if configured:
        flags = json.loads(configured)
    elif FLAGS_PATH.exists():
        with FLAGS_PATH.open(encoding="utf-8") as source:
            flags = json.load(source)
    else:
        raise RuntimeError("Create instance/flags.json locally or set CTF_FLAGS_JSON in the service environment.")
    if not isinstance(flags, dict) or not all(isinstance(k, str) and isinstance(v, str) for k, v in flags.items()):
        raise RuntimeError("CTF_FLAGS_JSON must be a JSON object of challenge IDs and flags.")
    return flags


FLAGS = load_flags()


def db_connect():
    connection = sqlite3.connect(DB_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_db():
    INSTANCE.mkdir(parents=True, exist_ok=True)
    with db_connect() as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL COLLATE NOCASE UNIQUE,
                email TEXT NOT NULL COLLATE NOCASE UNIQUE,
                salt BLOB NOT NULL,
                password_hash BLOB NOT NULL,
                created_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS solves (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                challenge_id TEXT NOT NULL,
                points INTEGER NOT NULL,
                solved_at INTEGER NOT NULL,
                UNIQUE(user_id, challenge_id)
            );
            CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
            CREATE INDEX IF NOT EXISTS solves_user ON solves(user_id);
        """)
        db.execute("DELETE FROM sessions WHERE expires_at < ?", (int(time.time()),))


def read_challenges():
    with CHALLENGES_PATH.open(encoding="utf-8") as source:
        return json.load(source)["challenges"]


def hash_password(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PASSWORD_ROUNDS)


def session_cookie(token, max_age=SESSION_TTL):
    secure = "; Secure" if os.environ.get("COOKIE_SECURE") == "1" else ""
    return f"ctf_session={token}; HttpOnly; SameSite=Lax; Path=/; Max-Age={max_age}{secure}"


class CyberCityHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_json(self, status, payload, cookie=None):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        if self.headers.get_content_type() != "application/json":
            raise ValueError("請使用 JSON 格式提交資料。")
        size = int(self.headers.get("Content-Length", "0"))
        if size < 1 or size > MAX_BODY:
            raise ValueError("請求內容大小不正確。")
        payload = json.loads(self.rfile.read(size))
        if not isinstance(payload, dict):
            raise ValueError("請求內容格式不正確。")
        return payload

    def client_key(self, action):
        return f"{self.client_address[0]}:{action}"

    def rate_limited(self, action, limit=10, window=900):
        now = time.time()
        key = self.client_key(action)
        attempts = [stamp for stamp in RATE_LIMIT.get(key, []) if now - stamp < window]
        if len(attempts) >= limit:
            RATE_LIMIT[key] = attempts
            return True
        attempts.append(now)
        RATE_LIMIT[key] = attempts
        return False

    def current_user(self, db):
        cookie = SimpleCookie(self.headers.get("Cookie", ""))
        morsel = cookie.get("ctf_session")
        if not morsel:
            return None
        token_hash = hashlib.sha256(morsel.value.encode("ascii", "ignore")).hexdigest()
        row = db.execute("""
            SELECT users.id, users.name, users.email
            FROM sessions JOIN users ON users.id = sessions.user_id
            WHERE sessions.token_hash = ? AND sessions.expires_at > ?
        """, (token_hash, int(time.time()))).fetchone()
        if not row:
            return None
        return self.serialize_user(db, row["id"])

    @staticmethod
    def serialize_user(db, user_id):
        user = db.execute("SELECT id, name, email FROM users WHERE id = ?", (user_id,)).fetchone()
        if not user:
            return None
        score = db.execute("SELECT COALESCE(SUM(points), 0) AS score, COUNT(*) AS solves FROM solves WHERE user_id = ?", (user_id,)).fetchone()
        solved = db.execute("SELECT challenge_id FROM solves WHERE user_id = ?", (user_id,)).fetchall()
        return {"id": user["id"], "name": user["name"], "email": user["email"], "score": score["score"], "solves": score["solves"], "solved": [row["challenge_id"] for row in solved]}

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            return self.send_json(200, {"ok": True, "auth": "enabled"})
        if path == "/api/challenges":
            return self.send_json(200, {"challenges": read_challenges()})
        if path == "/api/me":
            with db_connect() as db:
                return self.send_json(200, {"user": self.current_user(db)})
        if path == "/api/scoreboard":
            with db_connect() as db:
                rows = db.execute("""
                    SELECT users.name, SUM(solves.points) AS score,
                           COUNT(solves.id) AS solves, MIN(solves.solved_at) AS first_solve
                    FROM users JOIN solves ON solves.user_id = users.id
                    GROUP BY users.id
                    ORDER BY score DESC, first_solve ASC, users.name COLLATE NOCASE ASC
                    LIMIT 50
                """).fetchall()
                return self.send_json(200, {"entries": [{"name": row["name"], "score": row["score"], "solves": row["solves"]} for row in rows]})
        relative = path.lstrip("/") or "index.html"
        if relative not in STATIC_FILES:
            return self.send_error(404, "Not found")
        self.path = "/" + relative
        return super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        try:
            payload = self.read_json()
        except (ValueError, json.JSONDecodeError, UnicodeDecodeError):
            return self.send_json(400, {"error": "請求內容格式不正確。"})

        if path in {"/api/login", "/api/register"} and self.rate_limited(path, limit=8):
            return self.send_json(429, {"error": "嘗試次數過多，請稍後再試。"})
        if path == "/api/submit" and self.rate_limited(path, limit=30, window=60):
            return self.send_json(429, {"error": "提交次數過多，請稍後再試。"})

        if path == "/api/register":
            name = str(payload.get("name", "")).strip()
            email = str(payload.get("email", "")).strip().lower()
            password = payload.get("password", "")
            if not re.fullmatch(r"[A-Za-z0-9_]{3,20}", name):
                return self.send_json(400, {"error": "玩家名稱需為 3 到 20 個英數字或底線。"})
            if len(email) > 254 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
                return self.send_json(400, {"error": "請輸入有效的電子郵件地址。"})
            if not isinstance(password, str) or len(password) < 10 or len(password) > 128:
                return self.send_json(400, {"error": "密碼長度需介於 10 到 128 個字元。"})
            salt = secrets.token_bytes(16)
            user_id = secrets.token_urlsafe(18)
            try:
                with db_connect() as db:
                    db.execute("INSERT INTO users (id, name, email, salt, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)", (user_id, name, email, salt, hash_password(password, salt), int(time.time())))
                    user = self.serialize_user(db, user_id)
                    token = secrets.token_urlsafe(32)
                    db.execute("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", (hashlib.sha256(token.encode()).hexdigest(), user_id, int(time.time()) + SESSION_TTL))
                return self.send_json(201, {"user": user}, session_cookie(token))
            except sqlite3.IntegrityError:
                return self.send_json(409, {"error": "這個玩家名稱或電子郵件已經註冊。"})

        if path == "/api/login":
            email = str(payload.get("email", "")).strip().lower()
            password = payload.get("password", "")
            if not isinstance(password, str) or len(email) > 254 or len(password) > 128:
                return self.send_json(401, {"error": "電子郵件或密碼不正確。"})
            with db_connect() as db:
                row = db.execute("SELECT id, salt, password_hash FROM users WHERE email = ? COLLATE NOCASE", (email,)).fetchone()
                if not row or not hmac.compare_digest(hash_password(password, row["salt"]), row["password_hash"]):
                    return self.send_json(401, {"error": "電子郵件或密碼不正確。"})
                token = secrets.token_urlsafe(32)
                db.execute("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", (hashlib.sha256(token.encode()).hexdigest(), row["id"], int(time.time()) + SESSION_TTL))
                user = self.serialize_user(db, row["id"])
            return self.send_json(200, {"user": user}, session_cookie(token))

        if path == "/api/logout":
            cookie = SimpleCookie(self.headers.get("Cookie", ""))
            morsel = cookie.get("ctf_session")
            if morsel:
                token_hash = hashlib.sha256(morsel.value.encode("ascii", "ignore")).hexdigest()
                with db_connect() as db:
                    db.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))
            return self.send_json(200, {"ok": True}, session_cookie("", 0))

        if path == "/api/submit":
            with db_connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.send_json(401, {"error": "登入後才能提交 flag。"})
                challenge_id = payload.get("challengeId")
                submitted_flag = payload.get("flag")
                if not isinstance(challenge_id, str) or not isinstance(submitted_flag, str) or len(submitted_flag) > 256:
                    return self.send_json(400, {"error": "提交內容格式不正確。"})
                challenge = next((item for item in read_challenges() if item["id"] == challenge_id), None)
                expected_flag = FLAGS.get(challenge_id)
                if not challenge or not expected_flag:
                    return self.send_json(404, {"error": "找不到這個挑戰。"})
                if not hmac.compare_digest(submitted_flag.strip(), expected_flag):
                    return self.send_json(200, {"correct": False})
                try:
                    db.execute("INSERT INTO solves (user_id, challenge_id, points, solved_at) VALUES (?, ?, ?, ?)", (user["id"], challenge_id, challenge["points"], int(time.time())))
                except sqlite3.IntegrityError:
                    refreshed = self.serialize_user(db, user["id"])
                    return self.send_json(200, {"correct": True, "alreadySolved": True, "points": 0, "user": refreshed})
                refreshed = self.serialize_user(db, user["id"])
                return self.send_json(200, {"correct": True, "points": challenge["points"], "user": refreshed})

        return self.send_json(404, {"error": "找不到這個 API。"})

    def log_message(self, format, *args):
        # Do not log login fields, submitted flags, or request bodies.
        super().log_message(format, *args)


if __name__ == "__main__":
    initialize_db()
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer((host, port), CyberCityHandler)
    print(f"安全星城 CTF：http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("伺服器已停止。")
        server.server_close()
