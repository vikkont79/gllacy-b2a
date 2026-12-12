import type { CartOwner } from '@/features/cart/api/cartOwner'

type OrderAccessRow = {
  userId: string | null
  guestCartId: string | null
}

export const canAccessOrder = (order: OrderAccessRow, owner: CartOwner): boolean => {
  if (order.userId) {
    return owner.type === 'user' && owner.userId === order.userId
  }

  if (order.guestCartId) {
    return owner.guestId !== null && owner.guestId === order.guestCartId
  }

  return false
}
