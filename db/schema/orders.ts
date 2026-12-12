import { relations, sql } from 'drizzle-orm'
import { blob, check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

import type {
  OrderFileRow,
  OrderItemRow,
  OrderRow,
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
} from '@/entities/order/types'
import { user } from './auth'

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
    currency: text('currency').$type<'RUB'>().notNull().default('RUB'),
    paymentId: text('payment_id').unique(),
    paymentProvider: text('payment_provider').$type<PaymentProvider>(),
    paymentStatus: text('payment_status').$type<PaymentStatus>(),
    paidAt: integer('paid_at', { mode: 'timestamp' }),
    confirmationUrl: text('confirmation_url'),
    pdfGeneratedAt: integer('pdf_generated_at', { mode: 'timestamp' }),
    adminEmailSentAt: integer('admin_email_sent_at', { mode: 'timestamp' }),
    customerEmailSentAt: integer('customer_email_sent_at', { mode: 'timestamp' }),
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

export const orderFiles = sqliteTable('order_files', {
  orderId: text('order_id')
    .primaryKey()
    .references(() => orders.id, { onDelete: 'cascade' }),
  pdfBlob: blob('pdf_blob', { mode: 'buffer' }).$type<Buffer>().notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(user, {
    fields: [orders.userId],
    references: [user.id],
  }),
  items: many(orderItems),
  file: one(orderFiles, {
    fields: [orders.id],
    references: [orderFiles.orderId],
  }),
}))

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
}))

export const orderFilesRelations = relations(orderFiles, ({ one }) => ({
  order: one(orders, {
    fields: [orderFiles.orderId],
    references: [orders.id],
  }),
}))

/*
 * Row-типы живут в entities/order/types, чтобы домен не зависел от db.
 * Проверка ниже не даёт типам разойтись со схемой.
 */
type AssertAssignable<T extends U, U> = T
export type OrderRowMatchesSchema = AssertAssignable<typeof orders.$inferSelect, OrderRow>
export type OrderItemRowMatchesSchema = AssertAssignable<
  typeof orderItems.$inferSelect,
  OrderItemRow
>
export type OrderFileRowMatchesSchema = AssertAssignable<
  typeof orderFiles.$inferSelect,
  OrderFileRow
>
