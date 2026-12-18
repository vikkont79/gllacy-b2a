'use server'

import { randomUUID } from 'node:crypto'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'

import { db } from '@db/client'
import { orderItems, orders } from '@db/schema'
import { getCart } from '@/features/cart/api/getCart'
import { resolveCartOwner } from '@/features/cart/api/cartOwner'
import type { CartOwner } from '@/features/cart/api/cartOwner'
import { redis } from '@/shared/lib/redis'

import { createOrderSchema } from '../types'
import type {
  CreateOrderField,
  CreateOrderInput,
  CreateOrderResult,
} from '../types'

type OrderOwner = {
  userId: string | null
  guestCartId: string | null
  mergedGuestId: string | null
}

type ExistingOrder = {
  id: string
  userId: string | null
  guestCartId: string | null
}

const toFieldErrors = (
  issues: Array<{ path: PropertyKey[]; message: string }>,
): Partial<Record<CreateOrderField, string>> => {
  const fieldErrors: Partial<Record<CreateOrderField, string>> = {}

  for (const issue of issues) {
    const field = issue.path[0]

    if (
      field === 'email' ||
      field === 'phone' ||
      field === 'address' ||
      field === 'idempotencyKey'
    ) {
      fieldErrors[field] ??= issue.message
    }
  }

  return fieldErrors
}

const getOrderOwner = (owner: CartOwner): OrderOwner => {
  if (owner.type === 'user') {
    return {
      userId: owner.userId,
      guestCartId: null,
      mergedGuestId: owner.mergedGuestId,
    }
  }

  return { userId: null, guestCartId: owner.guestId, mergedGuestId: null }
}

const ownerMatches = (order: ExistingOrder, owner: OrderOwner): boolean => {
  if (owner.userId) {
    return (
      order.userId === owner.userId ||
      (owner.mergedGuestId !== null && order.guestCartId === owner.mergedGuestId)
    )
  }

  return owner.guestCartId !== null && order.guestCartId === owner.guestCartId
}

const isUniqueConstraintError = (error: unknown): boolean => {
  const code = (error as { code?: unknown } | null)?.code

  if (typeof code === 'string' && code.toUpperCase().includes('UNIQUE')) {
    return true
  }

  const message = error instanceof Error ? error.message : String(error)
  return message.toLowerCase().includes('unique constraint')
}

const safeCartCount = async (
  key: string | null,
  fallback = 0,
): Promise<number> => {
  if (!key) return fallback

  try {
    const count = await redis.hlen(key)
    return typeof count === 'number' ? count : fallback
  } catch (error) {
    console.error('Ошибка чтения количества корзины после checkout', error)
    return fallback
  }
}

const cleanupTransferredItems = async (
  key: string | null,
  productIds: number[],
  fallbackCount: number,
): Promise<number> => {
  if (!key || productIds.length === 0) return fallbackCount

  try {
    await redis.hdel(key, ...productIds.map(String))
    const remaining = await redis.hlen(key)

    if (remaining === 0) {
      await redis.del(key)
    }

    return typeof remaining === 'number' ? remaining : fallbackCount
  } catch (error) {
    console.error('Ошибка очистки корзины после создания заказа', error)
    return safeCartCount(key, fallbackCount)
  }
}

const findOrderByIdempotencyKey = async (
  idempotencyKey: string,
): Promise<ExistingOrder | undefined> =>
  db.query.orders.findFirst({
    where: eq(orders.idempotencyKey, idempotencyKey),
    columns: {
      id: true,
      userId: true,
      guestCartId: true,
    },
  })

export const createOrder = async (
  input: CreateOrderInput,
): Promise<CreateOrderResult> => {
  // 1. Валидация и нормализация входа до любых side effects.
  const parsed = createOrderSchema.safeParse(input)

  if (!parsed.success) {
    return {
      success: false,
      code: 'VALIDATION',
      error: 'Проверьте данные формы',
      fieldErrors: toFieldErrors(parsed.error.issues),
    }
  }

  const data = parsed.data

  try {
    // 2. Владелец заказа: сессия или guest cookie; здесь же происходит merge guest->user.
    const owner = await resolveCartOwner({ clearMergedCookie: true })
    const orderOwner = getOrderOwner(owner)

    // 3. Idempotency pre-check до чтения корзины: повторный запрос не зависит от текущего cart.
    const existingOrder = await findOrderByIdempotencyKey(data.idempotencyKey)

    if (existingOrder) {
      if (ownerMatches(existingOrder, orderOwner)) {
        return {
          success: true,
          orderId: existingOrder.id,
          cartCount: await safeCartCount(owner.key),
        }
      }

      return {
        success: false,
        code: 'IDEMPOTENCY_CONFLICT',
        error: 'Не удалось оформить заказ. Попробуйте ещё раз.',
      }
    }

    // 4. Снимок корзины по уже resolved owner; в заказ попадут только доступные позиции.
    const cartResult = await getCart(owner)

    if (!cartResult.success) {
      return {
        success: false,
        code: 'CART_UNAVAILABLE',
        error: cartResult.error,
      }
    }

    // Заказываем только доступные позиции, total считаем по snapshot.
    const availableItems = cartResult.cart.items.filter((item) => item.isAvailable)

    if (availableItems.length === 0) {
      return {
        success: false,
        code: 'NO_AVAILABLE_ITEMS',
        error: 'Нет доступных товаров для оформления',
      }
    }

    const orderId = randomUUID()
    const totalAmount = availableItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    )

    try {
      // 5. Атомарно создаём заказ и snapshot позиций.
      await db.transaction(async (tx) => {
        await tx.insert(orders).values({
          id: orderId,
          status: 'pending',
          userId: orderOwner.userId,
          guestCartId: orderOwner.guestCartId,
          idempotencyKey: data.idempotencyKey,
          email: data.email,
          phone: data.phone,
          address: data.address,
          totalAmount,
          currency: 'RUB',
        })

        await tx.insert(orderItems).values(
          availableItems.map((item) => ({
            orderId,
            productId: item.productId,
            slug: item.slug,
            name: item.name,
            price: item.price,
            quantity: item.quantity,
            lineTotal: item.price * item.quantity,
          })),
        )
      })
    } catch (error) {
      // 6. Unique race: reread по ключу; свой owner => идемпотентный success, чужой => conflict.
      if (!isUniqueConstraintError(error)) {
        console.error('Ошибка создания заказа', {
          error,
          code: (error as { code?: unknown } | null)?.code ?? null,
        })
        return {
          success: false,
          code: 'INTERNAL',
          error: 'Не удалось создать заказ',
        }
      }

      const conflictedOrder = await findOrderByIdempotencyKey(data.idempotencyKey)

      if (conflictedOrder) {
        if (ownerMatches(conflictedOrder, orderOwner)) {
          return {
            success: true,
            orderId: conflictedOrder.id,
            cartCount: await safeCartCount(owner.key),
          }
        }

        return {
          success: false,
          code: 'IDEMPOTENCY_CONFLICT',
          error: 'Не удалось оформить заказ. Попробуйте ещё раз.',
        }
      }

      console.error('Ошибка создания заказа после unique-конфликта', {
        error,
        code: (error as { code?: unknown } | null)?.code ?? null,
      })
      return {
        success: false,
        code: 'INTERNAL',
        error: 'Не удалось создать заказ',
      }
    }

    // 7. После commit чистим только перенесённые позиции в Redis; сбой cleanup не отменяет заказ.
    const cartCount = await cleanupTransferredItems(
      owner.key,
      availableItems.map((item) => item.productId),
      cartResult.cart.count,
    )

    revalidatePath('/cart')

    return {
      success: true,
      orderId,
      cartCount,
    }
  } catch (error) {
    console.error('Ошибка оформления заказа', {
      error,
      code: (error as { code?: unknown } | null)?.code ?? null,
    })
    return {
      success: false,
      code: 'INTERNAL',
      error: 'Не удалось создать заказ',
    }
  }
}
