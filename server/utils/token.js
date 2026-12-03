import jwt from "jsonwebtoken";

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error("JWT_SECRET is not set in server/.env");
  return s;
};

// Session token: lives only in the HttpOnly cookie (see utils/session.js), so
// page scripts can never read it.
export const signToken = (userId) => jwt.sign({ id: userId }, secret(), { expiresIn: "7d" });

export const verifyToken = (token) => {
  const payload = jwt.verify(token, secret());
  // A socket token must never work as a session.
  if (payload.typ === "socket") throw new Error("Wrong token type");
  return payload;
};

// Socket token: short-lived, used only for the Socket.io handshake. The socket
// may live on another origin than the page, where the cookie isn't sent, so the
// client fetches one of these (over the cookie-authenticated API) per connect.
export const signSocketToken = (userId) =>
  jwt.sign({ id: userId, typ: "socket" }, secret(), { expiresIn: "2m" });

export const verifySocketToken = (token) => {
  const payload = jwt.verify(token, secret());
  if (payload.typ !== "socket") throw new Error("Wrong token type");
  return payload;
};
