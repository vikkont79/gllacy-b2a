export const ORDER_STATUS_VALUES = ['pending', 'paid', 'canceled'] as const
export type OrderStatus = (typeof ORDER_STATUS_VALUES)[number]

export const PAYMENT_PROVIDER_VALUES = ['yookassa'] as const
export type PaymentProvider = (typeof PAYMENT_PROVIDER_VALUES)[number]

export const PAYMENT_STATUS_VALUES = [
  'pending',
  'waiting_for_capture',
  'succeeded',
  'canceled',
] as const
export type PaymentStatus = (typeof PAYMENT_STATUS_VALUES)[number]

export type OrderRow = {
  id: string
  status: OrderStatus
  userId: string | null
  guestCartId: string | null
  idempotencyKey: string
  email: string
  phone: string
  address: string
  totalAmount: number
  currency: 'RUB'
  paymentId: string | null
  paymentProvider: PaymentProvider | null
  paymentStatus: PaymentStatus | null
  paidAt: Date | null
  confirmationUrl: string | null
  pdfGeneratedAt: Date | null
  adminEmailSentAt: Date | null
  customerEmailSentAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export type OrderItemRow = {
  id: number
  orderId: string
  productId: number
  slug: string
  name: string
  price: number
  quantity: number
  lineTotal: number
}

export type OrderItemSnapshot = Pick<
  OrderItemRow,
  'productId' | 'slug' | 'name' | 'price' | 'quantity' | 'lineTotal'
>

export type OrderFileRow = {
  orderId: string
  pdfBlob: Buffer
  createdAt: Date
}
