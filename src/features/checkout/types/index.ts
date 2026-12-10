import { z } from 'zod'

import { normalizePhone } from '../lib/normalizePhone'

const emailField = z
  .string()
  .trim()
  .min(1, 'Введите email')
  .max(254, 'Email слишком длинный')
  .pipe(z.email('Неверный email'))
  .transform((value) => value.toLowerCase())

const phoneField = z
  .string()
  .trim()
  .min(1, 'Введите телефон')
  .transform((value) => normalizePhone(value))
  .pipe(z.string().regex(/^\+7\d{10}$/, 'Введите телефон в формате +7XXXXXXXXXX'))

const addressField = z
  .string()
  .trim()
  .min(10, 'Введите адрес полностью')
  .max(500, 'Адрес слишком длинный')

export const createOrderSchema = z.object({
  email: emailField,
  phone: phoneField,
  address: addressField,
  idempotencyKey: z.string().uuidv4('Некорректный ключ запроса'),
})

export type CreateOrderInput = z.input<typeof createOrderSchema>
export type CreateOrderValues = z.output<typeof createOrderSchema>

export const CREATE_ORDER_ERROR_CODES = [
  'VALIDATION',
  'IDEMPOTENCY_CONFLICT',
  'NO_AVAILABLE_ITEMS',
  'CART_UNAVAILABLE',
  'INTERNAL',
] as const

export type CreateOrderErrorCode = (typeof CREATE_ORDER_ERROR_CODES)[number]

export type CreateOrderField = keyof CreateOrderValues

export type CreateOrderResult =
  | { success: true; orderId: string; cartCount: number }
  | {
      success: false
      error: string
      code: CreateOrderErrorCode
      fieldErrors?: Partial<Record<CreateOrderField, string>>
    }
