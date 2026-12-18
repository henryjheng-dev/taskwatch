<p align="center">
  <strong>English</strong> |
  <a href="./README.zh-TW.md">中文</a>
</p>

<br>

<p align="center">
  <img src="./frontend/public/favicon.png" width="160" alt="TaskWatch logo" />
</p>

# TaskWatch

TaskWatch is a Kanban-centered project management system that supports multi-user collaboration and three-tier permission control. Users simply enter a project description, and the system automatically generates boards, columns, and tasks via Gemini AI; users can also manually create boards and manage task progress through drag-and-drop. The frontend is built with Vue 3 + TypeScript, and the backend provides a REST API using NestJS + Prisma in a decoupled frontend-backend architecture.

**Live Demo:** [https://taskwatch-chi.vercel.app](https://taskwatch-chi.vercel.app) (On the login page, you can select "Quick Experience as Guest" to try out the main features without registering.)

## Core Feature Demo

https://github.com/user-attachments/assets/16bfd751-3574-499b-9911-d11b6ee384d7

---

## Core Features

- **AI Board Generation** — Enter a project description, and Gemini automatically generates the board structure, columns, and tasks.
- **Board Management** — Create, rename, search, view recently created boards, archive, restore, and delete boards.
- **Member Collaboration** — Search by name or Email to add existing Email-registered users to a board, assign roles, manage members, and leave boards; Google login accounts and guest accounts currently cannot be added to boards (to avoid exposing test Google account users to other testers).
- **Column & Task Management** — Drag-and-drop column reordering; tasks support cross-column drag-and-drop, priority levels, due dates, and descriptions.
- **Permission Control** — Three board roles (ADMIN / MEMBER / GUEST), combined with relationship-based rules for owners and task creators.
- **User System** — Email / password registration and login, Google ID Token login, and registration-free guest mode; under normal circumstances, 3 sample boards are automatically created for new users so they can immediately experience the main features.

---

## Tech Stack

| Layer            | Technology                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| Frontend         | Vue 3.5, TypeScript, Vite 8, Tailwind CSS 4, Pinia, Vue Router, vue-draggable-plus               |
| Backend          | NestJS 11, Prisma 7, Passport JWT, Google Auth Library, class-validator, Swagger                 |
| Database / Cache | MySQL 8.4, Redis 8.6 (local Docker Compose version; rate-limit storage and AI usage counting)    |
| AI               | Gemini (`gemini-3.5-flash-lite`, integrated via `@google/genai`)                                 |
| Infrastructure   | Vercel (frontend), Railway (backend, MySQL, Redis), pnpm workspace, Docker Compose (local infra) |

---

## System Architecture

![System Architecture](./docs/system_architecture.png)

## Deployment Architecture

![Deployment Architecture](./docs/deployment_architecture.png)

- The frontend SPA is deployed on Vercel, while the backend, MySQL, and Redis are deployed on Railway.
- During local development, MySQL and Redis are started via Docker Compose, and the frontend and backend run locally (Docker Compose does not include the app itself).

---

## Permission Model

TaskWatch's permissions are divided into two layers:

- **Role-Based Access Control (RBAC)** — The backend determines allowed actions based on ADMIN / MEMBER / GUEST roles and checks whether each API call is permitted.
- **Relationship-Based Rules** — In addition to role permissions, the system checks the relationship between the user, the board, and the task. For example, deleting a board is restricted to the owner (checking the board ownership relationship, not just the ADMIN role); deleting a task can be performed by ADMINs and the MEMBER who created it, but not by GUESTs.

| Action                                 |   ADMIN    |    MEMBER    |   GUEST    |
| -------------------------------------- | :--------: | :----------: | :--------: |
| View boards and members                |     ✅     |      ✅      |     ✅     |
| Create columns                         |     ✅     |      ✅      |     ❌     |
| Rename / delete / reorder columns      |     ✅     |      ❌      |     ❌     |
| Create / edit / move tasks             |     ✅     |      ✅      |     ❌     |
| Delete tasks                           |     ✅     | Creator only |     ❌     |
| Edit board name, archive / restore     |     ✅     |      ❌      |     ❌     |
| Search / invite / change role / remove |     ✅     |      ❌      |     ❌     |
| Delete board                           | Owner only |      ❌      |     ❌     |
| Leave board                            | Non-owners |  Non-owners  | Non-owners |

Boundary and security rules:

- Board-level authorization: The same user can have different roles on different boards; the backend verifies operation permissions based on role permissions and relationship rules, and validates that the column and moved task belong to that board to prevent cross-board resource access.
- Read-only when archived: Once a board is archived, it enters a read-only state allowing only viewing, restoration by ADMINs, and deletion by the owner; write operations on columns, tasks, and members (including leaving the board and removing members) are blocked to prevent data or membership changes while archived, ensuring it returns to its exact archived state upon restoration.
- Owner vs. ADMIN: When creating a board, the owner is simultaneously added as an ADMIN; the owner's ADMIN role cannot be changed or removed, preventing the board from losing its administrator; non-owner ADMINs cannot modify or remove other ADMINs—only the owner can—preventing administrators from revoking each other's privileges.
- Data protection: Non-members accessing a board directly by ID always receive a 404 to prevent confirming whether the board exists; members with insufficient permissions receive a 403, clearly indicating a permission issue.

---

## AI Board Generation

<img width="960" alt="AI Board Generation" src="https://github.com/user-attachments/assets/5fc49b00-0f4f-4fb6-8326-021a3bed32b1" />

`POST /ai/generate` passes the user's project description to Gemini and uses `responseSchema` to require the model to output structured JSON (board name, columns, and tasks with priority and due date), enabling the result to be parsed according to a custom schema and written to the database.

Generation flow:

1. Redis first increments the counter with `INCR`; if the quota is exceeded, it refunds the count with `DECR` and returns 429.
2. Gemini generates the board structure using structured output.
3. Parse the result and normalize dates: if a provided date is in the past or invalid, adjust it to today (evaluated in Asia/Taipei); if no date is provided, keep it as `null`.
4. Write the Board, the owner's ADMIN membership, Columns, and Tasks in a single Prisma transaction; if any step fails, everything rolls back to avoid leaving an incomplete board.

Quota control:

- Implements a fixed-window counter using Redis `INCR` + `EXPIRE`, counting 24 hours from the first increment with a limit of 5 uses per window.
- If generation or the database transaction fails, the quota for that attempt is refunded so system errors do not consume the user's quota.
- `GET /ai/usage` returns the used count, remaining quota, usage limit, and seconds until reset.

---

## Authentication & Security

Supports three login methods: Email / password, Google ID Token, and guest mode.

- **Access Token + Refresh Token** — The Access Token expiration is controlled by `JWT_EXPIRES_IN` (set to 15 minutes) and stored only in frontend memory, never written to `localStorage`. The Refresh Token is an opaque random string stored in an `httpOnly` cookie; in production, due to cross-site deployment of the frontend and backend, it is configured as `SameSite=None; Secure`.
- **Token Rotation + Reuse Detection** — Every refresh invalidates the old Refresh Token and issues a new one; if an invalidated token appears again after a 10-second grace period (to prevent multi-tab race conditions from being misidentified as theft), it is treated as a potential compromise, deleting all Refresh Tokens for that user and requiring re-login.
- **Hashed Refresh Token Storage** — The database only stores SHA-256 hashes, never the raw token.
- **Password Hashing** — Uses bcrypt; DTOs restrict password length to 8–72 characters.
- **Request Validation** — Global `ValidationPipe` enables `whitelist` and `forbidNonWhitelisted` to reject fields not defined in DTOs; environment variables are validated at startup using a Joi schema.
- **Rate Limiting** — Uses Redis as the Throttler storage to support multi-instance backend scaling (if future traffic requires multiple backend instances); login is limited to 10 requests / 15 minutes, registration to 10 requests / 1 hour, and global default to 100 requests / 60 seconds.
- **Security Headers & CORS** — Uses Helmet to configure HTTP security headers; CORS only allows the frontend origin specified in `CORS_ORIGIN` and permits it to send cookies when calling the API.

---

## Database Design (ERD)

Below is a simplified ERD, omitting fields such as created/updated timestamps:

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

## API Design

API Docs: [TaskWatch API Docs](https://taskwatch-production.up.railway.app/api/docs)

Design principles:

- Except for registration, login, Google login, Refresh Token exchange, and health checks, all endpoints require `Authorization: Bearer <accessToken>`.
- Successful responses with a body are uniformly wrapped in `{ success, data, statusCode }` (`204 No Content` endpoints return no body), and error responses are wrapped in `{ success, code, message, timestamp, path }`.
- Resource-level authorization: returns 404 for non-members and 403 for insufficient permissions.

Representative endpoints:

| Method | Endpoint              | Description                                                         |
| ------ | --------------------- | ------------------------------------------------------------------- |
| POST   | `/auth/refresh`       | Exchange httpOnly cookie for a new Access Token (Token Rotation)    |
| GET    | `/boards/:id`         | Get board details (including columns, tasks, and members)           |
| POST   | `/boards/:id/members` | Add an existing Email user to a board with an assigned role (ADMIN) |
| PATCH  | `/tasks/:id/move`     | Drag and move a task (cross-column or within the same column)       |
| POST   | `/ai/generate`        | Generate a board, columns, and tasks from a prompt                  |
| GET    | `/ai/usage`           | Query AI usage, remaining quota, and seconds until reset            |

---

## Testing

The backend uses Jest + ts-jest for unit tests, currently totaling 74 tests, focusing on error-prone business logic and edge cases:

- **AI Board Generation**: Date normalization and timezone evaluation, daily quota counting, returning 429 when over quota, and refunding quota when Gemini or database transactions fail.
- **Authentication & Authorization**: Triggering default board creation on registration and first-time Google login; role permission matrix, returning 404 for non-members and 403 for insufficient permissions, and relationship-based rules for owners/creators.
- **Refresh Token**: Normal rotation, replay within the 10-second grace period, reuse detection and revocation of all sessions after the grace period, and storing only SHA-256 hashes in the database.
- **Task Drag-and-Drop Reordering**: Same-column and cross-column moves, renumbering gaps or duplicate positions, two-phase updates to avoid unique constraint collisions, and error paths such as permissions, archived state, and out-of-range positions.

Tests use mocks to replace Prisma, Redis, JWT, and Gemini, and task reordering tests additionally use in-memory fake data to simulate unique constraints; therefore, these are unit tests and do not include integration tests with a real database or Redis.

```bash
pnpm --filter backend test
```

---

## Local Setup

Prerequisites: Node.js 22+ (recommended), pnpm 10.28.1 (recommended to enable via Corepack), Docker

```bash
git clone https://github.com/henryjheng-dev/taskwatch.git
cd taskwatch
pnpm install

# Configure environment variables (three .env files; copy and fill each according to its .env.example,
# and ensure DB username, password, database name, and DATABASE_URL match each other)
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# Start MySQL + Redis and wait for services to be ready, then run migrations
docker compose up -d --wait
pnpm --filter backend exec prisma generate
pnpm --filter backend exec prisma migrate dev

# Start the backend (http://localhost:3000, Swagger at /api/docs)
pnpm --filter backend start:dev

# Open another terminal to start the frontend (http://localhost:5173)
pnpm --filter frontend dev
```

No seed required: under normal circumstances, registration, first-time Google login, or guest mode will automatically create 3 default boards.

---
