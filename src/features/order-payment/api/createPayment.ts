'use server'

import { randomUUID } from 'node:crypto'

import { eq } from 'drizzle-orm'

import { db } from '@db/client'
import { orders } from '@db/schema'
import { SITE_URL } from '@/shared/config'
import { readCartOwner } from '@/features/cart/api/cartOwner'

import { canAccessOrder } from '../lib'
import { createYooKassaPayment, getYooKassaPayment } from '../lib'
import type { PaymentActionResult } from '../types'

const ACTIVE_PAYMENT_STATUSES = new Set(['pending', 'waiting_for_capture'])

export const createPayment = async (orderId: string): Promise<PaymentActionResult> => {
  try {
    const owner = await readCartOwner()
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    })

    if (!order || !canAccessOrder(order, owner)) {
      console.warn('order payment create access denied', {
        orderFound: Boolean(order),
        hasOrderUserId: Boolean(order?.userId),
        hasGuestCartId: Boolean(order?.guestCartId),
        ownerType: owner.type,
        hasOwnerGuestId: Boolean(owner.guestId),
      })
      return { success: false, code: 'NOT_FOUND', error: 'Заказ не найден' }
    }

    if (order.status === 'paid') {
      return { success: true, confirmationUrl: null, orderStatus: 'paid' }
    }

    if (order.paymentId && order.paymentStatus && ACTIVE_PAYMENT_STATUSES.has(order.paymentStatus)) {
      let confirmationUrl = order.confirmationUrl

      if (!confirmationUrl) {
        const payment = await getYooKassaPayment(order.paymentId)

        if (payment.metadata?.order_id !== order.id) {
          return { success: false, code: 'INTERNAL', error: 'Не удалось подтвердить платёж' }
        }

        confirmationUrl = payment.confirmation?.confirmation_url ?? null

        if (confirmationUrl) {
          await db
            .update(orders)
            .set({
              confirmationUrl,
              paymentStatus: payment.status,
            })
            .where(eq(orders.id, order.id))
        }
      }

      return { success: true, confirmationUrl, orderStatus: order.status }
    }

    if (order.paymentId && order.paymentStatus === 'succeeded') {
      return {
        success: true,
        confirmationUrl: order.confirmationUrl,
        orderStatus: order.status,
      }
    }

    const idempotenceKey = randomUUID()
    const payment = await createYooKassaPayment({
      orderId: order.id,
      amountRub: order.totalAmount / 100,
      returnUrl: `${SITE_URL}/order/${order.id}/pay?returned=1`,
      idempotenceKey,
      description: `Заказ ${order.id}`,
    })

    if (payment.metadata?.order_id !== order.id) {
      return { success: false, code: 'INTERNAL', error: 'Не удалось создать платёж' }
    }

    await db
      .update(orders)
      .set({
        paymentId: payment.id,
        paymentProvider: 'yookassa',
        paymentStatus: payment.status,
        confirmationUrl: payment.confirmation?.confirmation_url ?? null,
        status: 'pending',
      })
      .where(eq(orders.id, order.id))

    return {
      success: true,
      confirmationUrl: payment.confirmation?.confirmation_url ?? null,
      orderStatus: 'pending',
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : ''

    if (message === 'YOOKASSA_NOT_CONFIGURED') {
      return { success: false, code: 'PAYMENT_UNAVAILABLE', error: 'Оплата временно недоступна' }
    }

    console.error('createPayment failed', { orderId, error })
    return { success: false, code: 'INTERNAL', error: 'Не удалось создать платёж' }
  }
}
