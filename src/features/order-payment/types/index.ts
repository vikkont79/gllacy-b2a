export type PaymentActionResult =
  | {
      success: true
      confirmationUrl: string | null
      orderStatus: 'pending' | 'paid' | 'canceled'
    }
  | {
      success: false
      code: 'NOT_FOUND' | 'PAYMENT_UNAVAILABLE' | 'INTERNAL'
      error: string
    }

export type OrderPaymentView = {
  id: string
  orderStatus: 'pending' | 'paid' | 'canceled'
  paymentStatus: 'pending' | 'waiting_for_capture' | 'succeeded' | 'canceled' | null
  canPay: boolean
  confirmationUrl: string | null
  totalAmount: number
  hasPayment: boolean
}
