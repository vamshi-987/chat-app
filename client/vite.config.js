import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load env files (.env, .env.local, ...) so the dev proxy target is
  // configurable. Falls back to the local backend when nothing is set.
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_PROXY_TARGET || 'http://localhost:5000'

  return {
    plugins: [react()],
    server: {
      // Polling is only needed when file events don't reach the dev server,
      // e.g. inside Docker on Windows (set by docker-compose.dev.yml).
      watch: env.VITE_USE_POLLING === 'true' ? { usePolling: true, interval: 300 } : undefined,
      proxy: {
        // Forward API + Socket.io to the backend so the client stays same-origin.
        '/api': { target, changeOrigin: true },
        '/socket.io': { target, ws: true, changeOrigin: true },
      },
    },
  }
})
