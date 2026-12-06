import { describe, expect, it } from 'vitest'

import { createOrderSchema } from './index'

describe('createOrderSchema', () => {
  it('normalizes contacts and accepts uuid v4 idempotency key', () => {
    const result = createOrderSchema.safeParse({
      email: '  User@Example.com ',
      phone: '8 (999) 123-45-67',
      address: '  Москва, ул. Тестовая, 1  ',
      idempotencyKey: '11111111-1111-4111-8111-111111111111',
    })

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data).toEqual({
        email: 'user@example.com',
        phone: '+79991234567',
        address: 'Москва, ул. Тестовая, 1',
        idempotencyKey: '11111111-1111-4111-8111-111111111111',
      })
    }
  })

  it('rejects invalid phone and idempotency key', () => {
    const result = createOrderSchema.safeParse({
      email: 'user@example.com',
      phone: '123',
      address: 'Короткий',
      idempotencyKey: 'not-uuid',
    })

    expect(result.success).toBe(false)
  })
})
