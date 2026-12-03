/*
 * Закрытие модалки по успеху действия. Открытие и отмена — нативные инвокеры
 * (commandfor + command="show-modal"/"close"), поэтому JS здесь только для
 * условного закрытия: при ошибке окно остаётся открытым для повтора.
 */
export const closeModal = (id: string) => {
  const dialog = document.getElementById(id)

  if (dialog instanceof HTMLDialogElement && dialog.open) {
    dialog.close()
  }
}
