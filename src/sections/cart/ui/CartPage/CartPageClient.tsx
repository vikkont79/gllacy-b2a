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

interface CartPageClientProps {
  readonly cart: CartSnapshot
  readonly initialEmail: string
}

const CHECKOUT_MODAL_ID = 'checkout-modal'

const CartPageClient = ({ cart, initialEmail }: CartPageClientProps) => {
  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutDraft>(() => ({
    email: initialEmail,
    phone: '',
    address: '',
    idempotencyKey: '',
  }))
  const checkoutDraftRef = useRef(checkoutDraft)
  const checkoutStorageRef = useRef(createCheckoutDraftStorage())

  useEffect(() => {
    const draft = ensureCheckoutDraft()
    const next = { ...draft, email: draft.email || initialEmail }
    checkoutDraftRef.current = next
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate checkout draft from localStorage after mount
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
      email: initialEmail,
      phone: '',
      address: '',
      idempotencyKey: createIdempotencyKey(),
    }

    checkoutDraftRef.current = nextDraft
    setCheckoutDraft(nextDraft)
  }

  return (
    <CartView
      cart={cart}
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
  )
}

export { CartPageClient }
