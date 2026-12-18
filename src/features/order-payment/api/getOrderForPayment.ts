import 'server-only'

import { eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'

import { db } from '@db/client'
import { orders } from '@db/schema'
import { readCartOwner } from '@/features/cart/api/cartOwner'

import { canAccessOrder } from '../lib'
import type { OrderPaymentView } from '../types'

export const getOrderForPayment = async (orderId: string): Promise<OrderPaymentView> => {
  const owner = await readCartOwner()

  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
    columns: {
      id: true,
      userId: true,
      guestCartId: true,
      status: true,
      paymentStatus: true,
      confirmationUrl: true,
      totalAmount: true,
      paymentId: true,
    },
  })

  if (!order || !canAccessOrder(order, owner)) {
    console.warn('order payment access denied', {
      orderFound: Boolean(order),
      hasOrderUserId: Boolean(order?.userId),
      hasGuestCartId: Boolean(order?.guestCartId),
      ownerType: owner.type,
      hasOwnerGuestId: Boolean(owner.guestId),
    })
    notFound()
  }

  return {
    id: order.id,
    orderStatus: order.status,
    paymentStatus: order.paymentStatus,
    canPay: order.status !== 'paid',
    confirmationUrl: order.confirmationUrl,
    totalAmount: order.totalAmount,
    hasPayment: order.paymentId !== null,
  }
}
