import "dotenv/config";
import express from "express";
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import cookieParser from "cookie-parser";

import connectDB from "./config/db.js";
import { allowedOrigins } from "./config/origins.js";
import "./config/redis.js"; // establishes the Redis connection on startup
import { initSocket } from "./socket.js";

import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import chatRoutes from "./routes/chats.js";
import messageRoutes from "./routes/messages.js";
import uploadRoutes from "./routes/upload.js";
import { UPLOAD_DIR } from "./utils/storage.js";
import requireCsrfHeader from "./middleware/csrf.js";

// Running as a Vercel Function (serverless) instead of a long-lived server.
// There we export the app and let Vercel handle requests: no listen(), no
// process.exit(), and no Socket.io (Vercel Functions can't hold WebSockets;
// the client falls back to polling).
const isServerless = Boolean(
  process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME
);

const app = express();

// Behind a proxy (Vercel, Render, Nginx…) the client's IP and HTTPS status
// come from X-Forwarded-* headers. Trusting them is required for correct
// per-IP rate limits and for marking the session cookie Secure, but must be
// off when nothing sits in front (anyone could fake the headers). On Vercel
// it's on automatically; elsewhere set TRUST_PROXY (e.g. 1 = one proxy hop).
const trustProxy = process.env.TRUST_PROXY || (isServerless ? "1" : "");
if (trustProxy) app.set("trust proxy", /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use("/api", requireCsrfHeader);

// Reports whether the API is up and can reach MongoDB. Failure details go to
// the server log, not the response.
app.get("/api/health", async (req, res) => {
  try {
    await connectDB();
    res.json({ ok: true, db: "connected" });
  } catch (err) {
    console.error("Health check: database unavailable:", err.message);
    res.status(503).json({ ok: false, db: "unavailable" });
  }
});

// Make sure MongoDB is connected before any API route runs. The connection is
// made once and reused; in serverless this replaces connecting at startup.
app.use("/api", async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error("Database unavailable:", err.message);
    res.status(503).json({ message: "Database unavailable. Please try again shortly." });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/chats", chatRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/upload", uploadRoutes);
// Images saved by the local-disk upload fallback (used when Cloudinary isn't
// configured). nosniff stops browsers from guessing a different content type.
app.use(
  "/api/uploads",
  express.static(UPLOAD_DIR, {
    maxAge: "7d",
    setHeaders: (res) => res.setHeader("X-Content-Type-Options", "nosniff"),
  })
);

// In production, serve the built React app from the same origin as the API,
// so no CORS/proxy is needed and the socket connects to this host directly.
if (process.env.NODE_ENV === "production") {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const clientDist = path.join(__dirname, "../client/dist");
  const indexHtml = path.join(clientDist, "index.html");

  // Only serve the SPA if it was actually built and shipped alongside the API.
  // `client/dist` is gitignored, so a git-based deploy won't include it unless
  // the build runs on the host — and a serverless bundle won't include it at
  // all. Without this guard, every non-API request tried to sendFile a missing
  // index.html and failed with ENOENT. When the build is absent we run API-only
  // and say so, instead of 500-ing every page load.
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(clientDist));
    // SPA fallback: any non-API route returns index.html for client-side routing.
    app.get(/^\/(?!api|socket\.io).*/, (req, res) => {
      res.sendFile(indexHtml);
    });
    console.log(`Serving SPA from ${clientDist}`);
  } else {
    console.warn(
      `client/dist not found at ${clientDist} — running API-only. ` +
        "Build the frontend (cd client && npm run build) and include client/dist " +
        "in the deploy, or host the frontend separately and point it at this API " +
        "via VITE_API_URL."
    );
  }
}

// Centralised error handler (registered last, after every route). Any error
// forwarded via next(err) — see middleware/asyncHandler.js — lands here and
// returns a clean JSON response instead of leaving the request hanging or
// crashing the process.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(`${req.method} ${req.originalUrl} ->`, err);
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({ message: err.message || "Server error" });
});

// Last-resort safety net: never let a stray rejection/exception kill the
// server. These should be rare now that route handlers forward errors properly.
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
});

// Long-lived server (local, Docker, Render, a VPS…): attach Socket.io, connect
// to MongoDB, then start listening. Exit if the database is unreachable so the
// container restarts instead of serving errors.
if (!isServerless) {
  const server = http.createServer(app);
  initSocket(server);

  const PORT = process.env.PORT || 5000;
  connectDB()
    .then(() => {
      server.listen(PORT, () => console.log(`Server listening on http://localhost:${PORT}`));
    })
    .catch((err) => {
      console.error("Failed to start server:", err.message);
      process.exit(1);
    });
}

// Vercel's Express support uses the default export as the request handler.
export default app;
