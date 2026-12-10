import styles from './Modal.module.css'

interface ModalProps {
  /** id элемента: по нему кнопки вызывают команду через commandfor */
  id: string
  /** id элемента с заголовком, для aria-labelledby */
  labelledBy?: string
  /**
   * Режим поповера: включает popover="auto" (light-dismiss). По умолчанию
   * обычный modal-dialog — открывается нативной JS/command-командой.
   */
  popover?: boolean
  className?: string
  onClose?: () => void
  children: React.ReactNode
}

/**
 * Нативный <dialog>. В обычном режиме открывается нативными командами
 * (commandfor + command="show-modal") и браузерной кнопкой. В режиме popover
 * подключается popover="auto" — режимный попап с light-dismiss.
 * Состояние хранит DOM, компонент рендерит разметку, а не управляет ею.
 */
const Modal = ({
  id,
  labelledBy,
  popover = false,
  className = '',
  onClose,
  children,
}: ModalProps) => {
  return (
    <dialog
      id={id}
      popover={popover ? 'auto' : undefined}
      aria-labelledby={labelledBy}
      className={`${styles.modal} ${className}`.trim()}
      onClose={onClose}
    >
      {children}
    </dialog>
  )
}

export { Modal }
