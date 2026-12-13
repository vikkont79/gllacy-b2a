import { Resend } from 'resend'
import type { EmailMessage, EmailSender } from './types'

const FROM_ADDRESS = 'onboarding@resend.dev'

const createResendSender = (apiKey: string): EmailSender => {
  const resend = new Resend(apiKey)

  return {
    send: async (message: EmailMessage) => {
      const { error } = await resend.emails.send({
        from: FROM_ADDRESS,
        to: message.to,
        subject: message.subject,
        html: message.html,
        attachments: message.attachments?.map((attachment) => ({
          filename: attachment.filename,
          content: attachment.content,
          contentType: attachment.contentType,
        })),
      })

      if (error) {
        throw new Error(`Ошибка Resend: ${error.message}`)
      }
    },
  }
}

export { createResendSender }
