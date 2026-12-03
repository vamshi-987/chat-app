// CSRF protection for cookie-authenticated requests.
//
// The session cookie is sent automatically by the browser, so another website
// could try to submit a form to the API on the user's behalf. Every request
// that changes something must carry an X-Requested-With header. A plain HTML
// form can't set custom headers, and a cross-origin script can't either
// without passing a CORS preflight, so forged requests are rejected here.
// (SameSite=Lax on the cookie is a second, independent layer.)
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const requireCsrfHeader = (req, res, next) => {
  if (SAFE_METHODS.has(req.method) || req.get("X-Requested-With")) return next();
  return res.status(403).json({ message: "Missing X-Requested-With header" });
};

export default requireCsrfHeader;
