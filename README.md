<h1 align="center">🐦 Chirp</h1>
<p align="center"><b>A real-time one-to-one chat app</b> with email OTP sign-up, image sharing, online status and profiles.</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black" />
  <img src="https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white" />
  <img src="https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white" />
  <img src="https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white" />
  <img src="https://img.shields.io/badge/Socket.io-4-010101?logo=socketdotio&logoColor=white" />
  <img src="https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white" />
  <img src="https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white" />
  <img src="https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white" />
</p>

<p align="center">
  <a href="https://chirpfrontend.vercel.app/" target="_blank" rel="noopener noreferrer"><b>🌐 Live Demo</b></a>
</p>

---

## Contents

- [Features](#-features)
- [Quick start (Docker)](#-quick-start-docker)
- [Development](#-development)
- [Configuration](#-configuration)
- [Testing](#-testing)
- [Deployment](#-deployment)
- [How it works](#-how-it-works)
- [API reference](#-api-reference)
- [Project structure](#-project-structure)
- [Troubleshooting](#-troubleshooting)

---

## ✨ Features

- **Sign up with email OTP verification.** The account is only created after the code is confirmed. Includes login and forgot/reset password, also by OTP.
- **Real-time messaging** over Socket.io. New messages and chat-list updates arrive instantly. On hosts without WebSockets, such as Vercel (the live demo), the app automatically polls instead, so messages arrive within about 3 seconds.
- **Image messages**, plus a shared-media gallery for each conversation.
- **Online indicator** based on last-seen time, and **unread** markers in the chat list.
- **Find people** by username and start a conversation.
- **Profiles** with avatar, display name and bio.
- **Delete a conversation** for yourself only. The other person keeps their history.
- **Delete your account**, which removes your profile, all your conversations and every image you uploaded.
- **Long conversations** load 30 messages at a time, with "Load earlier messages".
- Secure by default: HttpOnly cookie sessions with CSRF protection, rate limiting on login, sign-up, codes and search, bcrypt password hashing, participant checks on every conversation, and images restricted to the uploader's own files.

## 🧰 Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 18, Vite 5, React Router 6, React Toastify, socket.io-client |
| Backend | Node.js 22, Express 4, Socket.io 4, Mongoose 8, Multer |
| Auth | JWT in an HttpOnly cookie (jsonwebtoken, cookie-parser), bcryptjs, 6-digit email OTP, express-rate-limit |
| Data | MongoDB (users, chat lists, conversations, messages, uploads), Redis (pending sign-ups and OTPs, with TTL) |
| Email | Nodemailer over SMTP ([Mailpit](https://mailpit.axllent.org/) locally) |
| Images | Cloudinary, or local disk when Cloudinary isn't configured |
| Tooling | Docker, Docker Compose, ESLint, an end-to-end smoke test script |

---

## 🚀 Quick start (Docker)

The only thing you need is [Docker](https://docs.docker.com/get-docker/) (Docker Desktop on macOS and Windows). No cloud accounts or API keys are required.

```bash
git clone https://github.com/vamshi-987/Chirp.git
cd Chirp
docker compose up --build
```

| URL | What |
|---|---|
| http://localhost:5000 | **Chirp** |
| http://localhost:8025 | **Mailpit**, a fake inbox. Your sign-up and reset codes appear here. |

Docker starts the app, MongoDB, Redis and Mailpit together. Every email the app sends goes to Mailpit, so you can use any made-up address such as `alice@example.com`.

**Try it:** sign up as `alice` in a normal browser window, then sign up as `bob` in a private/incognito window. Search for the other username and start chatting.

```bash
docker compose down        # stop (your data is kept)
docker compose down -v     # stop and delete all data
```

> Want to skip the email codes? Create a `.env` file containing `DISABLE_OTP=true` and run `docker compose up` again. Accounts are then created instantly.

---

## 🛠 Development

Pick whichever setup you prefer. Both give you hot reload.

### Option A: everything in Docker

```bash
docker compose -f docker-compose.dev.yml up
```

| URL | What |
|---|---|
| http://localhost:5173 | React app (Vite, hot reload) |
| http://localhost:5000 | API (restarts when you save) |
| http://localhost:8025 | Mailpit inbox |

Your `client/` and `server/` folders are mounted into the containers, so edits on your machine take effect right away. To follow the API logs, run `docker compose -f docker-compose.dev.yml logs -f server`.

### Option B: Node on your machine, databases in Docker

Requires **Node.js 20+** (22 recommended).

```bash
# 1. MongoDB, Redis and Mailpit
docker compose -f docker-compose.dev.yml up -d mongo redis mailpit

# 2. API on http://localhost:5000
cd server
cp .env.example .env
npm install
npm run dev

# 3. Client on http://localhost:5173 (in a second terminal)
cd client
npm install
npm run dev
```

`server/.env.example` starts with `DISABLE_OTP=true`, so you can sign up straight away. To test the OTP flow, set these in `server/.env`:

```env
DISABLE_OTP=false
REDIS_URL=redis://localhost:6379
SMTP_HOST=localhost
SMTP_PORT=1025
```

In development the Vite server proxies `/api` and `/socket.io` to the API (see [`client/vite.config.js`](client/vite.config.js)), so the browser only talks to one origin.

> No Docker at all? Point `MONGO_URI` at a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster and keep `DISABLE_OTP=true`. Redis and SMTP are then not needed.

---

## ⚙️ Configuration

The server reads environment variables from `server/.env` when run with Node, or from the compose file when run in Docker. Only `MONGO_URI` and `JWT_SECRET` are always required.

| Variable | Required | Description |
|---|---|---|
| `MONGO_URI` | ✅ | MongoDB connection string, e.g. `mongodb://127.0.0.1:27017/chirp` or an Atlas `mongodb+srv://…` URL |
| `JWT_SECRET` | ✅ | Long random string used to sign sessions. Generate one with `openssl rand -hex 32` |
| `PORT` | | API port (default `5000`) |
| `NODE_ENV` | | `production` serves the built client from `client/dist` and stops OTPs being printed to the log |
| `CLIENT_URL` | | Frontend origin(s) allowed to open a Socket.io connection, comma-separated (default `*`). API calls are always same-origin, so this only matters for the socket when the frontend is on another domain |
| `TRUST_PROXY` | | Set to `1` when the API runs behind one reverse proxy (Render, Nginx, Caddy…), so rate limits see real client IPs and the cookie is marked `Secure`. Automatic on Vercel; leave unset when nothing is in front |
| `DISABLE_OTP` | | `true` creates accounts without email verification (Redis and SMTP not needed) |
| `OTP_TTL_SECONDS` | | How long a code is valid (default `600`) |
| `REDIS_URL` | when OTP is on | e.g. `redis://localhost:6379` or an Upstash `rediss://…` URL |
| `SMTP_HOST` `SMTP_PORT` `SMTP_SECURE` `SMTP_USER` `SMTP_PASS` `SMTP_FROM` | when OTP is on | SMTP server. `SMTP_SECURE=true` only for port 465 |
| `CLOUDINARY_CLOUD_NAME` `CLOUDINARY_API_KEY` `CLOUDINARY_API_SECRET` | | Image hosting. If all three are blank, images are saved to local disk instead |
| `UPLOAD_DIR` | | Folder for local-disk images (default `./uploads`) |
| `PUBLIC_URL` | | Public API origin, put in front of local-disk image URLs. Rarely needed: image URLs are relative (`/api/uploads/...`) and work wherever `/api` is forwarded |

Client build variables (in `client/.env`, or as a Docker build argument):

| Variable | Description |
|---|---|
| `VITE_API_URL` | The API's own origin, used **only for Socket.io**, e.g. `https://chirpbackend.vercel.app` (no trailing slash, no `/api`). REST calls always go to the page's own `/api`, which the frontend host forwards to the API. Leave empty when the API serves the client |
| `VITE_PROXY_TARGET` | Dev only. Where Vite proxies API calls (default `http://localhost:5000`) |

The Docker setup has its own optional overrides in a root `.env` file, such as the ports and `DISABLE_OTP`. See [`.env.example`](.env.example).

---

## 🧪 Testing

```bash
# Lint and build the client
cd client && npm run lint && npm run build

# End-to-end smoke test against the full Docker stack
docker compose up -d --build
./scripts/smoke-test.sh
```

[`scripts/smoke-test.sh`](scripts/smoke-test.sh) works with either OTP setting. It checks:
- health, and that the client is served;
- sign-up for two users (reading the OTP from Mailpit when OTP is on);
- the HttpOnly session cookie and CSRF protection;
- login, user search, chatting, and message paging;
- image upload and the media list, and that you can't use an image you didn't upload;
- logout, and account deletion including the user's images.

To test another server, set `BASE_URL`, for example `BASE_URL=https://your-app.onrender.com ./scripts/smoke-test.sh`. That only works with `DISABLE_OTP=true` unless you also point `MAILPIT_URL` at a Mailpit inbox.

---

## 🌍 Deployment

Production needs these services. Each has a free tier.

| Service | Used for | Free options |
|---|---|---|
| MongoDB | All app data | [MongoDB Atlas](https://www.mongodb.com/atlas) (M0) |
| Redis | OTP codes (skip if `DISABLE_OTP=true`) | [Upstash](https://upstash.com/), [Redis Cloud](https://redis.io/cloud/) |
| SMTP | Sending OTP emails (skip if `DISABLE_OTP=true`) | Gmail with an [App Password](https://support.google.com/accounts/answer/185833), [Brevo](https://www.brevo.com/), [Resend](https://resend.com/) |
| Cloudinary | Storing images | [Cloudinary](https://cloudinary.com/) |

> **Use Cloudinary in production.** Most hosts (Vercel, Render, Railway, Fly.io) have read-only disks or wipe them on every deploy, so images saved to local disk would fail or disappear.

### Option 1: one container (recommended)

The root [`Dockerfile`](Dockerfile) builds the client and serves it from the API. Everything is on one origin, so there's no CORS setup and Socket.io works without extra configuration.

**Render** (similar on Railway, Fly.io and Koyeb):

1. Push your fork to GitHub.
2. In Render, choose **New → Web Service**, select the repo and pick runtime **Docker**.
3. Set **Health Check Path** to `/api/health`.
4. Add the environment variables: `MONGO_URI`, `JWT_SECRET`, `NODE_ENV=production`, `TRUST_PROXY=1`, and `CLOUDINARY_*`. Then either `DISABLE_OTP=true`, or `REDIS_URL` plus the `SMTP_*` settings.
5. Deploy and open the service URL.

**Your own server (VPS):**

```bash
docker build -t chirp .
docker run -d --name chirp -p 80:5000 --env-file server/.env --restart unless-stopped chirp
```

Use your real `server/.env` with `NODE_ENV=production`. Don't use `docker-compose.yml` for production: it's built for local testing, with a default JWT secret and emails going to Mailpit. Put the server behind a reverse proxy such as Caddy or Nginx to get HTTPS, set `TRUST_PROXY=1`, and make sure the proxy passes WebSocket upgrades through.

### Option 2: Vercel (frontend and API as two projects)

Create two Vercel projects from the same repository.

**API project** (for example `chirpbackend`)
- Set **Root Directory** to `server`. Vercel detects the Express app in `server/index.js`, which exports the app as its default export.
- Add the server environment variables from the [Configuration](#-configuration) table. Optionally set `CLIENT_URL` to the frontend's URL, e.g. `https://chirpfrontend.vercel.app`. A trailing slash is fine, and you can list several origins separated by commas.
- In MongoDB Atlas, go to **Network Access** and allow `0.0.0.0/0`. Vercel doesn't use fixed IP addresses.
- After deploying, open `https://<api-host>/api/health`. It should return `{"ok":true,"db":"connected"}`.

**Frontend project** (for example `chirpfrontend`)
- Set **Root Directory** to `client`. Vercel detects Vite.
- [`client/vercel.json`](client/vercel.json) forwards every `/api/...` request to the API project. **If you fork this repo, change `https://chirpbackend.vercel.app` there to your own API URL.** The browser then only ever talks to the frontend's domain, so the HttpOnly session cookie is first-party and works in every browser, including Safari and Firefox, which block cookies from other sites.
- Set `VITE_API_URL` to the API project's URL, with no trailing slash and no `/api`. It's only used to try Socket.io, which can't go through the rewrite. Redeploy whenever you change it, because it's baked in at build time.

**Limits on Vercel**
- **No Socket.io.** Vercel Functions can't hold WebSocket connections, so the server skips Socket.io there. The client notices and polls instead: the open chat every 3 seconds and the chat list every 10 seconds. Everything works, just not instantly. For true real-time messages, host the API with Option 1.
- **Uploads are limited to 4 MB.** Vercel rejects request bodies over 4.5 MB.

### Option 3: frontend and API on other separate hosts

- **API:** deploy as in Option 1, or run `server/` as a Node service (`npm ci && npm start`). Set `CLIENT_URL` to the frontend's URL so Socket.io accepts it, and `TRUST_PROXY=1`.
- **Frontend:** on Vercel or Netlify, set the root directory to `client`, the build command to `npm run build` and the output folder to `dist`. Set `VITE_API_URL=https://<your-api-host>` (for Socket.io).
  - The frontend host must **forward `/api/*` to the API**, so the session cookie stays first-party. On Vercel, edit the API URL in [`client/vercel.json`](client/vercel.json).
  - On Netlify, add a `client/public/_redirects` file containing:
    ```
    /api/*  https://<your-api-host>/api/:splat  200
    /*      /index.html                         200
    ```

Socket.io needs a long-running server, so on serverless hosts other than Vercel it won't be available either. The app falls back to polling there too.

---

## 🧠 How it works

**Sign up with OTP**
1. `POST /api/auth/signup` checks the input and hashes the password. It stores the pending account in Redis with a TTL and emails a 6-digit code. **Nothing is written to MongoDB yet**, so unverified sign-ups don't clutter the database.
2. `POST /api/auth/verify-otp` checks the code (at most 5 tries). It then creates the user and their chat list in MongoDB and signs them in with a session cookie that lasts 7 days.
3. If email sending fails in development, the code is printed to the server log so you're never stuck.

**Sessions.** The session is a JWT in an **HttpOnly** cookie (`SameSite=Lax`, `Secure` over HTTPS), so no script can read it. Every request that changes something must also send an `X-Requested-With` header, which other websites can't add (CSRF protection).

**Real-time updates.** The client opens a Socket.io connection authenticated with a short-lived socket token from `GET /api/auth/socket-token`, and each user joins a room named after their user id. When a message is sent over REST, the server emits `message:new` to the recipient and `chats:update` to both people. Their clients then refetch.

**Data model (MongoDB)**

| Collection | Holds |
|---|---|
| `users` | Username, email, password hash, name, avatar, bio, last seen |
| `chats` | One document per user: their chat list (conversation id, other user, last message, seen flag) |
| `messages` | One document per conversation: participants and a per-user `clearedAt` time for one-sided deletes |
| `chatmessages` | One document per message, read 30 at a time. Older conversations that kept their messages inside the `messages` document are moved here automatically the first time they're opened |
| `uploads` | One record per stored image and who uploaded it. Only the uploader can use an image, and it's deleted with their account |

**Online status.** The client sends a heartbeat to `POST /api/users/lastseen`, and socket connects and disconnects also update it. A user counts as online if they were seen in the last 70 seconds.

---

## 📡 API reference

All endpoints are under `/api`. Endpoints marked 🔒 need the session cookie, which the browser sends automatically. Every `POST`, `PUT` and `DELETE` must include an `X-Requested-With` header (any value). Too many requests return **429** with a message saying when to retry.

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/auth/signup` | Start sign-up (`username`, `email`, `password`) |
| POST | `/auth/verify-otp` | Finish sign-up (`email`, `otp`) → `{ user }` + session cookie |
| POST | `/auth/login` | Log in (`email`, `password`) → `{ user }` + session cookie |
| POST | `/auth/logout` | Clear the session cookie |
| GET 🔒 | `/auth/socket-token` | 2-minute token for the Socket.io handshake |
| POST | `/auth/forgot-password` | Email a reset code (`email`) |
| POST | `/auth/reset-password` | Set a new password (`email`, `otp`, `newPassword`) |
| GET 🔒 | `/users/me` | Current user |
| PUT 🔒 | `/users/me` | Update `name`, `bio`, `avatar` (a URL you uploaded; the old picture is deleted) |
| DELETE 🔒 | `/users/me` | Delete account, all its data and its images |
| POST 🔒 | `/users/lastseen` | Heartbeat |
| GET 🔒 | `/users/search?username=` | Find a user by exact username |
| GET 🔒 | `/chats` | Your chat list |
| POST 🔒 | `/chats` | Start a chat (`rId` = the other user's id) |
| DELETE 🔒 | `/chats/:messageId` | Delete a conversation (only for you) |
| POST 🔒 | `/chats/seen` | Mark a conversation as read (`messageId`) |
| GET 🔒 | `/messages/:id?limit=30&before=<messageId>` | A page of messages, newest first → `{ messages, hasMore }`. Leave out `before` for the newest page |
| GET 🔒 | `/messages/:id/media` | Image URLs shared in the conversation |
| POST 🔒 | `/messages/:id` | Send a message: `text` (max 5000 characters) or `image` (a URL you uploaded) |
| POST 🔒 | `/upload` | Upload an image (multipart `file`, PNG/JPEG/GIF/WebP, max 4 MB) → `{ url }` |

**Socket.io events** (server → client): `chats:update` (refetch your chat list) and `message:new` `{ messageId }`.

---

## 📂 Project structure

```
Chirp/
├── client/                    # React + Vite frontend
│   ├── src/
│   │   ├── pages/             # Login, Chat, ProfileUpdate, Legal (terms/privacy)
│   │   ├── components/        # LeftSidebar, ChatBox, RightSidebar
│   │   ├── context/           # AppContext: user, chats, socket wiring
│   │   └── lib/               # api (fetch wrapper), auth, socket, upload, config
│   ├── vite.config.js         # dev proxy for /api and /socket.io
│   └── vercel.json            # Vercel: forward /api to the API, SPA fallback
├── server/                    # Express + Socket.io API
│   ├── config/                # db, redis, smtp, cloudinary, origins (CORS)
│   ├── middleware/            # auth (session cookie), csrf, rateLimits, asyncHandler
│   ├── models/                # User, Chat, Message (conversation), ChatMessage, Upload
│   ├── routes/                # auth, users, chats, messages, upload
│   ├── utils/                 # otp, email, token, session, storage, conversations
│   ├── socket.js              # Socket.io setup and emit helpers
│   └── index.js               # app entry
├── scripts/smoke-test.sh      # end-to-end API test
├── Dockerfile                 # production image (client + API)
├── docker-compose.yml         # full local stack: app, MongoDB, Redis, Mailpit
├── docker-compose.dev.yml     # hot-reload development stack
├── .env.example               # optional overrides for the compose files
└── README.md
```

---

## 🩺 Troubleshooting

| Problem | Fix |
|---|---|
| `port is already allocated` / `address already in use` | Another program is using that port. Pick different ports in a root `.env`, e.g. `APP_PORT=5050`, `CLIENT_PORT=5180`, `REDIS_PORT=6390`. On macOS, **AirPlay Receiver** uses port 5000: turn it off under System Settings → General → AirDrop & Handoff, or set `APP_PORT`. |
| The OTP email never arrives | Locally, check Mailpit at http://localhost:8025. In development, if sending fails, the code is printed in the server log instead. In production, check your `SMTP_*` settings. Gmail needs an App Password, not your normal password. |
| Signed out right after logging in | Your session cookie is invalid or expired, for example after changing `JWT_SECRET`. Log in again. On a deployed site, check that the frontend forwards `/api` to the API (see Deployment); otherwise the cookie is set for the wrong site and blocked. |
| "Too many … Please try again in N minutes" | A rate limit was hit (login, codes, search, messages or uploads). Wait, or restart the server locally to reset the counters. Behind a reverse proxy, set `TRUST_PROXY=1` so all users don't share one IP's limit. |
| `Missing X-Requested-With header` (403) | Calls to the API that change something must send that header. The app does this; add it to your own scripts and tools. |
| Messages arrive a few seconds late | Socket.io isn't connected, so the app is polling. That's expected on Vercel. Elsewhere, check that `VITE_API_URL` was set **at build time**, that `CLIENT_URL` includes the frontend URL, and that your proxy or host allows WebSockets. |
| Images break after a redeploy, or uploads fail on Vercel | The host's disk is read-only or was wiped. Configure Cloudinary. |
| Vercel API returns `FUNCTION_INVOCATION_FAILED` or `/api/health` shows `"db":"unavailable"` | The API can't reach MongoDB. Check `MONGO_URI` (no quotes around the value, and the password URL-encoded), and allow `0.0.0.0/0` in Atlas **Network Access**. The exact error is in the Vercel project's **Logs** tab. |
| Browser console shows CORS errors for `/socket.io` | `CLIENT_URL` on the API must include the frontend's URL (a trailing slash doesn't matter). Preview deployments have different URLs, so add them to the comma-separated list if you use them. API calls themselves never hit CORS, because they go through the page's own `/api`. |
| `MONGO_URI is not set` | Create `server/.env` from `server/.env.example`. |
| Hot reload not picking up changes in Docker | The dev stack already enables polling for Vite. Restart with `docker compose -f docker-compose.dev.yml restart`. |
| Start completely fresh | `docker compose down -v` (or the same with `-f docker-compose.dev.yml`) deletes every database volume. |

