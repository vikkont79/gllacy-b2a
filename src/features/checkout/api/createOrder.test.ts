import { beforeEach, describe, expect, it, vi } from 'vitest'

import { orderItems, orders } from '@db/schema'

const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  insertOrdersValues: vi.fn(),
  insertOrderItemsValues: vi.fn(),
  transaction: vi.fn(),
  getCart: vi.fn(),
  resolveCartOwner: vi.fn(),
  hdel: vi.fn(),
  hlen: vi.fn(),
  del: vi.fn(),
  randomUUID: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock('@/features/cart/api/getCart', () => ({
  getCart: mocks.getCart,
}))

vi.mock('@/features/cart/api/cartOwner', () => ({
  resolveCartOwner: mocks.resolveCartOwner,
}))

vi.mock('@/shared/lib/redis', () => ({
  redis: {
    hdel: mocks.hdel,
    hlen: mocks.hlen,
    del: mocks.del,
  },
}))

vi.mock('@db/client', () => ({
  db: {
    query: {
      orders: {
        findFirst: mocks.findFirst,
      },
    },
    transaction: mocks.transaction,
  },
}))

vi.mock('node:crypto', () => ({
  randomUUID: mocks.randomUUID,
}))

vi.mock('next/cache', () => ({
  revalidatePath: mocks.revalidatePath,
}))

import { createOrder } from './createOrder'

const baseInput = {
  email: '  User@Example.com ',
  phone: '+7 (999) 123-45-67',
  address: '  Москва, ул. Тестовая, 1  ',
  idempotencyKey: '11111111-1111-4111-8111-111111111111',
}

const cartSnapshot = {
  success: true as const,
  cart: {
    items: [
      {
        productId: 10,
        slug: 'plombir',
        name: 'Пломбир',
        image: '/p.jpg',
        price: 10000,
        quantity: 2,
        isAvailable: true,
      },
      {
        productId: 11,
        slug: 'sorbet',
        name: 'Сорбет',
        image: '/s.jpg',
        price: 5000,
        quantity: 1,
        isAvailable: false,
      },
    ],
    total: 20000,
    count: 2,
  },
}

describe('createOrder', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mocks.resolveCartOwner.mockResolvedValue({
      type: 'guest',
      key: 'gllacy:cart:guest:g1',
      guestId: 'g1',
      mergedGuestId: null,
    })
    mocks.findFirst.mockResolvedValue(undefined)
    mocks.getCart.mockResolvedValue(cartSnapshot)
    mocks.randomUUID.mockReturnValue('order-1')
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<void>) =>
      callback({
        insert: (table: unknown) => {
          if (table === orders) return { values: mocks.insertOrdersValues }
          if (table === orderItems) return { values: mocks.insertOrderItemsValues }
          throw new Error('Unexpected insert table')
        },
      }),
    )
    mocks.hdel.mockResolvedValue(1)
    mocks.hlen.mockResolvedValue(1)
    mocks.del.mockResolvedValue(1)
  })

  it('returns VALIDATION and does not read cart before validation passes', async () => {
    const result = await createOrder({
      ...baseInput,
      email: 'bad',
      idempotencyKey: 'not-uuid',
    })

    expect(result).toEqual({
      success: false,
      code: 'VALIDATION',
      error: 'Проверьте данные формы',
      fieldErrors: {
        email: 'Неверный email',
        idempotencyKey: 'Некорректный ключ запроса',
      },
    })
    expect(mocks.resolveCartOwner).not.toHaveBeenCalled()
    expect(mocks.getCart).not.toHaveBeenCalled()
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it('returns existing order for same owner before reading cart', async () => {
    mocks.findFirst.mockResolvedValue({
      id: 'existing-order',
      userId: null,
      guestCartId: 'g1',
    })
    mocks.hlen.mockResolvedValue(3)

    const result = await createOrder(baseInput)

    expect(result).toEqual({
      success: true,
      orderId: 'existing-order',
      cartCount: 3,
    })
    expect(mocks.getCart).not.toHaveBeenCalled()
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it('returns existing order even when cart would be empty', async () => {
    mocks.findFirst.mockResolvedValue({
      id: 'existing-order',
      userId: null,
      guestCartId: 'g1',
    })
    mocks.getCart.mockResolvedValue({
      success: true,
      cart: { items: [], total: 0, count: 0 },
    })
    mocks.hlen.mockResolvedValue(0)

    const result = await createOrder(baseInput)

    expect(result).toEqual({
      success: true,
      orderId: 'existing-order',
      cartCount: 0,
    })
    expect(mocks.getCart).not.toHaveBeenCalled()
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it('returns IDEMPOTENCY_CONFLICT for owner mismatch', async () => {
    mocks.findFirst.mockResolvedValue({
      id: 'existing-order',
      userId: 'user-2',
      guestCartId: null,
    })

    const result = await createOrder(baseInput)

    expect(result).toEqual({
      success: false,
      code: 'IDEMPOTENCY_CONFLICT',
      error: 'Не удалось оформить заказ. Попробуйте ещё раз.',
    })
    expect(mocks.getCart).not.toHaveBeenCalled()
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it('returns CART_UNAVAILABLE when cart read fails', async () => {
    mocks.getCart.mockResolvedValue({ success: false, error: 'Redis down' })

    const result = await createOrder(baseInput)

    expect(result).toEqual({
      success: false,
      code: 'CART_UNAVAILABLE',
      error: 'Redis down',
    })
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it('returns NO_AVAILABLE_ITEMS when only unavailable items remain', async () => {
    mocks.getCart.mockResolvedValue({
      success: true,
      cart: {
        items: [{ ...cartSnapshot.cart.items[0], isAvailable: false }],
        total: 0,
        count: 1,
      },
    })

    const result = await createOrder(baseInput)

    expect(result).toEqual({
      success: false,
      code: 'NO_AVAILABLE_ITEMS',
      error: 'Нет доступных товаров для оформления',
    })
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it('creates order snapshot, uses normalized contacts and cleans transferred items only', async () => {
    const result = await createOrder(baseInput)

    expect(mocks.getCart).toHaveBeenCalledWith({
      type: 'guest',
      key: 'gllacy:cart:guest:g1',
      guestId: 'g1',
      mergedGuestId: null,
    })
    expect(mocks.insertOrdersValues).toHaveBeenCalledWith({
      id: 'order-1',
      status: 'pending',
      userId: null,
      guestCartId: 'g1',
      idempotencyKey: '11111111-1111-4111-8111-111111111111',
      email: 'user@example.com',
      phone: '+79991234567',
      address: 'Москва, ул. Тестовая, 1',
      totalAmount: 20000,
      currency: 'RUB',
    })
    expect(mocks.insertOrderItemsValues).toHaveBeenCalledWith([
      {
        orderId: 'order-1',
        productId: 10,
        slug: 'plombir',
        name: 'Пломбир',
        price: 10000,
        quantity: 2,
        lineTotal: 20000,
      },
    ])
    expect(mocks.hdel).toHaveBeenCalledWith('gllacy:cart:guest:g1', '10')
    expect(mocks.hlen).toHaveBeenCalledWith('gllacy:cart:guest:g1')
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/cart')
    expect(result).toEqual({ success: true, orderId: 'order-1', cartCount: 1 })
  })

  it('returns existing order when unique violation happens after race', async () => {
    mocks.findFirst
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({
        id: 'winner-order',
        userId: null,
        guestCartId: 'g1',
      })
    mocks.transaction.mockRejectedValueOnce(new Error('UNIQUE constraint failed'))
    mocks.hlen.mockResolvedValue(2)

    const result = await createOrder(baseInput)

    expect(result).toEqual({
      success: true,
      orderId: 'winner-order',
      cartCount: 2,
    })
    expect(mocks.hdel).not.toHaveBeenCalled()
  })

  it('returns IDEMPOTENCY_CONFLICT when unique violation belongs to another owner', async () => {
    mocks.findFirst
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({
        id: 'winner-order',
        userId: 'other-user',
        guestCartId: null,
      })
    mocks.transaction.mockRejectedValueOnce(new Error('UNIQUE constraint failed'))

    const result = await createOrder(baseInput)

    expect(result).toEqual({
      success: false,
      code: 'IDEMPOTENCY_CONFLICT',
      error: 'Не удалось оформить заказ. Попробуйте ещё раз.',
    })
    expect(mocks.hdel).not.toHaveBeenCalled()
  })


  it('returns existing guest order for logged-in owner when guest cart was merged', async () => {
    mocks.resolveCartOwner.mockResolvedValue({
      type: 'user',
      key: 'gllacy:cart:user:u1',
      userId: 'u1',
      guestId: 'g1',
      mergedGuestId: 'g1',
    })
    mocks.findFirst.mockResolvedValue({
      id: 'guest-order',
      userId: null,
      guestCartId: 'g1',
    })
    mocks.hlen.mockResolvedValue(0)

    const result = await createOrder(baseInput)

    expect(result).toEqual({ success: true, orderId: 'guest-order', cartCount: 0 })
    expect(mocks.getCart).not.toHaveBeenCalled()
  })

  it('returns INTERNAL on non-unique transaction error without idempotency reread', async () => {
    mocks.transaction.mockRejectedValueOnce(new Error('disk I/O error'))

    const result = await createOrder(baseInput)

    expect(result).toEqual({
      success: false,
      code: 'INTERNAL',
      error: 'Не удалось создать заказ',
    })
    expect(mocks.findFirst).toHaveBeenCalledTimes(1)
    expect(mocks.hdel).not.toHaveBeenCalled()
  })
  it('keeps order successful when redis cleanup fails and returns actual count', async () => {
    mocks.hdel.mockRejectedValueOnce(new Error('redis unavailable'))
    mocks.hlen.mockResolvedValueOnce(2)

    const result = await createOrder(baseInput)

    expect(result).toEqual({ success: true, orderId: 'order-1', cartCount: 2 })
  })
})
