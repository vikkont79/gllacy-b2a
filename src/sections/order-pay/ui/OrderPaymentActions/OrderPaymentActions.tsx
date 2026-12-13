'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

import { createPayment } from '@/features/order-payment/api/createPayment'
import { syncPaymentStatus } from '@/features/order-payment/api/syncPaymentStatus'
import type { OrderPaymentView } from '@/features/order-payment/types'
import { Button } from '@/shared/ui'

import styles from './OrderPaymentActions.module.css'

const POLL_INTERVAL_MS = 4000
const POLL_ATTEMPTS = 8

interface OrderPaymentActionsProps {
  order: OrderPaymentView
  returned: boolean
}

const OrderPaymentActions = ({ order, returned }: OrderPaymentActionsProps) => {
  const router = useRouter()
  const [orderStatus, setOrderStatus] = useState(order.orderStatus)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [processing, setProcessing] = useState(false)

  useEffect(() => {
    if (orderStatus === 'paid' || orderStatus === 'canceled') return
    if (!returned && !order.hasPayment) return

    let cancelled = false
    let attempts = 0
    let timer: number | undefined

    const tick = async () => {
      attempts += 1

      const result = await syncPaymentStatus(order.id)

      if (cancelled) return

      if (!result.success) {
        if (result.code === 'NOT_FOUND') {
          router.replace('/404')
          return
        }

        setError(result.error)
        return
      }

      setOrderStatus(result.orderStatus)

      if (result.orderStatus === 'paid' || result.orderStatus === 'canceled') {
        setProcessing(false)
        return
      }

      if (attempts >= POLL_ATTEMPTS) {
        setProcessing(true)
        return
      }

      timer = window.setTimeout(tick, POLL_INTERVAL_MS)
    }

    void tick()

    return () => {
      cancelled = true
      if (timer !== undefined) {
        window.clearTimeout(timer)
      }
    }
  }, [order.hasPayment, order.id, orderStatus, returned, router])

  const handlePay = async () => {
    if (pending || processing) return

    setPending(true)
    setError(null)

    const result = await createPayment(order.id)

    setPending(false)

    if (!result.success) {
      if (result.code === 'NOT_FOUND') {
        router.replace('/404')
        return
      }

      setError(result.error)
      return
    }

    setOrderStatus(result.orderStatus)

    if (result.confirmationUrl) {
      window.location.assign(result.confirmationUrl)
      return
    }

    if (result.orderStatus !== 'paid') {
      setError('Ссылка на оплату недоступна')
    }
  }

  if (orderStatus === 'paid') {
    return <p className={styles.status}>Заказ оплачен.</p>
  }

  return (
    <div className={styles.actions}>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      {processing ? <p className={styles.status}>Платёж обрабатывается. Статус обновится автоматически.</p> : null}
      <Button type="button" onClick={handlePay} disabled={pending || processing}>
        {pending ? 'Переходим к оплате…' : orderStatus === 'canceled' ? 'Оплатить снова' : 'Оплатить'}
      </Button>
    </div>
  )
}

export { OrderPaymentActions }
