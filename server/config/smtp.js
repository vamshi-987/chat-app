import nodemailer from "nodemailer";

// SMTP transport for sending OTP emails. Configure these in server/.env:
//   SMTP_HOST   e.g. smtp.gmail.com
//   SMTP_PORT   e.g. 587 (STARTTLS) or 465 (SSL)
//   SMTP_SECURE "true" for port 465, otherwise "false"
//   SMTP_USER   the SMTP account/login
//   SMTP_PASS   the SMTP password / app password
const host = process.env.SMTP_HOST;
const port = Number(process.env.SMTP_PORT) || 587;
const user = process.env.SMTP_USER;
const pass = process.env.SMTP_PASS;

// SMTP_USER / SMTP_PASS may be blank for servers that need no login (e.g. the
// Mailpit container used for local development).
if (!host) {
  console.warn(
    "SMTP_HOST is not set. OTP emails will fail until you configure SMTP in server/.env " +
      "(fine to ignore if DISABLE_OTP=true)"
  );
}

// `secure` must be true only for implicit-TLS ports (465). For 587 we use
// STARTTLS, which nodemailer negotiates automatically with secure=false.
const secure =
  process.env.SMTP_SECURE != null
    ? process.env.SMTP_SECURE === "true"
    : port === 465;

const transporter = nodemailer.createTransport({
  host,
  port,
  secure,
  auth: user && pass ? { user, pass } : undefined,
});

export default transporter;
