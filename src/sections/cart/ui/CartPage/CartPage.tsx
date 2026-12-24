import { headers } from 'next/headers'
import { connection } from 'next/server'

import { getCart } from '@/features/cart/api/getCart'
import { auth } from '@/shared/lib/auth'
import { ErrorState } from '@/shared/ui'

import { CartPageClient } from './CartPageClient'
import styles from './CartPage.module.css'

const CartPage = async () => {
  await connection()

  const [result, session] = await Promise.all([
    getCart(),
    auth.api.getSession({ headers: await headers() }),
  ])

  return (
    <main id="content" tabIndex={-1} className="wrapper">
      <h1 className={`title ${styles.title}`}>Корзина</h1>
      {result.success ? (
        <CartPageClient cart={result.cart} initialEmail={session?.user.email ?? ''} />
      ) : (
        <ErrorState message={result.error} />
      )}
    </main>
  )
}

export { CartPage }
