import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { OrderPayPage } from '@/sections/order-pay'

const isUuid = (value: string): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  )

export const metadata: Metadata = {
  title: 'Оплата заказа',
  robots: { index: false, follow: false },
}

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  if (!isUuid(id)) {
    notFound()
  }

  return <OrderPayPage />
}
