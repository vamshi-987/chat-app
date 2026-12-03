# Chirp — Client

React 18 + Vite frontend. Setup and deployment are documented in the
[main README](../README.md).

```bash
npm install
npm run dev      # http://localhost:5173, proxies /api and /socket.io to :5000
npm run lint
npm run build    # outputs dist/
```

Set `VITE_API_URL` only when the API is hosted on a different origin than the
frontend (see `src/lib/config.js`).
