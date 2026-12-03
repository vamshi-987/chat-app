import { rateLimit, ipKeyGenerator } from "express-rate-limit";

// Request limits for the endpoints that attackers or scripts would abuse.
//
// Most limits are keyed by the email or user involved, not just the IP: users
// behind one shared IP (an office, a proxy, Vercel's edge forwarding /api)
// then don't lock each other out, and an attacker can't dodge a per-account
// limit by rotating IPs. A generous per-IP ceiling covers everything else.
//
// Counters are kept in memory, per server instance. That's exact on a single
// server (Docker, Render, a VPS); on Vercel each warm instance keeps its own
// count, which still stops bursts.

const MINUTE = 60 * 1000;

const ip = (req) => ipKeyGenerator(req.ip || "unknown");
const email = (req) => String(req.body?.email || "").trim().toLowerCase();

const limiter = ({ windowMs, limit, key, message }) =>
  rateLimit({
    windowMs,
    limit,
    keyGenerator: key,
    standardHeaders: "draft-8", // RateLimit / RateLimit-Policy response headers
    legacyHeaders: false,
    handler: (req, res, next, options) => {
      const minutes = Math.max(1, Math.ceil(options.windowMs / MINUTE));
      res.status(429).json({
        message: `${message} Please try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      });
    },
  });

// Every /api/auth request, per IP.
export const authIpLimit = limiter({
  windowMs: 15 * MINUTE,
  limit: 100,
  key: ip,
  message: "Too many requests from this network.",
});

// Login attempts per account and IP: slows password guessing without letting
// a stranger lock the real owner out from their own network.
export const loginLimit = limiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  key: (req) => `${email(req)}|${ip(req)}`,
  message: "Too many login attempts.",
});

// Requests that send an email (sign-up, forgot password), per address: stops
// anyone using Chirp to flood someone's inbox.
export const emailSendLimit = limiter({
  windowMs: 60 * MINUTE,
  limit: 5,
  key: email,
  message: "Too many codes requested for this email.",
});

// Code checks (verify sign-up, reset password), per address. Each code also
// allows only 5 wrong tries before it's discarded (routes/auth.js).
export const otpCheckLimit = limiter({
  windowMs: 15 * MINUTE,
  limit: 20,
  key: email,
  message: "Too many code attempts.",
});

// Signed-in limits, per user (these run after requireAuth).
export const searchLimit = limiter({
  windowMs: MINUTE,
  limit: 60,
  key: (req) => req.userId,
  message: "Too many searches.",
});

export const sendMessageLimit = limiter({
  windowMs: MINUTE,
  limit: 120,
  key: (req) => req.userId,
  message: "You're sending messages too fast.",
});

export const uploadLimit = limiter({
  windowMs: 10 * MINUTE,
  limit: 30,
  key: (req) => req.userId,
  message: "Too many uploads.",
});
