import { signToken } from "./token.js";

export const SESSION_COOKIE = "chirp_session";
const MAX_AGE = 7 * 24 * 60 * 60 * 1000; // matches the JWT's 7-day expiry

// HttpOnly: JavaScript (including injected scripts) can't read it.
// SameSite=Lax: the browser doesn't attach it to cross-site POSTs.
// Secure: only over HTTPS (req.secure honours "trust proxy" behind Vercel etc.).
const cookieOptions = (req) => ({
  httpOnly: true,
  sameSite: "lax",
  secure: req.secure,
  path: "/",
});

// Log the user in: set the session cookie.
export const startSession = (req, res, userId) => {
  res.cookie(SESSION_COOKIE, signToken(userId), { ...cookieOptions(req), maxAge: MAX_AGE });
};

export const endSession = (req, res) => {
  res.clearCookie(SESSION_COOKIE, cookieOptions(req));
};
