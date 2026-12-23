import type { OrderPaymentView } from '@/features/order-payment/types'
import { formatPrice } from '@/shared/lib/formatPrice'
import { Link } from '@/shared/ui'

import { OrderPaymentActions } from '../OrderPaymentActions/OrderPaymentActions'
import styles from './OrderPayPage.module.css'

const STATUS_LABEL = {
  pending: 'Ожидает оплаты',
  paid: 'Оплачен',
  canceled: 'Отменён',
} as const

interface OrderPayPageProps {
  order: OrderPaymentView
  returned: boolean
}

const OrderPayPage = ({ order, returned }: OrderPayPageProps) => {
  return (
    <main id="content" tabIndex={-1} className={`wrapper ${styles.page}`}>
      <h1 className="title">Оплата заказа</h1>
      <p className={styles.text}>Заказ {order.id}</p>
      <p className={styles.text}>Сумма: {formatPrice(order.totalAmount)}</p>
      <p className={styles.text}>Статус: {STATUS_LABEL[order.orderStatus]}</p>
      <OrderPaymentActions order={order} returned={returned} />
      <Link href="/products">Вернуться в каталог</Link>
    </main>
  )
}

export { OrderPayPage }
