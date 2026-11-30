import { useEffect, useState, type ReactNode } from 'react'
import { fmtNum, parseBRNumber } from '../lib/format'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 ${className}`}>{children}</div>
}

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
const variants: Record<BtnVariant, string> = {
  primary: 'bg-emerald-600 text-white active:bg-emerald-700 shadow-sm',
  secondary: 'bg-slate-100 text-slate-800 active:bg-slate-200',
  ghost: 'text-slate-600 active:bg-slate-100',
  danger: 'bg-rose-50 text-rose-700 active:bg-rose-100',
}

export function Button({ variant = 'primary', className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  return (
    <button
      {...p}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-50 ${variants[variant]} ${className}`}
    />
  )
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] leading-snug text-slate-500">{hint}</span>}
    </label>
  )
}

export const inputCls =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'

/** Campo numérico no padrão brasileiro (aceita 5.000,00). */
export function NumberInput({
  value, onChange, decimals = 2, prefix, suffix, className = '', placeholder, autoFocus,
}: {
  value: number | undefined
  onChange: (v: number | undefined) => void
  decimals?: number
  prefix?: string
  suffix?: string
  className?: string
  placeholder?: string
  autoFocus?: boolean
}) {
  const fmt = (v: number | undefined) => (v === undefined || !Number.isFinite(v) ? '' : fmtNum(v, decimals))
  const [txt, setTxt] = useState(fmt(value))
  const [focus, setFocus] = useState(false)
  useEffect(() => {
    if (!focus) setTxt(fmt(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, focus])
  return (
    <div className={`relative ${className}`}>
      {prefix && <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-slate-500">{prefix}</span>}
      <input
        inputMode="decimal"
        autoFocus={autoFocus}
        placeholder={placeholder}
        className={`${inputCls} ${prefix ? 'pl-10' : ''} ${suffix ? 'pr-10' : ''}`}
        value={txt}
        onFocus={() => setFocus(true)}
        onBlur={() => { setFocus(false); setTxt(fmt(value)) }}
        onChange={(e) => {
          setTxt(e.target.value)
          const v = parseBRNumber(e.target.value)
          onChange(Number.isFinite(v) ? v : undefined)
        }}
      />
      {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-slate-500">{suffix}</span>}
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, options, className = '' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={`flex rounded-xl bg-slate-100 p-1 ${className}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`min-h-9 flex-1 rounded-lg px-2 text-xs font-semibold transition ${value === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [open])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-slate-50 shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-slate-200/70 text-slate-600" aria-label="Fechar">✕</button>
        </div>
        <div className="overflow-y-auto px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">{children}</div>
      </div>
    </div>
  )
}

export function Pill({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet' }) {
  const t = {
    slate: 'bg-slate-100 text-slate-600',
    emerald: 'bg-emerald-100 text-emerald-700',
    amber: 'bg-amber-100 text-amber-700',
    rose: 'bg-rose-100 text-rose-700',
    sky: 'bg-sky-100 text-sky-700',
    violet: 'bg-violet-100 text-violet-700',
  }[tone]
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${t}`}>{children}</span>
}
