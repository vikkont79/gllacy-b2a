import { and, eq, isNull, or } from 'drizzle-orm'
import { NextResponse } from 'next/server'

import { db } from '@db/client'
import { orders } from '@db/schema'
import { enqueuePaidOrderProcessing } from '@/features/order-payment/api/enqueuePaidOrderProcessing'
import { getYooKassaPayment } from '@/features/order-payment/lib'

export const runtime = 'nodejs'

const sideEffectsDone = (order: {
  pdfGeneratedAt: Date | null
  adminEmailSentAt: Date | null
  customerEmailSentAt: Date | null
}): boolean =>
  order.pdfGeneratedAt !== null &&
  order.adminEmailSentAt !== null &&
  order.customerEmailSentAt !== null

export async function POST(request: Request) {
  let payload: unknown

  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const object = (payload as { object?: { id?: unknown } } | null)?.object
  const paymentId = typeof object?.id === 'string' ? object.id : null

  if (!paymentId) {
    console.warn('yookassa webhook ignored: missing payment id')
    return NextResponse.json({ error: 'payment id is required' }, { status: 400 })
  }

  const payment = await getYooKassaPayment(paymentId)
  const orderId =
    typeof payment.metadata?.order_id === 'string' ? payment.metadata.order_id : null

  if (!orderId) {
    console.warn('yookassa webhook ignored: missing metadata.order_id', { paymentId })
    return NextResponse.json({ ok: true })
  }

  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
  })

  if (!order) {
    console.warn('yookassa webhook ignored: order not found', { orderId, paymentId })
    return NextResponse.json({ ok: true })
  }

  if (order.paymentId && order.paymentId !== payment.id) {
    console.warn('yookassa webhook ignored: payment id mismatch', {
      orderId,
      paymentId,
      boundPaymentId: order.paymentId,
    })
    return NextResponse.json({ ok: true })
  }

  if (!order.paymentId) {
    try {
      await db
        .update(orders)
        .set({
          paymentId: payment.id,
          paymentProvider: 'yookassa',
        })
        .where(and(eq(orders.id, order.id), isNull(orders.paymentId)))
    } catch (error) {
      console.error('yookassa webhook: failed to bind payment id', { orderId, paymentId, error })
      return NextResponse.json({ error: 'Failed to bind payment' }, { status: 500 })
    }

    const boundOrder = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      columns: { paymentId: true },
    })

    if (!boundOrder || boundOrder.paymentId !== payment.id) {
      console.warn('yookassa webhook ignored: payment id was bound to another payment', {
        orderId,
        paymentId,
        boundPaymentId: boundOrder?.paymentId ?? null,
      })
      return NextResponse.json({ ok: true })
    }
  }

  const nextOrderStatus =
    payment.status === 'succeeded'
      ? 'paid'
      : payment.status === 'canceled'
        ? 'canceled'
        : 'pending'
  const paidAt = nextOrderStatus === 'paid' ? (order.paidAt ?? new Date()) : order.paidAt

  await db
    .update(orders)
    .set({
      paymentId: payment.id,
      paymentProvider: 'yookassa',
      paymentStatus: payment.status,
      status: nextOrderStatus,
      paidAt,
    })
    .where(
      and(
        eq(orders.id, order.id),
        or(isNull(orders.paymentId), eq(orders.paymentId, payment.id)),
      ),
    )

  const shouldEnqueue =
    nextOrderStatus === 'paid' && (order.status !== 'paid' || !sideEffectsDone(order))

  if (shouldEnqueue) {
    await enqueuePaidOrderProcessing(order.id)
  }

  return NextResponse.json({ ok: true })
}
