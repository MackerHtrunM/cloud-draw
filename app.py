"""Tiny local Python API for the Cyber City learning game.

GitHub Pages serves the static JavaScript experience. This standard-library
server is for local development and provides the same missions plus answer
validation at /api/answer.
"""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
MISSIONS_FILE = ROOT / "missions.json"
MAX_BODY_BYTES = 4096
STATIC_FILES = {"index.html", "style.css", "app.js", "missions.json", "favicon.svg"}


def read_missions():
    with MISSIONS_FILE.open(encoding="utf-8") as source:
        return json.load(source)


class CyberCityHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            return self.send_json(200, {"ok": True, "service": "cyber-city"})
        if path == "/api/missions":
            return self.send_json(200, read_missions())
        relative = path.lstrip("/") or "index.html"
        if relative not in STATIC_FILES:
            return self.send_error(404, "Not found")
        self.path = "/" + relative
        return super().do_GET()

    def do_POST(self):
        if urlparse(self.path).path != "/api/answer":
            return self.send_json(404, {"error": "找不到這個 API。"})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size < 1 or size > MAX_BODY_BYTES:
                return self.send_json(413, {"error": "請求內容大小不正確。"})
            payload = json.loads(self.rfile.read(size))
            mission_id = payload.get("missionId")
            question_index = payload.get("questionIndex")
            selected = payload.get("answer")
            if not isinstance(mission_id, str) or not isinstance(question_index, int) or isinstance(question_index, bool) or not isinstance(selected, int) or isinstance(selected, bool):
                return self.send_json(400, {"error": "答案格式不正確。"})
            mission = next((item for item in read_missions() if item["id"] == mission_id), None)
            if mission is None or not 0 <= question_index < len(mission["questions"]):
                return self.send_json(404, {"error": "找不到這個任務情境。"})
            question = mission["questions"][question_index]
            if not 0 <= selected < len(question["options"]):
                return self.send_json(400, {"error": "答案選項不存在。"})
            return self.send_json(200, {
                "correct": selected == question["answer"],
                "explanation": question["explanation"],
            })
        except (json.JSONDecodeError, UnicodeDecodeError):
            return self.send_json(400, {"error": "請求內容不是有效 JSON。"})
        except (OSError, ValueError):
            return self.send_json(500, {"error": "任務資料暫時無法讀取。"})

    def log_message(self, format, *args):
        # Avoid logging submitted answer bodies or visitor data.
        super().log_message(format, *args)


if __name__ == "__main__":
    address = ("127.0.0.1", 8000)
    print(f"安全星城本機伺服器：http://{address[0]}:{address[1]}")
    ThreadingHTTPServer(address, CyberCityHandler).serve_forever()
