/* Базовые пропсы для всех кнопок/кликабельных элементов */
export interface BasePressableProps {
  /** Текст или содержимое кнопки, строки */
  children?: React.ReactNode
  /** Дополнительные CSS-классы */
  className?: string
  disabled?: boolean
  // Инвокер-команды (Invoker Commands API)
  commandfor?: string
  command?:
    | 'show-modal'
    | 'close'
    | 'show-popover'
    | 'hide-popover'
    | 'toggle-popover'
  onMouseDown?: React.MouseEventHandler<HTMLElement>
}

/* Базовые пропсы для инпутов/форм */
export interface BaseInputProps {
  /** Плейсхолдер */
  placeholder?: string
  /** Отключено ли поле */
  disabled?: boolean
  /** Дополнительные CSS-классы */
  className?: string
}

/* Варианты внешнего вида компонентов */
export type Variant = 'primary' | 'secondary' | 'outline' | 'transparent'
export type Size = 'small' | 'base' | 'large'