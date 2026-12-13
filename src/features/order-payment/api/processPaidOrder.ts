import 'server-only'

import { eq } from 'drizzle-orm'

import { db } from '@db/client'
import { orderFiles, orders } from '@db/schema'
import { getEmailSender } from '@/shared/lib/email'
import { env } from '@/shared/lib/env'

import { buildAdminOrderEmail, buildCustomerOrderEmail } from '../lib/orderEmail'
import { renderOrderPdf } from '../lib/orderPdf'

export const processPaidOrder = async (orderId: string): Promise<void> => {
  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
    with: { items: true },
  })

  if (!order || order.status !== 'paid') return

  let pdf = (
    await db.query.orderFiles.findFirst({
      where: eq(orderFiles.orderId, order.id),
      columns: { pdfBlob: true },
    })
  )?.pdfBlob ?? null

  if (!pdf) {
    pdf = await renderOrderPdf(order, order.items)

    await db
      .insert(orderFiles)
      .values({ orderId: order.id, pdfBlob: pdf })
      .onConflictDoNothing({ target: orderFiles.orderId })

    await db.update(orders).set({ pdfGeneratedAt: new Date() }).where(eq(orders.id, order.id))

    pdf = (
      await db.query.orderFiles.findFirst({
        where: eq(orderFiles.orderId, order.id),
        columns: { pdfBlob: true },
      })
    )?.pdfBlob ?? pdf
  } else if (!order.pdfGeneratedAt) {
    await db.update(orders).set({ pdfGeneratedAt: new Date() }).where(eq(orders.id, order.id))
  }

  const sender = getEmailSender()
  const attachment = {
    filename: `order-${order.id}.pdf`,
    content: pdf,
    contentType: 'application/pdf',
  }

  if (!order.adminEmailSentAt) {
    const adminEmail = env.ORDER_ADMIN_EMAIL

    if (adminEmail) {
      const message = buildAdminOrderEmail(order, order.items)
      await sender.send({ to: adminEmail, ...message, attachments: [attachment] })
      await db
        .update(orders)
        .set({ adminEmailSentAt: new Date() })
        .where(eq(orders.id, order.id))
    } else {
      console.error('processPaidOrder: ORDER_ADMIN_EMAIL не задан, admin письмо пропущено', {
        orderId: order.id,
      })
    }
  }

  if (!order.customerEmailSentAt) {
    const message = buildCustomerOrderEmail(order, order.items)
    await sender.send({ to: order.email, ...message, attachments: [attachment] })
    await db
      .update(orders)
      .set({ customerEmailSentAt: new Date() })
      .where(eq(orders.id, order.id))
  }
}
