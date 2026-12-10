'use client'

import { useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

import { formatPrice } from '@/shared/lib/formatPrice'
import { closeModal } from '@/shared/lib/modal'
import { Button, ConfirmModal } from '@/shared/ui'

import { clearCart } from '../../api/clearCart'
import { removeFromCart } from '../../api/removeFromCart'
import { setCartQuantity } from '../../api/setCartQuantity'
import { calculateCartTotal, notifyCartChanged } from '../../lib'
import type { CartItem, CartSnapshot } from '../../types'
import { CartLine } from '../CartLine/CartLine'
import styles from './CartView.module.css'

interface CheckoutRenderProps {
  readonly availableItems: CartItem[]
  readonly unavailableItems: CartItem[]
  readonly total: number
  readonly onOrderCreated: (cartCount: number) => void
}

interface CartViewProps {
  readonly cart: CartSnapshot
  readonly checkoutModalId: string
  readonly renderCheckout: (props: CheckoutRenderProps) => ReactNode
}

const CLEAR_CART_MODAL_ID = 'clear-cart-modal'
const REMOVE_CART_ITEM_MODAL_ID = 'remove-cart-item-modal'

const CartView = ({ cart, checkoutModalId, renderCheckout }: CartViewProps) => {
  const router = useRouter()
  const [items, setItems] = useState(cart.items)
  const [serverItems, setServerItems] = useState(cart.items)
  const [pendingId, setPendingId] = useState<number | 'clear' | null>(null)
  const [itemToRemove, setItemToRemove] = useState<CartSnapshot['items'][number] | null>(null)

  if (cart.items !== serverItems) {
    setServerItems(cart.items)
    setItems(cart.items)
  }

  const total = calculateCartTotal(items)
  const availableItems = items.filter((item) => item.isAvailable)
  const unavailableItems = items.filter((item) => !item.isAvailable)
  const busy = pendingId !== null
  const canCheckout = availableItems.length > 0 && !busy

  const runMutation = async (
    id: number | 'clear',
    action: () => Promise<boolean>,
  ): Promise<boolean> => {
    setPendingId(id)

    try {
      return await action()
    } catch (error) {
      console.error('Ошибка обновления корзины', error)
      toast.error('Не удалось обновить корзину')
      return false
    } finally {
      setPendingId(null)
    }
  }

  const handleQuantityChange = (productId: number, quantity: number) =>
    runMutation(productId, async () => {
      const result = await setCartQuantity(productId, quantity)

      if (!result.success) {
        toast.error(result.error)
        return false
      }

      setItems((current) =>
        current.map((item) =>
          item.productId === productId
            ? { ...item, quantity: result.quantity }
            : item,
        ),
      )
      notifyCartChanged(result.count)
      router.refresh()
      return true
    })

  const handleRemove = (productId: number) => {
    void runMutation(productId, async () => {
      const result = await removeFromCart(productId)

      if (!result.success) {
        toast.error(result.error)
        return false
      }

      setItems((current) =>
        current.filter((item) => item.productId !== productId),
      )
      setItemToRemove((current) =>
        current?.productId === productId ? null : current,
      )
      closeModal(REMOVE_CART_ITEM_MODAL_ID)
      notifyCartChanged(result.count)
      router.refresh()
      return true
    })
  }

  const handleClear = () => {
    void runMutation('clear', async () => {
      const result = await clearCart()

      if (!result.success) {
        toast.error(result.error)
        return false
      }

      setItems([])
      setItemToRemove(null)
      notifyCartChanged(0)
      router.refresh()
      return true
    })
  }

  const handleOrderCreated = (cartCount: number) => {
    setItems([])
    setItemToRemove(null)
    notifyCartChanged(cartCount)
  }

  if (items.length === 0) {
    return (
      <section className={styles.empty}>
        <p className={styles.emptyText}>В корзине пока пусто.</p>
        <Button href="/products">В каталог</Button>
      </section>
    )
  }

  return (
    <section className={styles.cart}>
      <div className={styles.topBar}>
        <p className={styles.count}>Позиций: {items.length}</p>
        <Button
          variant="transparent"
          commandfor={CLEAR_CART_MODAL_ID}
          command="show-modal"
          disabled={busy}
          onMouseDown={(event) => event.preventDefault()}
        >
          Очистить корзину
        </Button>
      </div>

      <ul className={styles.list}>
        {items.map((item) => (
          <CartLine
            key={item.productId}
            item={item}
            pending={busy}
            removeModalId={REMOVE_CART_ITEM_MODAL_ID}
            onQuantityChange={handleQuantityChange}
            onRemoveIntent={setItemToRemove}
          />
        ))}
      </ul>

      <aside className={styles.summary} aria-live="polite">
        <p className={styles.totalLabel}>Итого</p>
        <p className={styles.totalValue}>{formatPrice(total)}</p>
        <p className={styles.totalNote}>Недоступные товары не участвуют в сумме.</p>
        <Button
          className={styles.checkoutButton}
          commandfor={checkoutModalId}
          command="show-modal"
          disabled={!canCheckout}
        >
          Оформить заказ
        </Button>
      </aside>

      {renderCheckout({
        availableItems,
        unavailableItems,
        total: calculateCartTotal(availableItems),
        onOrderCreated: handleOrderCreated,
      })}

      <ConfirmModal
        id={CLEAR_CART_MODAL_ID}
        title="Очистить корзину?"
        message="Все товары будут удалены из корзины."
        confirmLabel="Очистить"
        pending={pendingId === 'clear'}
        onConfirm={handleClear}
      />

      <ConfirmModal
        id={REMOVE_CART_ITEM_MODAL_ID}
        title="Удалить товар?"
        message={
          itemToRemove
            ? `Удалить ${itemToRemove.name} из корзины?`
            : 'Удалить товар из корзины?'
        }
        confirmLabel="Удалить"
        pending={pendingId === itemToRemove?.productId}
        onConfirm={() => {
          if (itemToRemove) {
            handleRemove(itemToRemove.productId)
          }
        }}
      />
    </section>
  )
}

export { CartView }
