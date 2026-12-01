# 安全星城 Cyber City

一個仿遊戲大廳風格的資安教育網站，用互動情境練習辨識釣魚訊息、設定密碼、多因素驗證、個資保護和公共 Wi-Fi 安全。

網站沒有下注、付費抽獎、真實賭博或可兌換的虛擬貨幣。答題進度只存在使用者的瀏覽器。

## 本機執行

需要 Python 3.9 或更新版本，不需要安裝額外套件：

```bash
python3 app.py
```

開啟 <http://127.0.0.1:8000>。本機 Python 服務提供 `GET /api/health`、`GET /api/missions` 和 `POST /api/answer`；前端會使用 API 驗證答案。

## 部署到 GitHub Pages

GitHub Pages 只會執行靜態網站，不會執行 Python。網站前端因此也支援直接讀取 `missions.json` 並在瀏覽器判斷答案。到 GitHub 儲存庫的 **Settings → Pages → Build and deployment**，將來源設為 **Deploy from a branch**，選擇 `main` 的 `/(root)` 後儲存；之後推送更新就會自動發布。

若需要在公開網站使用 Python API，請另外將 `app.py` 部署至可執行 Python 的主機，並調整前端 API 網址；目前 GitHub Pages 版本不需要 Python 服務即可完整遊玩。
