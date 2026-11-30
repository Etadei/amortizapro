const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const num2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const fmtBRL = (v: number) => brl.format(Number.isFinite(v) ? v : 0)
export const fmtNum = (v: number, d = 2) =>
  d === 2 ? num2.format(v) : v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })
export const fmtPct = (v: number, d = 2) => `${fmtNum(v, d)}%`

/** Aceita "5.000,00", "5000", "5000.5", "R$ 1.234,56" */
export function parseBRNumber(s: string | number | undefined | null): number {
  if (typeof s === 'number') return s
  if (!s) return NaN
  let t = String(s).replace(/[R$\s%]/g, '')
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const v = parseFloat(t)
  return Number.isFinite(v) ? v : NaN
}

export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100

export function isoToDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function dateToIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function brDateToIso(s: string): string | undefined {
  const m = s.match(/(\d{2})\/(\d{2})\/(\d{4})/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined
}

export function addMonths(iso: string, n: number): Date {
  const d = isoToDate(iso)
  const day = d.getDate()
  const r = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate()
  r.setDate(Math.min(day, last))
  return r
}

export const fmtDate = (d: Date) =>
  `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
export const fmtMesAno = (d: Date) => `${MESES[d.getMonth()]}/${d.getFullYear()}`
export const fmtMesAnoCurto = (d: Date) => `${MESES[d.getMonth()].slice(0, 3).toLowerCase()}/${String(d.getFullYear()).slice(2)}`

export function fmtPrazo(meses: number): string {
  const a = Math.floor(meses / 12)
  const m = meses % 12
  const pa = a ? `${a} ano${a > 1 ? 's' : ''}` : ''
  const pm = m ? `${m} ${m > 1 ? 'meses' : 'mês'}` : ''
  return [pa, pm].filter(Boolean).join(' e ') || '0 mês'
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
