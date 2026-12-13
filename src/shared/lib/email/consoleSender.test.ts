import { afterEach, describe, expect, it, vi } from 'vitest'
import { consoleSender } from './consoleSender'

const captureConsole = () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})

  return {
    log,
    output: () => log.mock.calls.flat().join('\n'),
  }
}

describe('consoleSender', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('печатает ссылку для копирования без экранирования', async () => {
    const { output } = captureConsole()
    const url = 'https://glaicy.vercel.app/verify?token=abc&callbackURL=%2F&errorCallbackURL=%2F'

    await consoleSender.send({
      to: 'user@example.com',
      subject: 'Вход на сайт',
      url,
      html: '<a href="placeholder">Войти</a>',
    })

    expect(output()).toContain(url)
    expect(output()).not.toContain('&amp;callbackURL')
  })

  it('не показывает метку режима', async () => {
    const { output } = captureConsole()

    await consoleSender.send({
      to: 'user@example.com',
      subject: 'Вход на сайт',
      url: 'https://glaicy.vercel.app/verify?token=abc',
      html: '',
    })

    expect(output()).toContain('========== EMAIL ==========')
    expect(output()).not.toContain('(dev)')
  })

  it('печатает получателя, тему и html', async () => {
    const { output } = captureConsole()

    await consoleSender.send({
      to: 'user@example.com',
      subject: 'Вход на сайт',
      url: 'https://glaicy.vercel.app/verify?token=abc',
      html: '<p>Тело письма</p>',
    })

    expect(output()).toContain('user@example.com')
    expect(output()).toContain('Вход на сайт')
    expect(output()).toContain('<p>Тело письма</p>')
  })

  it('печатает письмо без url и с вложениями', async () => {
    const { output } = captureConsole()

    await consoleSender.send({
      to: 'user@example.com',
      subject: 'Заказ оплачен',
      html: '<p>Заказ</p>',
      attachments: [
        {
          filename: 'order.pdf',
          content: Buffer.from('%PDF-1.4'),
          contentType: 'application/pdf',
        },
      ],
    })

    expect(output()).toContain('Subject: Заказ оплачен')
    expect(output()).toContain('Attachments: order.pdf (8 bytes)')
    expect(output()).not.toContain('URL:')
  })
})
