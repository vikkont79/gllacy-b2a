import { relations, sql } from 'drizzle-orm'
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

import { user } from './auth'

export const ORDER_STATUS_VALUES = ['pending', 'paid', 'canceled'] as const
export type OrderStatus = (typeof ORDER_STATUS_VALUES)[number]

export const PAYMENT_PROVIDER_VALUES = ['yookassa'] as const
export type PaymentProvider = (typeof PAYMENT_PROVIDER_VALUES)[number]

export const PAYMENT_STATUS_VALUES = [
  'pending',
  'waiting_for_capture',
  'succeeded',
  'canceled',
] as const
export type PaymentStatus = (typeof PAYMENT_STATUS_VALUES)[number]

export const orders = sqliteTable(
  'orders',
  {
    id: text('id').primaryKey(),
    status: text('status').$type<OrderStatus>().notNull().default('pending'),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    guestCartId: text('guest_cart_id'),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    address: text('address').notNull(),
    totalAmount: integer('total_amount').notNull(),
    currency: text('currency').notNull().default('RUB'),
    paymentId: text('payment_id'),
    paymentProvider: text('payment_provider').$type<PaymentProvider>(),
    paymentStatus: text('payment_status').$type<PaymentStatus>(),
    paidAt: integer('paid_at', { mode: 'timestamp' }),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`)
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check(
      'orders_status_check',
      sql`${table.status} in ('pending', 'paid', 'canceled')`,
    ),
    check(
      'orders_payment_provider_check',
      sql`${table.paymentProvider} is null or ${table.paymentProvider} in ('yookassa')`,
    ),
    check(
      'orders_payment_status_check',
      sql`${table.paymentStatus} is null or ${table.paymentStatus} in ('pending', 'waiting_for_capture', 'succeeded', 'canceled')`,
    ),
    index('orders_user_id_idx').on(table.userId),
  ],
)

export const orderItems = sqliteTable(
  'order_items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    // Snapshot: товар может быть удалён/изменён; FK намеренно нет.
    productId: integer('product_id').notNull(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    price: integer('price').notNull(),
    quantity: integer('quantity').notNull(),
    lineTotal: integer('line_total').notNull(),
  },
  (table) => [index('order_items_order_id_idx').on(table.orderId)],
)

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(user, {
    fields: [orders.userId],
    references: [user.id],
  }),
  items: many(orderItems),
}))

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
}))
