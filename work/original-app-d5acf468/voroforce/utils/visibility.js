// Each engine owns its visibility listeners and removes them on disposal.
export const initVisibilityEventHandlers = (
  handleOnVisible = () => {},
  handleOnHidden = () => {},
) => {
  let visible = !document.hidden
  const update = (next) => {
    if (visible === next) return
    visible = next
    if (visible) handleOnVisible()
    else handleOnHidden()
  }
  const onVisibility = () => update(!document.hidden)
  const onFocus = () => update(!document.hidden)
  const onBlur = () => update(false)
  document.addEventListener('visibilitychange', onVisibility)
  document.addEventListener('focus', onFocus)
  document.addEventListener('blur', onBlur)
  window.addEventListener('focus', onFocus)
  window.addEventListener('blur', onBlur)

  return () => {
    document.removeEventListener('visibilitychange', onVisibility)
    document.removeEventListener('focus', onFocus)
    document.removeEventListener('blur', onBlur)
    window.removeEventListener('focus', onFocus)
    window.removeEventListener('blur', onBlur)
  }
}
