import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer'

import type { OrderItemRow, OrderRow } from '@/entities/order'

Font.register({
  family: 'Inter',
  fonts: [
    {
      src: 'https://cdn.jsdelivr.net/fontsource/fonts/inter@latest/cyrillic-400-normal.ttf',
      fontWeight: 400,
    },
    {
      src: 'https://cdn.jsdelivr.net/fontsource/fonts/inter@latest/cyrillic-700-normal.ttf',
      fontWeight: 700,
    },
  ],
})

const styles = StyleSheet.create({
  page: { padding: 32, fontSize: 12, fontFamily: 'Inter' },
  title: { fontSize: 18, marginBottom: 12, fontWeight: 700 },
  row: { marginBottom: 4 },
  item: { marginBottom: 2 },
  muted: { marginTop: 16, color: '#666', fontSize: 10 },
})

const formatMoney = (kopecks: number): string => `${(kopecks / 100).toFixed(2)} руб.`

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
