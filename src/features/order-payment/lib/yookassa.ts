import 'server-only'

import { env } from '@/shared/lib/env'

const YOOKASSA_API = 'https://api.yookassa.ru/v3'

export type YooKassaPayment = {
  id: string
  status: 'pending' | 'waiting_for_capture' | 'succeeded' | 'canceled'
  paid: boolean
  metadata?: Record<string, unknown>
  confirmation?: { type?: string; confirmation_url?: string }
}

const getAuthHeader = (): string => {
  const shopId = env.YOOKASSA_SHOP_ID
  const secretKey = env.YOOKASSA_SECRET_KEY

  if (!shopId || !secretKey) {
    throw new Error('YOOKASSA_NOT_CONFIGURED')
  }

  return `Basic ${Buffer.from(`${shopId}:${secretKey}`).toString('base64')}`
}

const parsePayment = (value: unknown): YooKassaPayment => {
  const payment = value as Record<string, unknown>
  const confirmation = payment.confirmation as Record<string, unknown> | undefined

  return {
    id: String(payment.id),
    status: payment.status as YooKassaPayment['status'],
    paid: Boolean(payment.paid),
    metadata: (payment.metadata as Record<string, unknown> | undefined) ?? undefined,
    confirmation: confirmation
      ? {
          type: confirmation.type ? String(confirmation.type) : undefined,
          confirmation_url: confirmation.confirmation_url
            ? String(confirmation.confirmation_url)
            : undefined,
        }
      : undefined,
  }
}

export const createYooKassaPayment = async (params: {
  orderId: string
  amountRub: number
  returnUrl: string
  idempotenceKey: string
  description: string
}): Promise<YooKassaPayment> => {
  const response = await fetch(`${YOOKASSA_API}/payments`, {
    method: 'POST',
    headers: {
      Authorization: getAuthHeader(),
      'Content-Type': 'application/json',
      'Idempotence-Key': params.idempotenceKey,
    },
    body: JSON.stringify({
      amount: { value: params.amountRub.toFixed(2), currency: 'RUB' },
      capture: true,
      confirmation: { type: 'redirect', return_url: params.returnUrl },
      metadata: { order_id: params.orderId },
      description: params.description,
    }),
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new Error(`YOOKASSA_CREATE_FAILED:${response.status}`)
  }

  return parsePayment(await response.json())
}

export const getYooKassaPayment = async (paymentId: string): Promise<YooKassaPayment> => {
  const response = await fetch(`${YOOKASSA_API}/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    headers: { Authorization: getAuthHeader() },
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new Error(`YOOKASSA_GET_FAILED:${response.status}`)
  }

  return parsePayment(await response.json())
}
