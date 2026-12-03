import { io } from "socket.io-client";
import { api } from "./api";
import { SOCKET_URL } from "./config";

let socket = null;

// Connect (or reuse) an authenticated socket.
//
// The session cookie is HttpOnly, so the socket authenticates with a separate
// short-lived token fetched from the API before every (re)connection attempt.
// Same-origin when SOCKET_URL is "" (dev via the Vite proxy, Docker); otherwise
// straight to the backend (VITE_API_URL).
export const connectSocket = () => {
  if (socket && socket.connected) return socket;
  if (socket) socket.disconnect();

  const options = {
    // Called by socket.io for each connection attempt.
    auth: (cb) => {
      api
        .get("/auth/socket-token")
        .then((res) => cb({ token: res.token }))
        .catch(() => cb({ token: "" }));
    },
    // Give up after a few failed attempts: some hosts (e.g. Vercel Functions)
    // can't run Socket.io at all. The app then falls back to polling, see
    // isSocketConnected() below.
    reconnectionAttempts: 5,
  };
  socket = SOCKET_URL ? io(SOCKET_URL, options) : io(options);
  return socket;
};

export const getSocket = () => socket;

// True when real-time updates are flowing; when false, callers poll instead.
export const isSocketConnected = () => Boolean(socket && socket.connected);

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
