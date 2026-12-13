export type EmailAttachment = {
  filename: string
  content: Buffer
  contentType?: string
}

export type EmailMessage = {
  to: string
  subject: string
  html: string
  url?: string
  attachments?: EmailAttachment[]
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>
}
