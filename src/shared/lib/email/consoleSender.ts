import type { EmailMessage, EmailSender } from './types'

const consoleSender: EmailSender = {
  send: async (message: EmailMessage) => {
    console.log('\n========== EMAIL ==========')
    console.log(`To: ${message.to}`)
    console.log(`Subject: ${message.subject}`)

    if (message.url) {
      console.log(`URL: ${message.url}`)
    }

    if (message.attachments?.length) {
      console.log(
        `Attachments: ${message.attachments.map((attachment) => `${attachment.filename} (${attachment.content.length} bytes)`).join(', ')}`,
      )
    }

    console.log(`HTML:\n${message.html}`)
    console.log('=================================\n')
  },
}

export { consoleSender }
