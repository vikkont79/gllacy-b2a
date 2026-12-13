import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { getOrderForPayment } from '@/features/order-payment/api/getOrderForPayment'
import { OrderPayPage } from '@/sections/order-pay'

const isUuid = (value: string): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  )

export const metadata: Metadata = {
  title: 'Оплата заказа',
  robots: { index: false, follow: false },
}

export default async function OrderPay({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ returned?: string }>
}) {
  const { id } = await params
  const { returned } = await searchParams

  if (!isUuid(id)) {
    notFound()
  }

  const order = await getOrderForPayment(id)

  return <OrderPayPage order={order} returned={returned === '1'} />
}
