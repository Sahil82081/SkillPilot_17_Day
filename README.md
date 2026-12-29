# SkillPilot Day 17 — Real-Time Todo Sync with Socket.IO

Full-stack Todo application (Node.js/Express + MongoDB backend, React/CRA + Nginx frontend) updated for Day 17 to integrate **Socket.IO** for instant real-time synchronization across all connected clients without page reloads.

## What Was Added in Day 17

- **Socket.IO Server (Backend)** ([`backend/src/socket.js`](./backend/src/socket.js), [`backend/src/server.js`](./backend/src/server.js)):
  - Attached a `socket.io` server to the Node `http.createServer(app)` instance sharing the same port and CORS origins as the Express API.
  - Added JWT handshake authentication (`io.use(...)`) reading the token from `socket.handshake.auth.token` or the `Authorization` header.
  - Logs client connections and disconnections with authenticated usernames.
  - Added `socket.io` (`^4.8.1`) to [`backend/package.json`](./backend/package.json).
- **Real-Time Todo Events** ([`backend/src/routes/todoRoutes.js`](./backend/src/routes/todoRoutes.js)):
  - Emits `todo:created` (`{ todo }`) whenever a new todo is saved via `POST /todos`.
  - Emits `todo:deleted` (`{ id }`) whenever a todo is removed via `DELETE /todos/:id`.
  - Safe no-op when `io` is uninitialized so existing Jest/Supertest API tests against `app` remain unaffected.
- **Socket.IO Client (Frontend)** ([`frontend/src/services/socketService.js`](./frontend/src/services/socketService.js)):
  - Manages a singleton `socket.io-client` connection to `REACT_APP_SOCKET_URL` (defaults to `REACT_APP_API_URL`) with JWT auth in `handshake.auth.token`.
  - Added `socket.io-client` (`^4.8.1`) to [`frontend/package.json`](./frontend/package.json).
- **Live State Updates in React** ([`frontend/src/App.js`](./frontend/src/App.js)):
  - Connects to Socket.IO automatically upon login and disconnects cleanly on logout, session expiry, or unmount.
  - Listens for `todo:created` (deduplicated by `id`) and `todo:deleted` events to update local state instantaneously across browser windows without reloading.
  - Displays a subtle **Live / Offline** connection status indicator beside the workspace subtitle.
  - Updated [`frontend/src/App.test.js`](./frontend/src/App.test.js) to mock `./services/socketService`.

## Socket.IO Events

| Event | Direction | Payload | Trigger |
| --- | --- | --- | --- |
| `todo:created` | Server → All Clients | `{ todo: { id, title, completed, createdBy, createdAt, updatedAt } }` | `POST /todos` succeeds |
| `todo:deleted` | Server → All Clients | `{ id: string }` | `DELETE /todos/:id` succeeds |

## How to Run Locally

1. **Start the backend API + Socket.IO server:**
   ```powershell
   cd backend
   npm install
   npm start
   ```
2. **Start the React frontend:**
   ```powershell
   cd frontend
   npm install
   npm start
   ```
3. **Verify real-time sync:**
   - Open two browser windows at `http://localhost:3000` and sign in on both.
   - Add or delete a todo in one window and confirm the change appears instantly in the other window without reloading.

> **Note:** `node_modules/` and `build/` are intentionally excluded so the repository stays clean for GitHub. Run `npm install` in both `backend/` and `frontend/` before running the app or regenerating lockfiles.

## Project Structure

```text
SkillPilot_17_Day/
├── backend/
│   ├── package.json              # Day 17: Added socket.io dependency
│   └── src/
│       ├── server.js             # Day 17: HTTP server + initSocket(httpServer)
│       ├── socket.js             # Day 17: Socket.IO setup, JWT auth, event emitters
│       └── routes/
│           └── todoRoutes.js     # Day 17: Emit todo:created / todo:deleted
├── frontend/
│   ├── .env.example              # Day 17: Optional REACT_APP_SOCKET_URL
│   ├── package.json              # Day 17: Added socket.io-client dependency
│   └── src/
│       ├── App.js                # Day 17: Socket listeners + Live status badge
│       ├── App.test.js           # Day 17: Mocked socketService
│       └── services/
│           └── socketService.js  # Day 17: Singleton socket.io-client wrapper
├── scripts/
├── docker-compose.yml
└── README.md
```
