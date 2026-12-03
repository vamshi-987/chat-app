// Thin fetch wrapper for the backend API at same-origin /api (see config.js).
//
// Authentication is an HttpOnly session cookie set by the server: the browser
// stores and sends it, and no script (ours or an injected one) can read it.

// Pages that work without being signed in.
export const PUBLIC_PATHS = ["/", "/terms", "/privacy"];

// Older versions kept the session token in localStorage. Remove any leftover.
localStorage.removeItem("chat-token");

const request = async (method, path, body) => {
  // Required by the server on every state-changing request (CSRF protection,
  // see server/middleware/csrf.js).
  const headers = { "X-Requested-With": "XMLHttpRequest" };

  const opts = { method, headers, credentials: "same-origin" };
  if (body instanceof FormData) {
    opts.body = body; // let the browser set the multipart boundary
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }

  const res = await fetch(`/api${path}`, opts);
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty / non-JSON body */
  }

  if (!res.ok) {
    // 401 = no session, or it expired: go back to the login screen (unless
    // this is an auth request, e.g. a wrong password, or a public page).
    if (res.status === 401 && !path.startsWith("/auth/")) {
      if (!PUBLIC_PATHS.includes(window.location.pathname)) window.location.href = "/";
    }
    const message = data?.message || `Request failed (${res.status})`;
    const error = new Error(message);
    error.status = res.status;
    throw error;
  }
  return data;
};

export const api = {
  get: (path) => request("GET", path),
  post: (path, body) => request("POST", path, body),
  put: (path, body) => request("PUT", path, body),
  delete: (path) => request("DELETE", path),
};
