'use server'

import { headers } from 'next/headers'

import { getCart } from '@/features/cart/api/getCart'
import type { CartSnapshot } from '@/features/cart/types'
import { auth } from '@/shared/lib/auth'

export type CartPageData =
  | { success: true; cart: CartSnapshot; initialEmail: string }
  | { success: false; error: string }

export const loadCartPageData = async (): Promise<CartPageData> => {
  const [result, session] = await Promise.all([
    getCart(),
    auth.api.getSession({ headers: await headers() }),
  ])

  if (!result.success) {
    return { success: false, error: result.error }
  }

  return {
    success: true,
    cart: result.cart,
    initialEmail: session?.user.email ?? '',
  }
}
