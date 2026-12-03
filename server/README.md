# Chirp — Server

Express + Socket.io API backed by MongoDB, with Redis and SMTP for email OTPs
and Cloudinary (or local disk) for images.

Setup, configuration, the API reference and deployment are documented in the
[main README](../README.md).

```bash
cp .env.example .env   # then edit; DISABLE_OTP=true needs only MONGO_URI + JWT_SECRET
npm install
npm run dev            # http://localhost:5000, restarts on change
```

MongoDB, Redis and Mailpit can be started with Docker from the repo root:
`docker compose -f docker-compose.dev.yml up -d mongo redis mailpit`.
