// Where the client talks to the backend.
//
// REST API: always same-origin "/api". The session is an HttpOnly cookie, and
// keeping the API on the page's own origin makes it a first-party cookie that
// every browser accepts. Whatever hosts the page forwards /api to the server:
//   - local dev: the Vite proxy (vite.config.js)
//   - Docker:    the API serves the page itself
//   - Vercel:    a rewrite in client/vercel.json
//
// Socket.io: VITE_API_URL, the backend's own origin (e.g.
// https://chirpbackend.vercel.app — no trailing slash, no /api), because
// WebSockets can't go through Vercel's rewrites. Leave it unset when the page
// and API share an origin. Vite only exposes vars prefixed with VITE_.
export const SOCKET_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
