import { Link } from '@/shared/ui'

import styles from './OrderPayPage.module.css'

const OrderPayPage = () => {
  return (
    <main id="content" tabIndex={-1} className={`wrapper ${styles.page}`}>
      <h1 className="title">Заказ создан</h1>
      <p className={styles.text}>
        Оплата будет подключена позже. Заказ сохранён, менеджер сможет увидеть его в системе.
      </p>
      <Link href="/products">Вернуться в каталог</Link>
    </main>
  )
}

export { OrderPayPage }
