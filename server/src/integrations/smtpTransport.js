import nodemailer from 'nodemailer';
import config from '../config/index.js';

export const EMAIL_ADDRESS_PATTERN = /^[^\s@<>(),;]+@[^\s@<>(),;]+\.[^\s@<>(),;]+$/;

export function createSmtpTransport(smtp = config.smtp) {
  if (!smtp.host || !smtp.user || !smtp.password || !EMAIL_ADDRESS_PATTERN.test(smtp.from)) {
    throw new Error('SMTP_CONFIGURATION_MISSING');
  }
  if (!Number.isSafeInteger(smtp.port) || smtp.port < 1 || smtp.port > 65535) {
    throw new Error('SMTP_PORT_INVALID');
  }
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    requireTLS: smtp.port !== 465,
    auth: { user: smtp.user, pass: smtp.password },
    disableFileAccess: true,
    disableUrlAccess: true,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}
