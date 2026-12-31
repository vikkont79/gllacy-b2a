'use client'

import { useEffect, useRef, useState } from 'react'

import {
  CheckoutDialog,
  createCheckoutDraftStorage,
  createIdempotencyKey,
  ensureCheckoutDraft,
  type CheckoutDraft,
} from '@/features/checkout'
import { CartView } from '@/features/cart'
import type { CartSnapshot } from '@/features/cart/types'
import { loadCartPageData } from '@/sections/cart/api/loadCartPageData'
import { ErrorState } from '@/shared/ui'

import styles from './CartPage.module.css'

const CHECKOUT_MODAL_ID = 'checkout-modal'

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; cart: CartSnapshot; initialEmail: string }

const CartPage = () => {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutDraft>(() => ({
    email: '',
    phone: '',
    address: '',
    idempotencyKey: '',
  }))
  const checkoutDraftRef = useRef(checkoutDraft)
  const checkoutStorageRef = useRef(createCheckoutDraftStorage())

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const result = await loadCartPageData()

        if (cancelled) return

        setState(
          result.success
            ? { status: 'ready', cart: result.cart, initialEmail: result.initialEmail }
            : { status: 'error', message: result.error },
        )
      } catch (error) {
        console.error('Ошибка загрузки корзины', error)

        if (!cancelled) {
          setState({ status: 'error', message: 'Не удалось загрузить корзину' })
        }
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [])

  const initialEmail = state.status === 'ready' ? state.initialEmail : null

  useEffect(() => {
    if (initialEmail === null) return

    const draft = ensureCheckoutDraft()
    const next = { ...draft, email: draft.email || initialEmail }
    checkoutDraftRef.current = next
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate checkout draft from localStorage after load
    setCheckoutDraft(next)
  }, [initialEmail])

  useEffect(() => {
    const storage = checkoutStorageRef.current

    return () => {
      storage.flush(checkoutDraftRef.current)
    }
  }, [])

  const handleCheckoutDraftChange = (next: CheckoutDraft) => {
    checkoutDraftRef.current = next
    setCheckoutDraft(next)
    checkoutStorageRef.current.schedule(next)
  }

  const handleCheckoutClose = () => {
    checkoutStorageRef.current.flush(checkoutDraftRef.current)
  }

  const handleCheckoutSuccess = () => {
    checkoutStorageRef.current.clear()
    const nextDraft = {
      email: initialEmail ?? '',
      phone: '',
      address: '',
      idempotencyKey: createIdempotencyKey(),
    }

    checkoutDraftRef.current = nextDraft
    setCheckoutDraft(nextDraft)
  }

  return (
    <main id="content" tabIndex={-1} className="wrapper">
      <h1 className={`title ${styles.title}`}>Корзина</h1>
      {state.status === 'loading' && <p role="status">Загрузка корзины…</p>}
      {state.status === 'error' && <ErrorState message={state.message} />}
      {state.status === 'ready' && (
        <CartView
          cart={state.cart}
          checkoutModalId={CHECKOUT_MODAL_ID}
          renderCheckout={({ availableItems, unavailableItems, total, onOrderCreated }) => (
            <CheckoutDialog
              key={checkoutDraft.idempotencyKey || 'checkout-init'}
              id={CHECKOUT_MODAL_ID}
              draft={checkoutDraft}
              availableItems={availableItems}
              unavailableItems={unavailableItems}
              total={total}
              onDraftChange={handleCheckoutDraftChange}
              onClose={handleCheckoutClose}
              onSuccess={(cartCount) => {
                handleCheckoutSuccess()
                onOrderCreated(cartCount)
              }}
            />
          )}
        />
      )}
    </main>
  )
}

export { CartPage }
