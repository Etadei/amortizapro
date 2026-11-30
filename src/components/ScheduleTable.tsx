import { memo, useMemo, useState } from 'react'
import type { Cronograma } from '../lib/engine'
import { fmtBRL, fmtDate, fmtNum, parseBRNumber } from '../lib/format'
import { Pill } from './ui'

export interface StatusFn { (n: number): 'Paga' | 'Planejada' }

function ExtraInput({ valor, outros, tone, onCommit }: { valor: number; outros: number; tone: 'real' | 'sim'; onCommit: (v: number) => void }) {
  const [txt, setTxt] = useState<string | null>(null)
  const commit = () => {
    if (txt === null) return
    const v = parseBRNumber(txt)
    setTxt(null)
    const nv = Number.isFinite(v) ? Math.max(0, v) : 0
    if (Math.abs(nv - valor) > 0.001) onCommit(nv)
  }
  return (
    <div className="flex flex-col items-end">
      <input
        inputMode="decimal"
        className={`w-24 rounded-lg border px-2 py-1 text-right text-[13px] outline-none focus:ring-2 ${tone === 'real' ? 'border-emerald-200 focus:ring-emerald-500/30' : 'border-violet-200 focus:ring-violet-500/30'} ${valor > 0 ? 'bg-white font-semibold' : 'bg-slate-50 text-slate-400'}`}
        value={txt ?? (valor > 0 ? fmtNum(valor) : '')}
        placeholder="0,00"
        onFocus={(e) => { setTxt(valor > 0 ? fmtNum(valor) : ''); setTimeout(() => e.target.select(), 0) }}
        onChange={(e) => setTxt(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
      />
      {outros > 0 && <span className="mt-0.5 text-[10px] text-slate-500">+{fmtBRL(outros)} lanç.</span>}
    </div>
  )
}

export const ScheduleTable = memo(function ScheduleTable({ atual, base, status, inlineExtra, tone, onEditExtra, onTR }: {
  atual: Cronograma
  base: Cronograma
  status: StatusFn
  /** valor do aporte "da tabela" (editável) por mês */
  inlineExtra: Record<number, number>
  tone: 'real' | 'sim'
  onEditExtra: (n: number, v: number) => void
  onTR: (n: number) => void
}) {
  const anos = useMemo(() => [...new Set(base.linhas.map((l) => l.vencimento.getFullYear()))], [base])
  const anoAtual = new Date().getFullYear()
  const [ano, setAno] = useState<number | 'todos'>(anos.includes(anoAtual) ? anoAtual : anos[0])
  const eliminadas = base.linhas.slice(atual.linhas.length)
  const filtra = <T extends { vencimento: Date }>(ls: T[]) => (ano === 'todos' ? ls : ls.filter((l) => l.vencimento.getFullYear() === ano))
  const linhas = filtra(atual.linhas)
  const elim = filtra(eliminadas)

  const th = 'px-2 py-2 text-right font-semibold whitespace-nowrap'
  const td = 'px-2 py-2 text-right whitespace-nowrap tabular-nums'
  return (
    <div>
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
        <Chip ativo={ano === 'todos'} onClick={() => setAno('todos')}>Todos</Chip>
        {anos.map((a) => <Chip key={a} ativo={ano === a} onClick={() => setAno(a)}>{a}</Chip>)}
      </div>
      <div className="-mx-4 max-h-[70dvh] overflow-auto border-y border-slate-200 bg-white sm:mx-0 sm:rounded-xl sm:border">
        <table className="w-full text-[13px] text-slate-700">
          <thead className="sticky top-0 z-10 bg-slate-100 text-[11px] text-slate-600 uppercase">
            <tr>
              <th className="sticky left-0 z-10 bg-slate-100 px-2 py-2 text-left">Nº</th>
              <th className={th + ' text-left'}>Vencimento</th>
              <th className={th}>Saldo Inicial</th>
              <th className={th}>Amortização</th>
              <th className={th}>Juros</th>
              <th className={th}>Seguros/Taxas</th>
              <th className={th}>Parcela</th>
              <th className={th}>Aporte Extra</th>
              <th className={th}>Saldo Final</th>
              <th className={th + ' text-center'}>Status</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => {
              const st = status(l.n)
              const inl = inlineExtra[l.n] ?? 0
              return (
                <tr key={l.n} className={`border-t border-slate-100 ${st === 'Paga' ? 'bg-emerald-50/40' : ''}`}>
                  <td className="sticky left-0 bg-inherit px-2 py-2 font-semibold"><div className="bg-inherit">{l.n}</div></td>
                  <td className={td + ' text-left'}>{fmtDate(l.vencimento)}</td>
                  <td className={td}>
                    <button className="tabular-nums underline decoration-dotted underline-offset-2" onClick={() => onTR(l.n)} title="Ajustar saldo real (TR)">
                      {fmtNum(l.saldoInicial)}
                    </button>
                    {l.ajusteTR !== undefined && <div><Pill tone="amber">TR</Pill></div>}
                  </td>
                  <td className={td}>{fmtNum(l.amortizacao)}</td>
                  <td className={td}>{fmtNum(l.juros)}</td>
                  <td className={td} title={`MIP ${fmtBRL(l.mip)} · DFI ${fmtBRL(l.dfi)} · Adm ${fmtBRL(l.adm)}`}>{fmtNum(l.seguros)}</td>
                  <td className={td + ' font-semibold text-slate-900'}>{fmtNum(l.parcela)}</td>
                  <td className="px-2 py-1.5">
                    <ExtraInput valor={inl} outros={Math.max(0, l.extra - inl)} tone={tone} onCommit={(v) => onEditExtra(l.n, v)} />
                    {l.eliminadas > 0 && <div className="mt-0.5 text-right text-[10px] font-semibold text-emerald-700">−{l.eliminadas} parc.</div>}
                  </td>
                  <td className={td}>{fmtNum(l.saldoFinal)}</td>
                  <td className="px-2 py-2 text-center">
                    {st === 'Paga' ? <Pill tone="emerald">Paga</Pill> : <Pill tone="sky">Planejada</Pill>}
                  </td>
                </tr>
              )
            })}
            {elim.map((l) => (
              <tr key={'e' + l.n} className="border-t border-slate-100 bg-slate-50 text-slate-400">
                <td className="sticky left-0 bg-slate-50 px-2 py-2 font-semibold">{l.n}</td>
                <td className={td + ' text-left'}>{fmtDate(l.vencimento)}</td>
                <td className={td} colSpan={4}><span className="text-[11px]">eliminada pelos aportes</span></td>
                <td className={td + ' line-through'}>{fmtNum(l.parcela)}</td>
                <td className={td}>—</td>
                <td className={td}>—</td>
                <td className="px-2 py-2 text-center"><Pill tone="rose">Eliminada</Pill></td>
              </tr>
            ))}
            {linhas.length + elim.length === 0 && (
              <tr><td colSpan={10} className="p-6 text-center text-slate-400">Nenhuma parcela neste ano.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">Toque no saldo inicial para ajustar o saldo real (TR). Digite na coluna "Aporte Extra" para lançar direto na linha — todas as parcelas seguintes são recalculadas.</p>
    </div>
  )
})

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${ativo ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>
      {children}
    </button>
  )
}
