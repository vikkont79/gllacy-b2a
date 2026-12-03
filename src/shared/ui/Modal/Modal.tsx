import styles from './Modal.module.css'

interface ModalProps {
  /** id элемента: на него ссылаются инвокеры через commandfor */
  id: string
  /** id элемента с заголовком, для aria-labelledby */
  labelledBy?: string
  /**
   * Немодальный режим: добавляет popover="auto" (light-dismiss). По умолчанию
   * окно модальное — открывается инвокером и блокирует страницу.
   */
  popover?: boolean
  className?: string
  children: React.ReactNode
}

/**
 * Нативный <dialog>. В модальном режиме открывается инвокером
 * (commandfor + command="show-modal") и блокирует страницу. В режиме popover
 * добавляется popover="auto" — немодальный диалог с light-dismiss.
 * Состояния внутри нет, поэтому рендерится и с сервера, и с клиента.
 */
const Modal = ({
  id,
  labelledBy,
  popover = false,
  className = '',
  children,
}: ModalProps) => {
  return (
    <dialog
      id={id}
      popover={popover ? 'auto' : undefined}
      aria-labelledby={labelledBy}
      className={`${styles.modal} ${className}`.trim()}
    >
      {children}
    </dialog>
  )
}

export { Modal }
