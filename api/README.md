# 寶圖房間 API

## 本機開發

在 `api/` 使用 Node.js 24 安裝依賴，再啟動本機 Worker。

```sh
npm ci
npm run dev
```

Worker 在 `localhost:8787`。靜態網站從專案根目錄以 HTTP 開在 `localhost:8000` 或 `localhost:8080`。用 `npm test` 跑 API 回歸測試。

## 部署與遷移

Cloudflare Workers 的 **Settings > Build** 需要設定以下值。這些值儲存在 Cloudflare 帳戶。

| 欄位 | 值 |
| --- | --- |
| Root directory | `api` |
| Build command | 留空 |
| Deploy command | `npm run deploy` |
| Non-production branch deploy command | `npm run check:deploy` |

協調前端與 Worker 的切換。新版 API 要求私密成員憑證，舊前端的寫入會遭拒絕。首次套用 `v1-treasure-room-sqlite` 時用 `npm run deploy`。尚未套用的 Durable Object migration 會讓 `wrangler versions upload` 回傳錯誤 10211。兩個環境的 dry-run 只驗證本機 bundle 與設定。

舊 KV 隊伍維持唯讀直到原有 TTL 到期。玩家可保存寶圖並建立新隊伍。遷移期間請保留 `TREASURE_ROOMS` binding；待舊資料到期後再移除回退路徑。

## API 契約

所有請求需允許的 Origin，JSON body 需 `Content-Type: application/json`。可寫入房間的 mutation 需私密 `Authorization: Bearer <memberToken>`；建立／加入無須 token。

| 路由 | Body | 成功回覆 |
| --- | --- | --- |
| `POST /api/rooms` | `{memberNickname?, clientRequestId, initialMaps?}` | `{...room, memberId, memberToken}` |
| `POST /api/rooms/:code/join` | `{memberNickname?, clientRequestId, initialMaps?}` | `{room, newMember, memberId, memberToken}` |
| `GET /api/rooms/:code` | 無 | `room`，不含私密憑證 |
| `PUT /api/rooms/:code` | `{clientRequestId, operations?, nickname?}` | 更新後 `room` |
| `POST /api/rooms/:code/leave` | `{clientRequestId?}` | `room`，最後一人離開回 `{message, revision}` |
| `POST /api/rooms/:code/remove-member` | `{targetMemberId, clientRequestId?}` | 更新後 `room` |
| `POST /api/cleanup` | 無 | 說明過期由 alarm 處理，無需手動掃描 |

`clientRequestId` 是 `crypto.randomUUID()` 產生的 UUID v4；一次操作只生成一次，網路重試重用。create／join request ID 可恢復該次私密憑證，因此不可公開。

```json
{
  "clientRequestId": "1e7d89a5-f2a1-44e8-9300-5dd49f057cc2",
  "operations": [
    {"type": "add", "map": {"id": "tm_007", "type": "g17", "x": 12.3, "y": 24.5, "zone": "Urqopacha"}},
    {"type": "remove", "id": "tm_008"}
  ]
}
```

`initialMaps` 使用與 add 相同的 map 結構。相同 map ID 的 add 不覆寫既存寶圖。所有寶圖歸屬與新增時間由伺服器設定。

`room` 包含 `roomCode`、`createdAt`、`lastActivityAt`、`creatorId`、`members`、`treasureMaps`、單調遞增的 `revision`。一間房間最多 8 人／8 張寶圖；PUT 每批最多 16 個操作。

錯誤回覆為 `{error, code}`。常見狀態：400 輸入／容量錯誤、401 token 缺少／失效、403 權限不足、404 房間不存在／過期、409 request ID 已完成或舊房需重建、413 body 超過 16 KiB。舊房 `409 ROOM_RECREATE_REQUIRED` 另附完整唯讀 `room`，供前端保留在個人清單。
