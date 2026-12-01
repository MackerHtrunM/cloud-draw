# 安全星城 CTF

CTFd 風格的資安解題練習平台。玩家可建立帳號、瀏覽挑戰、提交 flag、查看個人解題進度與排行榜。挑戰目前涵蓋 Web、Crypto、Forensics、OSINT 和 Blue Team。

平台只用於資安教育，不提供下注或金錢交易。請只在授權環境中練習。

## 本機使用

需要 Python 3.9 或更新版本，無需安裝額外套件：

```bash
python3 app.py
```

開啟 <http://127.0.0.1:8000>。註冊和登入會使用 SQLite 儲存；密碼以 PBKDF2 雜湊，登入狀態使用 HttpOnly 工作階段 Cookie。首次註冊時，使用獨立的玩家名稱、電子郵件和至少 10 個字元的密碼。

本機 flag 設定檔位於 `instance/flags.json`，資料庫與設定檔都已加入 `.gitignore`。不要將正式賽事的 flag、帳號或密碼提交到 GitHub。

## GitHub Pages 與 Python 後端

GitHub Pages 只會執行靜態前端，因此線上頁面可以展示挑戰列表和登入介面，但無法建立帳號、驗證 flag 或提供即時排行榜。這些功能要在執行 `app.py` 的 Python 主機上才能使用。

若要公開後端，請使用獨立的 Python 主機，設定 `HOST=0.0.0.0`、`COOKIE_SECURE=1`，並透過主機的環境變數 `CTF_FLAGS_JSON` 設定各題 flag。服務須使用 HTTPS，且不要把 flag 寫入公開原始碼。GitHub Pages 前端目前需要與 Python API 同源；跨網域部署時還需設定 API 網址、Cookie 與 CSRF 防護。

GitHub Pages 已設為從 `main` 分支根目錄發布。推送到 `main` 後會自動更新靜態網站。
