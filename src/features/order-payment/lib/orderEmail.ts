import type { OrderItemRow, OrderRow } from '@/entities/order'

const formatMoney = (kopecks: number): string => `${(kopecks / 100).toFixed(2)} ₽`

const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

const renderItems = (items: OrderItemRow[]): string =>
  items
    .map(
      (item) =>
        `<li>${escapeHtml(item.name)} — ${item.quantity} кг × ${formatMoney(item.price)} = ${formatMoney(item.lineTotal)}</li>`,
    )
    .join('')

export const buildAdminOrderEmail = (order: OrderRow, items: OrderItemRow[]) => ({
  subject: `Оплачен заказ ${order.id}`,
  html: `
<div style="font-family:sans-serif;line-height:1.5">
  <h1 style="font-size:20px">Оплачен заказ ${escapeHtml(order.id)}</h1>
  <p><strong>Сумма:</strong> ${formatMoney(order.totalAmount)}</p>
  <p><strong>Email:</strong> ${escapeHtml(order.email)}</p>
  <p><strong>Телефон:</strong> ${escapeHtml(order.phone)}</p>
  <p><strong>Адрес:</strong> ${escapeHtml(order.address)}</p>
  <ul>${renderItems(items)}</ul>
</div>`,
})

export const buildCustomerOrderEmail = (order: OrderRow, items: OrderItemRow[]) => ({
  subject: `Заказ ${order.id} оплачен`,
  html: `
<div style="font-family:sans-serif;line-height:1.5">
  <h1 style="font-size:20px">Заказ оплачен</h1>
  <p>Номер заказа: ${escapeHtml(order.id)}</p>
  <p><strong>Сумма:</strong> ${formatMoney(order.totalAmount)}</p>
  <ul>${renderItems(items)}</ul>
  <p style="color:#666;font-size:12px">Вложение не является чеком. Чек формируется платёжным сервисом/в соответствии с порядком расчётов.</p>
</div>`,
})
