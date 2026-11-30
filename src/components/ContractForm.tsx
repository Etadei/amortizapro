import { useState } from 'react'
import { efetivaDaNominal, nominalDaEfetiva, vencimento } from '../lib/engine'
import { fmtDate, fmtNum, isoToDate, uid } from '../lib/format'
import type { DadosExtraidos } from '../lib/pdfParser'
import type { Contrato, MipFaixa } from '../lib/types'
import { Button, Card, Field, NumberInput, Segmented, inputCls } from './ui'

export function contratoVazio(): Contrato {
  const d = new Date()
  const prox = new Date(d.getFullYear(), d.getMonth() + 1, 10)
  return {
    id: uid(), nome: 'Meu financiamento', valorFinanciamento: NaN, prazoTotal: 420, sistema: 'SAC',
    taxaNominalAnual: NaN, taxaEfetivaAnual: NaN,
    data1aPrestacao: `${prox.getFullYear()}-${String(prox.getMonth() + 1).padStart(2, '0')}-10`,
    taxaAdm: 25, seguroDFI: NaN, mipFaixas: [{ aPartirDaParcela: 1, taxa: 0 }], criadoEm: new Date().toISOString(),
  }
}

export function contratoDeExtraidos(x: DadosExtraidos): Contrato {
  const c = contratoVazio()
  return {
    ...c,
    nome: x.valorImovel ? `Imóvel ${fmtNum(x.valorImovel / 1000, 0)} mil` : 'Contrato Caixa',
    valorFinanciamento: x.valorFinanciamento ?? NaN,
    prazoTotal: x.prazoTotal ?? 420,
    sistema: x.sistema ?? 'SAC',
    taxaNominalAnual: x.taxaNominalAnual ?? NaN,
    taxaEfetivaAnual: x.taxaEfetivaAnual ?? NaN,
    cet: x.cet,
    data1aPrestacao: x.data1aPrestacao ?? c.data1aPrestacao,
    taxaAdm: x.taxaAdm ?? 25,
    seguroDFI: x.seguroDFI ?? 0,
    mipFaixas: x.mipFaixas.length ? x.mipFaixas : c.mipFaixas,
    dataNascimento: x.dataNascimento,
    valorImovel: x.valorImovel,
  }
}

function idadeEm(nasc: string | undefined, d: Date) {
  if (!nasc) return undefined
  const n = isoToDate(nasc)
  let a = d.getFullYear() - n.getFullYear()
  if (d.getMonth() < n.getMonth() || (d.getMonth() === n.getMonth() && d.getDate() < n.getDate())) a--
  return a
}

export function validarContrato(c: Contrato): string[] {
  const e: string[] = []
  if (!(c.valorFinanciamento > 0)) e.push('Informe o valor do financiamento.')
  if (!(c.prazoTotal > 0 && c.prazoTotal <= 600)) e.push('Prazo total deve estar entre 1 e 600 meses.')
  if (!(c.taxaNominalAnual >= 0)) e.push('Informe a taxa de juros nominal anual.')
  if (!c.data1aPrestacao) e.push('Informe a data da 1ª prestação.')
  return e
}

export function ContractForm({ inicial, avisos = [], onSave, onCancel, titulo }: {
  inicial: Contrato
  avisos?: string[]
  onSave: (c: Contrato) => void
  onCancel: () => void
  titulo: string
}) {
  const [c, setC] = useState<Contrato>(inicial)
  const [erros, setErros] = useState<string[]>([])
  const set = <K extends keyof Contrato>(k: K, v: Contrato[K]) => setC((o) => ({ ...o, [k]: v }))
  const setFaixa = (idx: number, f: Partial<MipFaixa>) =>
    set('mipFaixas', c.mipFaixas.map((x, i) => (i === idx ? { ...x, ...f } : x)))

  const salvar = () => {
    const e = validarContrato(c)
    setErros(e)
    if (e.length) return
    onSave({
      ...c,
      taxaEfetivaAnual: Number.isFinite(c.taxaEfetivaAnual) ? c.taxaEfetivaAnual : efetivaDaNominal(c.taxaNominalAnual),
      seguroDFI: Number.isFinite(c.seguroDFI) ? c.seguroDFI : 0,
      taxaAdm: Number.isFinite(c.taxaAdm) ? c.taxaAdm : 0,
      mipFaixas: c.mipFaixas.filter((f) => f.aPartirDaParcela >= 1).sort((a, b) => a.aPartirDaParcela - b.aPartirDaParcela),
    })
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">{titulo}</h1>
      {avisos.length > 0 && (
        <Card className="border-l-4 border-amber-400 !bg-amber-50 text-xs text-amber-900">
          <p className="mb-1 font-semibold">Revise os dados extraídos:</p>
          <ul className="list-disc space-y-1 pl-4">{avisos.map((a) => <li key={a}>{a}</li>)}</ul>
        </Card>
      )}
      <Card className="space-y-3">
        <Field label="Nome do contrato">
          <input className={inputCls} value={c.nome} onChange={(e) => set('nome', e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor do financiamento">
            <NumberInput prefix="R$" value={c.valorFinanciamento} onChange={(v) => set('valorFinanciamento', v ?? NaN)} />
          </Field>
          <Field label="Prazo total (meses)">
            <NumberInput decimals={0} value={c.prazoTotal} onChange={(v) => set('prazoTotal', Math.round(v ?? 0))} />
          </Field>
        </div>
        <Field label="Sistema de amortização">
          <Segmented value={c.sistema} onChange={(v) => set('sistema', v)} options={[{ value: 'SAC', label: 'SAC' }, { value: 'PRICE', label: 'Price' }]} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Juros nominal a.a." hint={<button type="button" className="text-emerald-700 underline" onClick={() => Number.isFinite(c.taxaEfetivaAnual) && set('taxaNominalAnual', Math.round(nominalDaEfetiva(c.taxaEfetivaAnual) * 1e4) / 1e4)}>Calcular pela efetiva</button>}>
            <NumberInput decimals={4} suffix="%" value={c.taxaNominalAnual} onChange={(v) => set('taxaNominalAnual', v ?? NaN)} />
          </Field>
          <Field label="Juros efetivo a.a." hint={Number.isFinite(c.taxaNominalAnual) ? `Juros mensal: ${fmtNum(c.taxaNominalAnual / 12, 4)}%` : undefined}>
            <NumberInput decimals={2} suffix="%" value={c.taxaEfetivaAnual} onChange={(v) => set('taxaEfetivaAnual', v ?? NaN)} />
          </Field>
        </div>
        <Field label="CET a.a. (Custo Efetivo Total)" hint="Informativo — inclui juros, seguros e tarifas; não entra no cálculo da parcela.">
          <NumberInput decimals={2} suffix="%" value={c.cet ?? NaN} onChange={(v) => set('cet', Number.isFinite(v) ? v : undefined)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data da 1ª prestação">
            <input type="date" className={inputCls} value={c.data1aPrestacao} onChange={(e) => set('data1aPrestacao', e.target.value)} />
          </Field>
          <Field label="Data de nascimento" hint="Opcional (idade nas faixas do MIP)">
            <input type="date" className={inputCls} value={c.dataNascimento ?? ''} onChange={(e) => set('dataNascimento', e.target.value || undefined)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Taxa de administração/mês">
            <NumberInput prefix="R$" value={c.taxaAdm} onChange={(v) => set('taxaAdm', v ?? 0)} />
          </Field>
          <Field label="Seguro DFI (fixo/mês)">
            <NumberInput prefix="R$" value={c.seguroDFI} onChange={(v) => set('seguroDFI', v ?? NaN)} />
          </Field>
        </div>
        <Field label="Valor do imóvel" hint="Opcional">
          <NumberInput prefix="R$" value={c.valorImovel} onChange={(v) => set('valorImovel', v)} />
        </Field>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Curva do Seguro MIP</h2>
          <p className="text-[11px] text-slate-500">Taxa mensal aplicada sobre o saldo devedor após a amortização. Muda conforme a faixa de idade.</p>
        </div>
        <div className="space-y-2">
          {c.mipFaixas.map((f, idx) => {
            const ok = f.aPartirDaParcela >= 1 && f.aPartirDaParcela <= c.prazoTotal && c.data1aPrestacao
            const d = ok ? vencimento(c, f.aPartirDaParcela) : undefined
            const idade = d ? idadeEm(c.dataNascimento, d) : undefined
            return (
              <div key={idx} className="flex items-end gap-2">
                <Field label="A partir da parcela">
                  <NumberInput decimals={0} value={f.aPartirDaParcela} onChange={(v) => setFaixa(idx, { aPartirDaParcela: Math.round(v ?? 0) })} />
                </Field>
                <Field label="Taxa MIP (%)">
                  <NumberInput decimals={4} suffix="%" value={f.taxa * 100} onChange={(v) => setFaixa(idx, { taxa: (v ?? 0) / 100 })} />
                </Field>
                <div className="min-w-16 pb-3 text-[11px] leading-tight text-slate-500">
                  {d && fmtDate(d)}
                  {idade !== undefined && <div>{idade} anos</div>}
                </div>
                <button type="button" className="mb-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-rose-500 active:bg-rose-50" onClick={() => set('mipFaixas', c.mipFaixas.filter((_, i) => i !== idx))} aria-label="Remover faixa">✕</button>
              </div>
            )
          })}
        </div>
        <Button variant="secondary" className="w-full" type="button" onClick={() => {
          const ult = c.mipFaixas.at(-1)
          set('mipFaixas', [...c.mipFaixas, { aPartirDaParcela: (ult?.aPartirDaParcela ?? 0) + 60, taxa: ult?.taxa ?? 0 }])
        }}>+ Adicionar faixa</Button>
      </Card>

      {erros.length > 0 && <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{erros.map((e) => <div key={e}>{e}</div>)}</div>}
      <div className="sticky bottom-0 -mx-4 flex gap-2 bg-slate-50/95 px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur">
        <Button variant="secondary" className="flex-1" onClick={onCancel}>Cancelar</Button>
        <Button className="flex-[2]" onClick={salvar}>Salvar contrato</Button>
      </div>
    </div>
  )
}
