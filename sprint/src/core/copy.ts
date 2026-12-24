import raw from '../../assets/copy-zh.json'
export const dict = raw
export const ui: Record<string, string> = dict.ui
export const fmt = (s: string, params: Record<string, number | string>) =>
  s.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''))
export const number = (s: string, n: number | string) => fmt(s, { n })
