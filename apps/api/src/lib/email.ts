import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { logger } from "./logger.js";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

export function createEmailSender(): EmailSender {
  const hasSmtp = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);

  if (hasSmtp) {
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });

    return {
      async send(message: EmailMessage) {
        await transporter.sendMail({
          from: env.SMTP_FROM,
          to: message.to,
          subject: message.subject,
          text: message.text,
        });
        logger.info("Email sent via SMTP", { to: message.to, subject: message.subject });
      },
    };
  }

  return {
    async send(message: EmailMessage) {
      // Step 2: If no email account is configured in development, print the email in the API console.
      if (env.NODE_ENV === "development") {
        console.log("\n================ [DEV EMAIL CONSOLE] ================");
        console.log(`To: ${message.to}`);
        console.log(`Subject: ${message.subject}`);
        console.log("-----------------------------------------------------");
        console.log(message.text);
        console.log("=====================================================\n");
      } else if (env.NODE_ENV === "production") {
        logger.warn("SMTP is not configured in production; email not delivered", {
          to: message.to,
          subject: message.subject,
        });
      }
    },
  };
}
