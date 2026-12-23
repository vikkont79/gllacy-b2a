import 'server-only'

import { headers } from 'next/headers'

import { auth } from '@/shared/lib/auth'

import { guestCartKey, userCartKey } from '../lib'
import { clearGuestId, ensureGuestId, readGuestId } from './guestId'
import { mergeGuestCart } from './mergeGuestCart'

export type CartOwner =
  | { type: 'user'; key: string; userId: string; guestId: string | null; mergedGuestId: string | null }
  | { type: 'guest'; key: string | null; guestId: string | null; mergedGuestId: null }

interface ResolveCartOwnerOptions {
  /** Создавать гостевую cookie, если её ещё нет (только для добавления). */
  createGuest?: boolean
  /** Стереть cookie гостя после мерджа (только из Server Action). */
  clearMergedCookie?: boolean
}

const getSession = async () => auth.api.getSession({ headers: await headers() })

/*
 * Владелец корзины. userId берётся только из сессии, guestId — только из cookie:
 * клиент ничего не подменяет, поэтому определение надёжное.
 *
 * Мердж гостевой корзины в аккаунтную делаем один раз, при первой обычной
 * загрузке корзины. Чтение идемпотентно, потому повторные вызовы безопасны.
 *
 * Ошибка чтения сессии игнорируется: риск отдать в гостя потенциально
 * чужую корзину меньше, чем уронить корзину на весь сайт.
 */
export const readCartOwner = async (): Promise<CartOwner> => {
  const session = await getSession()
  const guestId = await readGuestId()

  if (session) {
    return {
      type: 'user',
      key: userCartKey(session.user.id),
      userId: session.user.id,
      guestId,
      mergedGuestId: null,
    }
  }

  return {
    type: 'guest',
    key: guestId ? guestCartKey(guestId) : null,
    guestId,
    mergedGuestId: null,
  }
}

export const resolveCartOwner = async ({
  createGuest = false,
  clearMergedCookie = false,
}: ResolveCartOwnerOptions = {}): Promise<CartOwner> => {
  const owner = await readCartOwner()

  if (owner.type === 'user') {
    if (!owner.guestId) return owner

    await mergeGuestCart(owner.guestId, owner.userId)

    if (clearMergedCookie) await clearGuestId()

    return { ...owner, mergedGuestId: owner.guestId }
  }

  if (createGuest) {
    const guestId = owner.guestId ?? (await ensureGuestId())
    return { type: 'guest', key: guestCartKey(guestId), guestId, mergedGuestId: null }
  }

  return owner
}
