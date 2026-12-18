<p align="center">
  <a href="./README.md">English</a> |
  <strong>中文</strong>
</p>

<br>

<p align="center">
  <img src="./frontend/public/favicon.png" width="160" alt="TaskWatch logo" />
</p>

# TaskWatch

TaskWatch 是一個以看板為核心的專案管理系統，支援多人協作與三層權限控制。使用者只要輸入專案描述，系統就能透過 Gemini AI 自動生成看板、欄位與任務；也可以手動建立看板，透過拖曳管理任務進度。前端使用 Vue 3 + TypeScript，後端以 NestJS + Prisma 提供 REST API，採前後端分離架構。

**Live Demo:** [https://taskwatch-chi.vercel.app](https://taskwatch-chi.vercel.app)（登入頁可選擇「以訪客身分快速體驗」，免註冊即可試用主要功能）

## 核心功能演示

https://github.com/user-attachments/assets/16bfd751-3574-499b-9911-d11b6ee384d7

---

## 核心功能

- **AI 看板生成** — 輸入專案描述，由 Gemini 自動生成看板結構、欄位與任務
- **看板管理** — 建立看板、重新命名、搜尋、最近建立看板、封存、復原與刪除看板
- **成員協作** — 搜尋名稱或 Email，將既有的 Email 註冊使用者加入看板、指派角色、管理成員、離開看板；Google 登入帳號與訪客帳號目前無法被加入看板（避免測試 google 帳號的使用者給其他測試者看到）
- **欄位與任務管理** — 欄位拖曳排序；任務支援跨欄拖曳、優先級、截止日與描述
- **權限控制** — ADMIN / MEMBER / GUEST 三種看板角色，加上 owner 與任務建立者的關係型規則
- **會員系統** — Email / 密碼註冊登入、Google ID Token 登入、免註冊訪客模式；新使用者在正常情況下會自動建立 3 個範例看板，立即體驗主要功能

---

## 技術棧

| 層級             | 技術                                                                                          |
| ---------------- | --------------------------------------------------------------------------------------------- |
| Frontend         | Vue 3.5、TypeScript、Vite 8、Tailwind CSS 4、Pinia、Vue Router、vue-draggable-plus            |
| Backend          | NestJS 11、Prisma 7、Passport JWT、Google Auth Library、class-validator、Swagger              |
| Database / Cache | MySQL 8.4、Redis 8.6（本機 Docker Compose 版本；限流儲存與 AI 用量計數）                      |
| AI               | Gemini（`gemini-3.5-flash-lite`，透過 `@google/genai` 整合）                                  |
| Infrastructure   | Vercel（前端）、Railway（後端、MySQL、Redis）、pnpm workspace、Docker Compose（本機基礎設施） |

---

## 系統架構

![System Architecture](./docs/system_architecture.png)

## 部署架構

![Deployment Architecture](./docs/deployment_architecture.png)

- 前端 SPA 部署於 Vercel，後端、MySQL、Redis 部署於 Railway
- 本機開發時 MySQL 與 Redis 改由 Docker Compose 啟動，前後端在本機執行（Docker Compose 不含 app 本身）

---

## 權限模型

TaskWatch 的權限分成兩層：

- **角色權限矩陣（RBAC）** — 後端依照 ADMIN / MEMBER / GUEST 決定可執行的動作，檢查每個 API 是否可執行。
- **關係型規則** — 不只看角色權限，也看使用者與看板、任務之間的關係。例如刪除看板僅限 owner（判斷是看板擁有者的關係，不只是 ADMIN 角色）；刪除任務除了 ADMIN，MEMBER 建立者本人也可以執行，但 GUEST 不可以。

| 動作                              |     ADMIN     |    MEMBER     |     GUEST     |
| --------------------------------- | :-----------: | :-----------: | :-----------: |
| 查看看板與成員                    |      ✅       |      ✅       |      ✅       |
| 建立欄位                          |      ✅       |      ✅       |      ❌       |
| 重新命名 / 刪除 / 排序欄位        |      ✅       |      ❌       |      ❌       |
| 建立 / 編輯 / 移動任務            |      ✅       |      ✅       |      ❌       |
| 刪除任務                          |      ✅       |   僅建立者    |      ❌       |
| 編輯看板名稱、封存 / 復原         |      ✅       |      ❌       |      ❌       |
| 搜尋 / 邀請 / 調整角色 / 移除成員 |      ✅       |      ❌       |      ❌       |
| 刪除看板                          |   僅 owner    |      ❌       |      ❌       |
| 離開看板                          | 非 owner 可以 | 非 owner 可以 | 非 owner 可以 |

邊界與安全規則：

- 看板層級授權：同一位使用者在不同看板能有不同角色；後端依照角色權限及關係型規則，檢查其操作權限，並驗證該欄位與移動任務是否屬於該看板，避免跨看板存取資源
- 封存唯讀：看板封存後進入唯讀狀態，僅允許瀏覽、ADMIN 復原與 owner 刪除；欄位、任務及成員等寫入操作（包括離開看板與移除成員）都會被擋下，避免封存期間資料或成員關係改變，確保復原後回到封存當下的狀態
- owner 與 ADMIN：建立看板時，owner 同時被加為 ADMIN；owner 的 ADMIN 角色不可變更、不可被移除，避免該看板失去管理員；非 owner 的 ADMIN 不能調整或移除其他 ADMIN，只有 owner 可以，避免管理員之間互相奪權
- 資料保護：非成員以看板 ID 直接存取時一律回傳 404，避免確認看板是否存在；成員權限不足則回傳 403，明確表示是權限問題

---

## AI 看板生成

<img width="960" alt="AI 看板生成" src="https://github.com/user-attachments/assets/5fc49b00-0f4f-4fb6-8326-021a3bed32b1" />

`POST /ai/generate` 將使用者輸入的專案描述交給 Gemini，透過 `responseSchema` 要求模型輸出結構化 JSON（看板名稱、欄位、任務含優先級與截止日），讓結果能依照自定義結構解析並寫入資料庫。

生成流程：

1. Redis 先以 `INCR` 計數；超過額度時以 `DECR` 退還該次計數，並回傳 429
2. Gemini structured output 生成看板結構
3. 解析結果並正規化日期：有提供日期且為過去或非法日期時調整為今天（以 Asia/Taipei 判斷）；未提供日期時保留 `null`
4. 以 Prisma transaction 一次寫入 Board、owner 的 ADMIN 成員關係、Columns 與 Tasks，任何一步失敗就全部 Rollback，避免留下不完整的看板

額度控制：

- 以 Redis `INCR` + `EXPIRE` 實作 fixed window（固定視窗） 計數器，從第一次計數時開始記算 24 小時，每輪使用上限 5 次
- 生成或資料庫交易失敗時會退還該次額度，避免系統異常而消耗使用者配額
- `GET /ai/usage` 回傳已用次數、剩餘額度、使用上限與距離重置的秒數

---

## 驗證與安全性

支援三種登入方式：Email / 密碼、Google ID Token、訪客模式。

- **Access Token + Refresh Token** — Access Token 效期由 `JWT_EXPIRES_IN` 控制（設定為 15 分鐘），只存在前端記憶體，不寫入 localStorage；Refresh Token 為不透明隨機字串，存放於 httpOnly Cookie；正式環境因前後端跨站部署，設定為 SameSite=None; Secure
- **Token Rotation + Reuse Detection** — 每次刷新都會作廢舊 Refresh Token 並發放新的；若已作廢的 token 在 10 秒寬限期（避免多分頁競態被誤判為遭竊）後再次出現，視為可能遭竊，會刪除該使用者所有 Refresh Token 並要求重新登入。
- **Refresh Token 雜湊儲存** — 資料庫只保存 SHA-256 雜湊，不保存原始 token
- **密碼雜湊** — 使用 bcrypt；DTO 限制密碼長度為 8–72 字元
- **請求驗證** — 全域 `ValidationPipe` 啟用 `whitelist` 與 `forbidNonWhitelisted`，拒絕 DTO 未定義的欄位；環境變數以 Joi schema 於啟動時驗證
- **速率限制** — 使用 Redis 作為 Throttler storage，支援後端多實例擴展（如果未來流量變大有多個後端實例）；登入 10 次 / 15 分鐘、註冊 10 次 / 1 小時、全域預設 100 次 / 60 秒
- **安全標頭與 CORS** — 使用 Helmet 設定 HTTP 安全標頭；CORS 僅允許 CORS_ORIGIN 指定的前端來源，並允許其攜帶 Cookie 呼叫 API

---

## 資料庫設計 (ERD)

以下為簡化 ERD，省略建立／更新時間等欄位：

```mermaid
erDiagram
  User ||--o{ Board : "owns"
  User ||--o{ BoardMember : "joins"
  User ||--o{ Task : "creates"
  User ||--o{ RefreshToken : "has"
  Board ||--o{ BoardMember : "has"
  Board ||--o{ Column : "has"
  Column ||--o{ Task : "has"

  User {
    Int id PK
    String name
    String email UK
    AuthProvider authProvider "EMAIL / GOOGLE"
    String passwordHash "nullable"
    String googleId UK "nullable"
  }
  Board {
    Int id PK
    Int ownerId FK
    String name
    DateTime archivedAt "nullable"
  }
  BoardMember {
    Int id PK
    Int boardId FK
    Int userId FK
    BoardRole role "ADMIN / MEMBER / GUEST"
  }
  Column {
    Int id PK
    Int boardId FK
    String name
    Int position
  }
  Task {
    Int id PK
    Int columnId FK
    String title
    String description "nullable"
    Priority priority "LOW / MEDIUM / HIGH"
    Date dueDate "nullable"
    Int position
    Int createdBy FK
  }
  RefreshToken {
    Int id PK
    Int userId FK
    String tokenHash UK "SHA-256 hex"
    DateTime expiresAt
    DateTime revokedAt "nullable"
  }
```

---

## API 設計

API Docs：[TaskWatch API Docs](https://taskwatch-production.up.railway.app/api/docs)

設計原則：

- 除註冊、登入、Google 登入、Refresh Token 換發與健康檢查外，所有端點都需要 `Authorization: Bearer <accessToken>`
- 有回傳 body 的成功回應統一包裝為 `{ success, data, statusCode }`（`204 No Content` 端點不回傳 body），錯誤回應為 `{ success, code, message, timestamp, path }`
- 資源層級授權：非成員回傳 404、權限不足回傳 403

代表性端點：

| Method | Endpoint              | 說明                                                   |
| ------ | --------------------- | ------------------------------------------------------ |
| POST   | `/auth/refresh`       | 以 httpOnly Cookie 換發 Access Token（Token Rotation） |
| GET    | `/boards/:id`         | 取得看板詳情（含欄位、任務與成員）                     |
| POST   | `/boards/:id/members` | 將既有 Email 使用者加入看板並指定角色（ADMIN）         |
| PATCH  | `/tasks/:id/move`     | 拖曳移動任務（跨欄或同欄排序）                         |
| POST   | `/ai/generate`        | 依 prompt 生成看板、欄位與任務                         |
| GET    | `/ai/usage`           | 查詢 AI 用量、剩餘額度與重置秒數                       |

---

## 測試

後端使用 Jest + ts-jest 撰寫單元測試，目前共 74 個，重點覆蓋容易出錯的業務邏輯與邊界條件：

- **AI 看板生成**：日期正規化與時區判斷、每日額度計數、超額回傳 429，以及 Gemini 或資料庫交易失敗時退還額度。
- **驗證與授權**：註冊與 Google 首次登入觸發預設看板建立；角色權限矩陣、非成員回傳 404、權限不足回傳 403，以及 owner／建立者等關係型規則。
- **Refresh Token**：正常輪替、10 秒寬限期內的重放、超過寬限期的重用偵測與全部 session 撤銷，以及資料庫僅保存 SHA-256 雜湊。
- **任務拖曳排序**：同欄與跨欄移動、跳號或重複 position 的重新編號、兩階段更新避免 unique 約束撞號，以及權限、封存與位置範圍等錯誤路徑。

測試以 mock 取代 Prisma、Redis、JWT 與 Gemini，任務排序測試另以記憶體假資料模擬 unique 約束；因此這些屬於單元測試，不包含真實資料庫或 Redis 的整合測試。

```bash
pnpm --filter backend test
```

---

## 本地啟動

環境需求：Node.js 22+（建議）、pnpm 10.28.1（建議透過 Corepack 啟用）、Docker

```bash
git clone https://github.com/henryjheng-dev/taskwatch.git
cd taskwatch
pnpm install

# 設定環境變數（三份 .env，複製後需依各自的 .env.example 填寫，
# 並確認 DB 帳號、密碼、名稱與 DATABASE_URL 互相一致）
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# 啟動 MySQL + Redis 並等待服務就緒，再執行 migration
docker compose up -d --wait
pnpm --filter backend exec prisma generate
pnpm --filter backend exec prisma migrate dev

# 啟動後端（http://localhost:3000，Swagger 在 /api/docs）
pnpm --filter backend start:dev

# 另開終端機啟動前端（http://localhost:5173）
pnpm --filter frontend dev
```

不需要 seed：註冊、Google 首次登入或訪客模式在正常情況下都會自動建立 3 個預設看板。

---
