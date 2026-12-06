import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let transporter = null;
const smtpReady = () => !!(env.smtp.host && env.smtp.user && env.smtp.pass);

export async function sendMail({ to, subject, text }) {
  if (!smtpReady()) {
    // Zero-budget fallback: no SMTP configured, so print the mail to server logs (visible in Render → Logs).
    console.log(`\n[mail:console] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return { delivered: false };
  }
  transporter ??= nodemailer.createTransport({
    host: env.smtp.host, port: env.smtp.port, secure: env.smtp.port === 465,
    auth: { user: env.smtp.user, pass: env.smtp.pass },
  });
  await transporter.sendMail({ from: env.smtp.from, to, subject, text });
  return { delivered: true };
}
