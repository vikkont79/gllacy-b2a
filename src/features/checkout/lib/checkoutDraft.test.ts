import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createCheckoutDraftStorage } from './checkoutDraft'

const draft = {
  email: 'user@example.com',
  phone: '+79991234567',
  address: 'Москва, ул. Тестовая, 1',
  idempotencyKey: '11111111-1111-4111-8111-111111111111',
}

describe('createCheckoutDraftStorage', () => {
  const store = new Map<string, string>()
  const localStorageMock = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
  }

  beforeEach(() => {
    vi.useFakeTimers()
    store.clear()
    vi.stubGlobal('window', { localStorage: localStorageMock })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('schedules write with debounce', () => {
    const storage = createCheckoutDraftStorage(400)

    storage.schedule(draft)
    expect(store.size).toBe(0)

    vi.advanceTimersByTime(400)

    expect(store.get('gllacy:checkout:v1')).toBe(JSON.stringify(draft))
  })

  it('cancels pending write and removes draft on clear', () => {
    const storage = createCheckoutDraftStorage(400)
    store.set('gllacy:checkout:v1', JSON.stringify(draft))

    storage.schedule({ ...draft, email: 'new@example.com' })
    storage.clear()
    vi.advanceTimersByTime(400)

    expect(store.has('gllacy:checkout:v1')).toBe(false)
  })

  it('flush writes immediately and cancels previous timer', () => {
    const storage = createCheckoutDraftStorage(400)

    storage.schedule({ ...draft, email: 'old@example.com' })
    storage.flush(draft)
    vi.advanceTimersByTime(400)

    expect(store.get('gllacy:checkout:v1')).toBe(JSON.stringify(draft))
  })
})
