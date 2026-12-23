import 'server-only'

import { Client } from '@upstash/qstash'

import { SITE_URL } from '@/shared/config'
import { env } from '@/shared/lib/env'

const getClient = (): Client => {
  if (!env.QSTASH_TOKEN) {
    throw new Error('QSTASH_NOT_CONFIGURED')
  }

  return new Client({
    token: env.QSTASH_TOKEN,
    ...(env.QSTASH_URL ? { baseUrl: env.QSTASH_URL } : {}),
  })
}

export const enqueuePaidOrderProcessing = async (orderId: string): Promise<void> => {
  const client = getClient()

  await client.publishJSON({
    url: `${SITE_URL}/api/tasks/orders/process-order`,
    body: { orderId },
    deduplicationId: `order-paid-${orderId}`,
    retries: 3,
  })
}
