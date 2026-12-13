import { Document, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer'

import type { OrderItemRow, OrderRow } from '@/entities/order'

const styles = StyleSheet.create({
  page: { padding: 32, fontSize: 12, fontFamily: 'Helvetica' },
  title: { fontSize: 18, marginBottom: 12 },
  row: { marginBottom: 4 },
  item: { marginBottom: 2 },
  muted: { marginTop: 16, color: '#666', fontSize: 10 },
})

const formatMoney = (kopecks: number): string => `${(kopecks / 100).toFixed(2)} RUB`

const OrderPdfDocument = ({ order, items }: { order: OrderRow; items: OrderItemRow[] }) => (
  <Document>
    <Page size="A4" style={styles.page}>
      <Text style={styles.title}>Заказ {order.id}</Text>
      <Text style={styles.row}>Статус: оплачен</Text>
      <Text style={styles.row}>Сумма: {formatMoney(order.totalAmount)}</Text>
      <Text style={styles.row}>Email: {order.email}</Text>
      <Text style={styles.row}>Телефон: {order.phone}</Text>
      <Text style={styles.row}>Адрес: {order.address}</Text>
      <View style={{ marginTop: 12 }}>
        {items.map((item) => (
          <Text key={item.id} style={styles.item}>
            {item.name} — {item.quantity} кг x {formatMoney(item.price)} = {formatMoney(item.lineTotal)}
          </Text>
        ))}
      </View>
      <Text style={styles.muted}>Не является чеком.</Text>
    </Page>
  </Document>
)

export const renderOrderPdf = async (order: OrderRow, items: OrderItemRow[]): Promise<Buffer> => {
  const buffer = await renderToBuffer(<OrderPdfDocument order={order} items={items} />)
  return Buffer.from(buffer)
}
