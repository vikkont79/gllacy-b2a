import NextLink from 'next/link'
import styles from './Button.module.css'
import type { BasePressableProps, Size, Variant } from '../../types'

interface BaseButtonProps extends BasePressableProps {
  variant?: Variant
  size?: Size
}

type ButtonProps = BaseButtonProps & (
  | {
    type?: 'button' | 'submit' | 'reset'
    onClick?: () => void
    href?: never
    prefetch?: never
  }
  | {
    href: string
    type?: never
    onClick?: never
    prefetch?: boolean
  }
)

const Button = ({
  children,
  className = '',
  variant = 'primary',
  size = 'base',
  type = 'button',
  onClick,
  href,
  prefetch,
  ...props
}: ButtonProps) => {
  return href ? (
    <NextLink
      className={`${styles.button} ${styles[variant]} ${styles[size]} ${className || ''}`.trim()}
      href={href}
      prefetch={prefetch}
      {...props}
    >
      {children}
    </NextLink>
  ) : (
    <button
      className={`${styles.button} ${styles[variant]} ${styles[size]} ${className || ''}`.trim()}
      type={type}
      onClick={onClick}
      {...props}
    >
      {children}
    </button>
  )
}

export {
  Button,
  type ButtonProps,
}
