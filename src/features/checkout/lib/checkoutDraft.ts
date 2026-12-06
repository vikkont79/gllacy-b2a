export type CheckoutDraft = {
  email: string
  phone: string
  address: string
  idempotencyKey: string
}

const CHECKOUT_DRAFT_KEY = 'gllacy:checkout:v1'
const CHECKOUT_DRAFT_DEBOUNCE_MS = 400

const emptyDraft = (): Omit<CheckoutDraft, 'idempotencyKey'> => ({
  email: '',
  phone: '',
  address: '',
})

export const createIdempotencyKey = (): string => crypto.randomUUID()

export const readCheckoutDraft = (): CheckoutDraft | null => {
  if (typeof window === 'undefined') return null

  try {
    const raw = window.localStorage.getItem(CHECKOUT_DRAFT_KEY)

    if (!raw) return null

    const parsed: unknown = JSON.parse(raw)

    if (typeof parsed !== 'object' || parsed === null) return null

    const draft = parsed as Record<string, unknown>

    return {
      email: typeof draft.email === 'string' ? draft.email : '',
      phone: typeof draft.phone === 'string' ? draft.phone : '',
      address: typeof draft.address === 'string' ? draft.address : '',
      idempotencyKey:
        typeof draft.idempotencyKey === 'string' ? draft.idempotencyKey : '',
    }
  } catch {
    return null
  }
}

export const writeCheckoutDraft = (draft: CheckoutDraft): void => {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(draft))
  } catch (error) {
    console.error('Не удалось сохранить черновик checkout', error)
  }
}

export const clearCheckoutDraft = (): void => {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.removeItem(CHECKOUT_DRAFT_KEY)
  } catch (error) {
    console.error('Не удалось очистить черновик checkout', error)
  }
}

export const ensureCheckoutDraft = (): CheckoutDraft => {
  const draft = readCheckoutDraft()

  return {
    ...emptyDraft(),
    ...(draft ?? {}),
    idempotencyKey: draft?.idempotencyKey || createIdempotencyKey(),
  }
}

export const createCheckoutDraftStorage = (
  delay = CHECKOUT_DRAFT_DEBOUNCE_MS,
) => {
  let timer: ReturnType<typeof setTimeout> | null = null

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const schedule = (draft: CheckoutDraft) => {
    cancel()
    timer = setTimeout(() => {
      timer = null
      writeCheckoutDraft(draft)
    }, delay)
  }

  const flush = (draft: CheckoutDraft) => {
    cancel()
    writeCheckoutDraft(draft)
  }

  const clear = () => {
    cancel()
    clearCheckoutDraft()
  }

  return { schedule, flush, cancel, clear }
}
