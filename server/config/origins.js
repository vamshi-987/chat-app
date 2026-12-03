// Origins allowed by CORS (HTTP and Socket.io), from CLIENT_URL.
// CLIENT_URL may be one origin or a comma-separated list. Trailing slashes are
// ignored, because a browser's Origin header never has one and a mismatch
// silently breaks CORS. Unset means any origin ("*").
const list = (process.env.CLIENT_URL || "")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

export const allowedOrigins = list.length ? list : "*";
