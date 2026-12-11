import nodemailer, { Transporter } from 'nodemailer';
import type { Sender } from '@prisma/client';
import { env } from '../config/env';

const transports = new Map<string, Transporter>();

function getTransport(sender: Sender): Transporter {
  let transport = transports.get(sender.id);
  if (!transport) {
    transport = nodemailer.createTransport({
      pool: true,
      maxConnections: 2,
      host: sender.host,
      port: sender.port,
      secure: sender.secure,
      auth: {
        user: sender.smtpUser,
        pass: sender.smtpPass,
      },
      connectionTimeout: 30_000,
      greetingTimeout: 30_000,
      socketTimeout: 45_000,
    });
    transports.set(sender.id, transport);
  }
  return transport;
}

export interface SendResult {
  messageId: string;
  previewUrl: string | null;
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function sendMail(
  sender: Sender,
  msg: { to: string; subject: string; body: string; emailId: string },
): Promise<SendResult> {
  if (env.SMTP_DRY_RUN) {
    return { messageId: `dry-run-${msg.emailId}`, previewUrl: null };
  }

  const isHtml = /<[a-z][\s\S]*>/i.test(msg.body);
  const info = await getTransport(sender).sendMail({
    from: sender.email,
    to: msg.to,
    subject: msg.subject,
    text: isHtml ? stripHtml(msg.body) : msg.body,
    ...(isHtml ? { html: msg.body } : {}),
    headers: { 'X-Email-Id': msg.emailId },
  });

  return {
    messageId: info.messageId,
    previewUrl: nodemailer.getTestMessageUrl(info) || null,
  };
}
