type Child = Node | string | null | undefined | false
type Props = Record<string, unknown>

/** Tạo phần tử. Chữ luôn đi qua text node nên nội dung bản thảo không bao giờ thành HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener)
    else if (k === 'style') el.style.cssText = v as string
    else if (k in el && typeof v !== 'string') (el as unknown as Props)[k] = v
    else el.setAttribute(k === 'className' ? 'class' : k, v === true ? '' : String(v))
  }
  for (const c of kids) if (c) el.append(c)
  return el
}

export const num = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '.')
