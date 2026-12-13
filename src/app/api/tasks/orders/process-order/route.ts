import { verifySignatureAppRouter } from '@upstash/qstash/nextjs'
import { NextResponse } from 'next/server'

import { processPaidOrder } from '@/features/order-payment/api/processPaidOrder'
import { env } from '@/shared/lib/env'

export const runtime = 'nodejs'

const handler = async (request: Request) => {
  if (!env.QSTASH_CURRENT_SIGNING_KEY || !env.QSTASH_NEXT_SIGNING_KEY) {
    return NextResponse.json({ error: 'QStash is not configured' }, { status: 500 })
  }

  const body = (await request.json()) as { orderId?: unknown }
  const orderId = typeof body.orderId === 'string' ? body.orderId : null

  if (!orderId) {
    return NextResponse.json({ error: 'orderId is required' }, { status: 400 })
  }

  await processPaidOrder(orderId)

  return NextResponse.json({ ok: true })
}

export const POST = verifySignatureAppRouter(handler, {
  currentSigningKey: env.QSTASH_CURRENT_SIGNING_KEY,
  nextSigningKey: env.QSTASH_NEXT_SIGNING_KEY,
})
