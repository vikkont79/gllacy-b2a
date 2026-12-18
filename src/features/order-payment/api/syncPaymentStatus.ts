'use server'

import { eq } from 'drizzle-orm'

import { db } from '@db/client'
import { orders } from '@db/schema'
import { readCartOwner } from '@/features/cart/api/cartOwner'

import { canAccessOrder } from '../lib'
import { getYooKassaPayment } from '../lib'
import type { PaymentActionResult } from '../types'
import { enqueuePaidOrderProcessing } from './enqueuePaidOrderProcessing'

const sideEffectsDone = (order: {
  pdfGeneratedAt: Date | null
  adminEmailSentAt: Date | null
  customerEmailSentAt: Date | null
}): boolean =>
  order.pdfGeneratedAt !== null &&
  order.adminEmailSentAt !== null &&
  order.customerEmailSentAt !== null

export const syncPaymentStatus = async (orderId: string): Promise<PaymentActionResult> => {
  try {
    const owner = await readCartOwner()
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    })

    if (!order || !canAccessOrder(order, owner)) {
      console.warn('order payment sync access denied', {
        orderFound: Boolean(order),
        hasOrderUserId: Boolean(order?.userId),
        hasGuestCartId: Boolean(order?.guestCartId),
        ownerType: owner.type,
        hasOwnerGuestId: Boolean(owner.guestId),
      })
      return { success: false, code: 'NOT_FOUND', error: 'Заказ не найден' }
    }

    if (!order.paymentId) {
      return {
        success: true,
        confirmationUrl: order.confirmationUrl,
        orderStatus: order.status,
      }
    }

    const payment = await getYooKassaPayment(order.paymentId)

    if (payment.metadata?.order_id !== order.id) {
      return { success: false, code: 'INTERNAL', error: 'Не удалось подтвердить платёж' }
    }

    const nextOrderStatus =
      payment.status === 'succeeded'
        ? 'paid'
        : payment.status === 'canceled'
          ? 'canceled'
          : 'pending'
    const paidAt = nextOrderStatus === 'paid' ? (order.paidAt ?? new Date()) : order.paidAt
    const confirmationUrl =
      nextOrderStatus === 'pending'
        ? (payment.confirmation?.confirmation_url ?? order.confirmationUrl)
        : order.confirmationUrl

    const shouldUpdate =
      order.paymentStatus !== payment.status ||
      order.status !== nextOrderStatus ||
      (nextOrderStatus === 'paid' && order.paidAt === null) ||
      confirmationUrl !== order.confirmationUrl

    if (shouldUpdate) {
      await db
        .update(orders)
        .set({
          paymentStatus: payment.status,
          status: nextOrderStatus,
          paidAt,
          confirmationUrl,
        })
        .where(eq(orders.id, order.id))
    }

    const shouldEnqueue =
      nextOrderStatus === 'paid' && (order.status !== 'paid' || !sideEffectsDone(order))

    if (shouldEnqueue) {
      await enqueuePaidOrderProcessing(order.id)
    }

    return {
      success: true,
      confirmationUrl,
      orderStatus: nextOrderStatus,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : ''

    if (message === 'YOOKASSA_NOT_CONFIGURED') {
      return { success: false, code: 'PAYMENT_UNAVAILABLE', error: 'Оплата временно недоступна' }
    }

    console.error('syncPaymentStatus failed', { orderId, error })
    return { success: false, code: 'INTERNAL', error: 'Не удалось проверить оплату' }
  }
}
