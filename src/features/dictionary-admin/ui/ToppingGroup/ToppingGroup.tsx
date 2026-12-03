'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

import type { ProductTopping } from '@/entities/product/types'
import { closeModal } from '@/shared/lib/modal'
import { Button, ConfirmModal, IconButton, InlineInput } from '@/shared/ui'

import { createTopping } from '../../api/createTopping'
import { deleteTopping } from '../../api/deleteTopping'
import { formatProductCount, type ToppingGroupData } from '../../lib'
import { toppingNameSchema } from '../../types'
import styles from './ToppingGroup.module.css'

interface ToppingGroupProps {
  readonly group: ToppingGroupData
  readonly usage: Record<number, number>
}

const ToppingGroup = ({ group, usage }: ToppingGroupProps) => {
  const router = useRouter()
  const [isCreating, setIsCreating] = useState(false)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string>()
  const [isPending, startTransition] = useTransition()
  const [toppingToDelete, setToppingToDelete] = useState<ProductTopping | null>(
    null,
  )

  const deleteModalId = `delete-topping-${group.kind}`
  const deleteCount = toppingToDelete ? (usage[toppingToDelete.id] ?? 0) : 0
  const deleteMessage = toppingToDelete
    ? deleteCount > 0
      ? `Наполнитель используется в ${formatProductCount(deleteCount)}. Если он последний наполнитель типа «${group.label}» в товаре, товар потеряет тип в фильтре «${group.label}». Операцию нельзя будет отменить.`
      : 'Наполнитель не используется ни в одном товаре.'
    : 'Выберите наполнитель для удаления.'

  const handleStart = () => {
    setValue('')
    setError(undefined)
    setIsCreating(true)
  }

  const handleCancel = () => {
    if (isPending) {
      return
    }

    setIsCreating(false)
    setError(undefined)
  }

  const handleSave = () => {
    if (isPending) {
      return
    }

    const parsed = toppingNameSchema.safeParse(value)

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Некорректное название')
      return
    }

    startTransition(async () => {
      const result = await createTopping(group.kind, parsed.data)

      if (!result.success) {
        setError(result.error)
        toast.error(result.error)
        return
      }

      toast.success('Наполнитель добавлен')
      setIsCreating(false)
      setValue('')
      setError(undefined)
      router.refresh()
    })
  }

  const handleDelete = () => {
    if (!toppingToDelete) return

    startTransition(async () => {
      const result = await deleteTopping(toppingToDelete.id)

      if (!result.success) {
        toast.error(result.error)
        return
      }

      toast.success('Наполнитель удалён')
      closeModal(deleteModalId)
      setToppingToDelete(null)
      router.refresh()
    })
  }

  return (
    <section className={styles.group} aria-labelledby={`group-${group.kind}`}>
      <h2 id={`group-${group.kind}`} className={styles.title}>
        {group.label}
      </h2>

      <ul className={styles.list}>
        {group.items.map((topping) => (
          <li key={topping.id} className={styles.chip}>
            <span className={styles.name}>{topping.name}</span>
            <IconButton
              className={styles.remove}
              icon="cross"
              variant="transparent"
              size="small"
              iconSize={12}
              iconLabel={`Удалить ${topping.name} для типа «${group.label}»`}
              commandfor={deleteModalId}
              command="show-modal"
              disabled={isPending}
              onClick={() => setToppingToDelete(topping)}
            />
          </li>
        ))}

        <li className={styles.chip}>
          {isCreating ? (
            <InlineInput
              className={styles.createField}
              label={`Новый наполнитель: ${group.label}`}
              value={value}
              error={error}
              pending={isPending}
              onChange={(nextValue) => {
                setValue(nextValue)
                setError(undefined)
              }}
              onSave={handleSave}
              onCancel={handleCancel}
            />
          ) : (
            <Button variant="transparent" size="small" onClick={handleStart}>
              Добавить
            </Button>
          )}
        </li>
      </ul>

      <ConfirmModal
        id={deleteModalId}
        title={toppingToDelete ? `Удалить «${toppingToDelete.name}» для типа «${group.label}»?` : 'Удалить наполнитель?'}
        message={deleteMessage}
        confirmLabel="Удалить"
        pending={isPending}
        onConfirm={handleDelete}
      />
    </section>
  )
}

export { ToppingGroup }
