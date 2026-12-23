/**
 * 捲動頁面，讓元素和視窗上下緣各保持指定的距離。
 *
 * 不用 scrollIntoView({ block: 'nearest' }) 搭配 scroll-margin：
 * 元素只要還露在視窗內就不會捲動，會停在底部統計列底下。
 */
export function keepInView(el: Element, margin: { top: number; bottom: number }): void {
  const rect = el.getBoundingClientRect()
  const below = rect.bottom + margin.bottom - window.innerHeight
  const above = margin.top - rect.top
  if (below > 0) document.documentElement.scrollTop += below
  else if (above > 0) document.documentElement.scrollTop -= above
}
