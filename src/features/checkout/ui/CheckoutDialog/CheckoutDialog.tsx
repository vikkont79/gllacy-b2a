'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { formatPrice } from '@/shared/lib/formatPrice'
import { closeModal } from '@/shared/lib/modal'
import { Button, Input, Modal, Textarea } from '@/shared/ui'
import type { CartItem } from '@/features/cart/types'

import { createOrder } from '../../api/createOrder'
import { createIdempotencyKey, type CheckoutDraft } from '../../lib'
import { createOrderSchema } from '../../types'
import styles from './CheckoutDialog.module.css'

const checkoutFormSchema = createOrderSchema.pick({
  email: true,
  phone: true,
  address: true,
})

type CheckoutFormValues = {
  email: string
  phone: string
  address: string
}

interface CheckoutDialogProps {
  readonly id: string
  readonly draft: CheckoutDraft
  readonly availableItems: readonly CartItem[]
  readonly unavailableItems: readonly CartItem[]
  readonly total: number
  readonly onDraftChange: (draft: CheckoutDraft) => void
  readonly onClose: () => void
  readonly onSuccess: (cartCount: number) => void
}

const CheckoutDialog = ({
  id,
  draft,
  availableItems,
  unavailableItems,
  total,
  onDraftChange,
  onClose,
  onSuccess,
}: CheckoutDialogProps) => {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutFormSchema),
    defaultValues: {
      email: draft.email,
      phone: draft.phone,
      address: draft.address,
    },
  })

  const updateDraft = (field: keyof CheckoutFormValues, value: string) => {
    onDraftChange({
      ...draft,
      ...getValues(),
      [field]: value,
    })
  }

  const submit = async (idempotencyKey: string, retry: boolean): Promise<void> => {
    const values = getValues()
    const result = await createOrder({
      ...values,
      idempotencyKey,
    })

    if (!result.success) {
      if (result.code === 'IDEMPOTENCY_CONFLICT' && retry) {
        const nextKey = createIdempotencyKey()
        onDraftChange({ ...draft, ...values, idempotencyKey: nextKey })
        await submit(nextKey, false)
        return
      }

      if (result.code === 'VALIDATION' && result.fieldErrors) {
        for (const field of ['email', 'phone', 'address'] as const) {
          const message = result.fieldErrors[field]
          if (message) {
            setError(field, { type: 'server', message })
          }
        }
      }

      toast.error(result.error)
      return
    }

    closeModal(id)
    onSuccess(result.cartCount)
    toast.success('Заказ оформлен')
    router.push(`/order/${result.orderId}/pay`)
  }

  const onSubmit = async () => {
    setPending(true)

    try {
      await submit(draft.idempotencyKey || createIdempotencyKey(), true)
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal id={id} labelledBy={`${id}-title`} onClose={onClose} className={styles.dialog}>
      <h2 id={`${id}-title`} className={styles.title}>
        Оформление заказа
      </h2>

      {unavailableItems.length > 0 && (
        <p className={styles.warning} role="status">
          Недоступные товары не войдут в заказ: {unavailableItems.map((item) => item.name).join(', ')}.
        </p>
      )}

      <div className={styles.snapshot}>
        <p className={styles.snapshotTitle}>Состав заказа</p>
        <ul className={styles.items}>
          {availableItems.map((item) => (
            <li key={item.productId} className={styles.item}>
              <span className={styles.itemName}>{item.name}</span>
              <span className={styles.itemMeta}>
                {item.quantity} кг · {formatPrice(item.price * item.quantity)}
              </span>
            </li>
          ))}
        </ul>
        <p className={styles.total}>
          <span>Итого</span>
          <span>{formatPrice(total)}</span>
        </p>
      </div>

      <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          disabled={pending}
          error={errors.email?.message}
          {...register('email', {
            onChange: (event) => updateDraft('email', event.target.value),
          })}
        />
        <Input
          label="Телефон"
          type="tel"
          autoComplete="tel"
          placeholder="+7 999 000-00-00"
          disabled={pending}
          error={errors.phone?.message}
          {...register('phone', {
            onChange: (event) => updateDraft('phone', event.target.value),
          })}
        />
        <Textarea
          label="Адрес доставки"
          placeholder="Город, улица, дом, квартира"
          rows={3}
          disabled={pending}
          error={errors.address?.message}
          {...register('address', {
            onChange: (event) => updateDraft('address', event.target.value),
          })}
        />

        <div className={styles.actions}>
          <Button
            variant="transparent"
            commandfor={id}
            command="close"
            type="button"
            disabled={pending}
          >
            Отмена
          </Button>
          <Button type="submit" disabled={pending || availableItems.length === 0}>
            {pending ? 'Оформляем...' : 'Оформить'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export { CheckoutDialog }
