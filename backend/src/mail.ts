import { logger } from "./logger";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface MailSender {
  send(message: MailMessage): Promise<void>;
}

/** Stub intencional: trocar por um provedor aprovado sem acoplar a autenticação a ele. */
const stubMailSender: MailSender = {
  async send(message) {
    // Não registrar o corpo, links ou tokens de uso único.
    logger.warn("Envio de e-mail não configurado; mensagem de autenticação não foi entregue", {
      recipientDomain: message.to.split("@")[1] || "invalid",
      subject: message.subject,
    });
  },
};

let sender: MailSender = stubMailSender;

export function configureMailSender(next: MailSender): void {
  sender = next;
}

export async function sendMail(message: MailMessage): Promise<void> {
  await sender.send(message);
}
