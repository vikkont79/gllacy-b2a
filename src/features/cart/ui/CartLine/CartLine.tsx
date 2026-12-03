'use client'

import Image from 'next/image'
import { useId, useRef, useState } from 'react'
import { toast } from 'sonner'

import { formatPrice } from '@/shared/lib/formatPrice'
import { IconButton, Link } from '@/shared/ui'

import {
  CART_MAX_KG,
  CART_MIN_KG,
  calculateLineTotal,
  parseQuantityInput,
} from '../../lib'
import type { CartItem } from '../../types'
import styles from './CartLine.module.css'

interface CartLineProps {
  readonly item: CartItem
  readonly pending: boolean
  readonly removeModalId: string
  readonly onQuantityChange: (productId: number, quantity: number) => Promise<boolean>
  readonly onRemoveIntent: (item: CartItem) => void
}

const CartLine = ({
  item,
  pending,
  removeModalId,
  onQuantityChange,
  onRemoveIntent,
}: CartLineProps) => {
  const inputId = useId()
  const isCommittingRef = useRef(false)
  const lastInvalidToastDraftRef = useRef<string | null>(null)

  const [draft, setDraft] = useState(String(item.quantity))
  const [prevQuantity, setPrevQuantity] = useState(item.quantity)
  const [isInvalid, setIsInvalid] = useState(false)

  if (item.quantity !== prevQuantity) {
    setPrevQuantity(item.quantity)
    setDraft(String(item.quantity))
    setIsInvalid(false)
  }

  const isDisabled = pending || !item.isAvailable
  const trimmedDraft = draft.trim()
  const parsedDraft = parseQuantityInput(draft)
  const hasValidDraft = parsedDraft !== null
  const stepBase = hasValidDraft ? parsedDraft : item.quantity
  const lineTotal = calculateLineTotal(item)

  const resetDraft = () => {
    setDraft(String(item.quantity))
    setIsInvalid(false)
    lastInvalidToastDraftRef.current = null
  }

  const showInvalidInput = (rawDraft: string) => {
    setIsInvalid(true)

    if (lastInvalidToastDraftRef.current === rawDraft) return

    lastInvalidToastDraftRef.current = rawDraft
    toast.error(
      `Введите количество от ${CART_MIN_KG} до ${CART_MAX_KG} кг`,
    )
  }

  const commit = async (next: number) => {
    const quantity = Math.min(CART_MAX_KG, Math.max(CART_MIN_KG, next))

    if (!item.isAvailable) {
      resetDraft()
      return
    }

    if (isCommittingRef.current || pending) return

    if (quantity === item.quantity) {
      resetDraft()
      return
    }

    setDraft(String(quantity))
    setIsInvalid(false)
    lastInvalidToastDraftRef.current = null
    isCommittingRef.current = true

    let accepted = false

    try {
      accepted = await onQuantityChange(item.productId, quantity)
    } catch {
      accepted = false
    } finally {
      isCommittingRef.current = false
    }

    if (!accepted) {
      resetDraft()
    }
  }

  const commitDraft = async () => {
    if (!item.isAvailable) {
      resetDraft()
      return
    }

    if (isCommittingRef.current || pending) return

    const parsed = parseQuantityInput(draft)

    if (parsed === null) {
      showInvalidInput(trimmedDraft)
      return
    }

    await commit(parsed)
  }

  return (
    <li className={styles.line}>
      <Link href={`/products/${item.slug}`} className={styles.product}>
        <Image
          className={styles.image}
          src={`/${item.image}`}
          width={96}
          height={96}
          alt={item.name}
        />
        <span className={styles.name}>{item.name}</span>
      </Link>

      <div className={styles.meta}>
        {!item.isAvailable && <span className={styles.badge}>Нет в продаже</span>}
        <p className={styles.unitPrice}>{formatPrice(item.price)} / кг</p>
      </div>

      <div className={styles.controls}>
        <div className={styles.counter}>
          <label htmlFor={inputId} className="visually-hidden">
            Килограммы: {item.name}
          </label>

          <IconButton
            icon="minus"
            variant="transparent"
            size="small"
            iconSize={16}
            iconLabel={`Уменьшить: ${item.name}`}
            disabled={isDisabled || stepBase <= CART_MIN_KG}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setIsInvalid(false)
              lastInvalidToastDraftRef.current = null
              void commit(stepBase - 1)
            }}
          />

          <input
            id={inputId}
            className={`${styles.input} ${isInvalid ? styles.inputError : ''}`.trim()}
            inputMode="numeric"
            aria-invalid={isInvalid}
            value={draft}
            disabled={isDisabled}
            onChange={(event) => {
              setDraft(event.target.value)
              setIsInvalid(false)
              lastInvalidToastDraftRef.current = null
            }}
            onBlur={() => {
              void commitDraft()
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void commitDraft()
              }

              if (event.key === 'Escape') {
                event.preventDefault()
                resetDraft()
              }
            }}
          />

          <IconButton
            icon="plus"
            variant="transparent"
            size="small"
            iconSize={16}
            iconLabel={`Увеличить: ${item.name}`}
            disabled={isDisabled || stepBase >= CART_MAX_KG}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setIsInvalid(false)
              lastInvalidToastDraftRef.current = null
              void commit(stepBase + 1)
            }}
          />
        </div>

        <p className={styles.lineTotal}>{formatPrice(lineTotal)}</p>

        <IconButton
          icon="cross"
          variant="transparent"
          iconSize={16}
          iconLabel={`Удалить ${item.name} из корзины`}
          disabled={pending}
          onMouseDown={(event) => event.preventDefault()}
          commandfor={removeModalId}
          command="show-modal"
          onClick={() => onRemoveIntent(item)}
        />
      </div>
    </li>
  )
}

export { CartLine }
