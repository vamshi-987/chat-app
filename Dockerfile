# syntax=docker/dockerfile:1
#
# Production image: builds the React client, then runs the Express API which
# also serves the built client (single origin, so no CORS/proxy needed).
#
#   docker build -t chirp .
#   docker run -p 5000:5000 --env-file server/.env chirp

# ---------- 1. Build the client ----------
FROM node:22-alpine AS client-build
WORKDIR /app/client

COPY client/package.json client/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY client/ ./
# Leave empty when the API serves the client (same origin). Set it only when the
# frontend talks to an API hosted somewhere else.
ARG VITE_API_URL=""
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build

# ---------- 2. Install server production deps ----------
FROM node:22-alpine AS server-deps
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# ---------- 3. Runtime ----------
FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=5000 \
    UPLOAD_DIR=/app/server/uploads
WORKDIR /app/server

COPY --from=server-deps /app/server/node_modules ./node_modules
COPY server/ ./
# server/index.js serves ../client/dist in production.
COPY --from=client-build /app/client/dist /app/client/dist

RUN mkdir -p "$UPLOAD_DIR" && chown -R node:node "$UPLOAD_DIR"
USER node

EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "index.js"]
