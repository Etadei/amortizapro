import { useMemo, useState } from 'react'
import { analisar, aporteParaMeta, custoNaoAmortizacao, parcelasPagas, vencimento } from '../lib/engine'
import { exportarCSV, exportarJSON } from '../lib/exporters'
import { fmtBRL, fmtDate, fmtMesAno, fmtPct, fmtPrazo, uid } from '../lib/format'
import type { Aporte, ContratoData, Store, Visao } from '../lib/types'
import { AporteSheetBody } from './AporteSheet'
import { BalanceChart } from './BalanceChart'
import { ScheduleTable } from './ScheduleTable'
import { Button, Card, Field, NumberInput, Pill, Segmented, Sheet, inputCls } from './ui'

const RECORR_LABEL: Record<Aporte['recorrencia'], string> = {
  unico: 'Único', mensal: 'Mensal', anual: 'Anual', bolaDeNeve: 'Bola de neve',
}

export function Dashboard({ data, store, onChange, onEditContrato, onNovo, onSelecionar, onExcluir }: {
  data: ContratoData
  store: Store
  onChange: (d: ContratoData) => void
  onEditContrato: () => void
  onNovo: () => void
  onSelecionar: (id: string) => void
  onExcluir: () => void
}) {
  const [visao, setVisao] = useState<Visao>(data.aportes.some((a) => a.tipo === 'planejado' && a.ativo) ? 'simulacao' : 'real')
  const [sheet, setSheet] = useState<{ editando?: Aporte; mes?: number } | null>(null)
  const [trMes, setTrMes] = useState<number | null>(null)
  const [menu, setMenu] = useState(false)
  const c = data.contrato

  const an = useMemo(() => analisar(data, visao), [data, visao])
  const { base, real, atual } = an
  const pagas = parcelasPagas(data)
  const status = (n: number) => (n <= pagas ? 'Paga' as const : 'Planejada' as const)

  const prox = atual.linhas[pagas]
  const saldoAtual = prox ? prox.saldoInicial : 0
  const prazoRest = Math.max(0, atual.linhas.length - pagas)
  const quitacao = atual.linhas.at(-1)?.vencimento
  const jaAmortizado = atual.linhas.slice(0, pagas).reduce((s, l) => s + l.amortizacao + l.extra, 0)
  const econJuros = base.totalJuros - atual.totalJuros
  const econBruta = custoNaoAmortizacao(base) - custoNaoAmortizacao(atual)
  const pctQuitado = c.valorFinanciamento > 0 ? Math.min(100, Math.max(0, ((c.valorFinanciamento - saldoAtual) / c.valorFinanciamento) * 100)) : 0
  const pctJuros = base.totalJuros > 0 ? Math.max(0, (econJuros / base.totalJuros) * 100) : 0

  const tipoTabela = visao === 'real' ? 'confirmado' : 'planejado'
  const inlineExtra = useMemo(() => {
    const m: Record<number, number> = {}
    for (const a of data.aportes) if (a.origemTabela && a.tipo === tipoTabela && a.ativo) m[a.mesInicio] = (m[a.mesInicio] ?? 0) + a.valor
    return m
  }, [data.aportes, tipoTabela])

  const editExtra = (n: number, v: number) => {
    const resto = data.aportes.filter((a) => !(a.origemTabela && a.tipo === tipoTabela && a.mesInicio === n))
    const novo: Aporte[] = v > 0 ? [{ id: uid(), tipo: tipoTabela, ativo: true, mesInicio: n, valor: v, modalidade: 'prazo', recorrencia: 'unico', origemTabela: true, descricao: 'Lançado na tabela', criadoEm: new Date().toISOString() }] : []
    onChange({ ...data, aportes: [...resto, ...novo] })
  }

  const salvarAporte = (a: Aporte) => {
    const existe = data.aportes.some((x) => x.id === a.id)
    onChange({ ...data, aportes: existe ? data.aportes.map((x) => (x.id === a.id ? a : x)) : [...data.aportes, a] })
    if (a.tipo === 'planejado') setVisao('simulacao')
    setSheet(null)
  }
  const removerAporte = (a: Aporte) => {
    onChange({ ...data, aportes: data.aportes.filter((x) => x.id !== a.id) })
    setSheet(null)
  }

  const confirmados = data.aportes.filter((a) => a.tipo === 'confirmado').sort((a, b) => a.mesInicio - b.mesInicio)
  const planejados = data.aportes.filter((a) => a.tipo === 'planejado').sort((a, b) => a.mesInicio - b.mesInicio)

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold tracking-wide text-emerald-700 uppercase">AmortizaPro · {c.sistema}</div>
          {store.contratos.length > 1 ? (
            <select className="max-w-full truncate bg-transparent text-xl font-extrabold text-slate-900 outline-none" value={c.id} onChange={(e) => onSelecionar(e.target.value)}>
              {store.contratos.map((x) => <option key={x.contrato.id} value={x.contrato.id}>{x.contrato.nome}</option>)}
            </select>
          ) : (
            <h1 className="truncate text-xl font-extrabold text-slate-900">{c.nome}</h1>
          )}
          <div className="text-xs text-slate-500">{fmtBRL(c.valorFinanciamento)} · {c.prazoTotal} meses · {fmtPct(c.taxaNominalAnual, 4)} a.a. nominal · {fmtPct(c.taxaEfetivaAnual, 2)} efetiva{c.cet ? ` · CET ${fmtPct(c.cet, 2)}` : ''}</div>
        </div>
        <Button variant="secondary" className="!min-h-10 shrink-0 !px-3" onClick={() => setMenu(true)} aria-label="Menu">☰</Button>
      </header>

      <Segmented value={visao} onChange={setVisao} options={[
        { value: 'real', label: 'Real (confirmados)' },
        { value: 'simulacao', label: `Simulação${planejados.length ? ` (${planejados.filter((p) => p.ativo).length})` : ''}` },
      ]} />

      <div className="grid grid-cols-2 gap-3">
        <Kpi label="Saldo devedor atual" valor={fmtBRL(saldoAtual)} sub={prox?.ajusteTR !== undefined ? 'ajustado pela TR' : `antes da parcela ${prox?.n ?? '-'}`} destaque />
        <Kpi label="Prazo restante" valor={`${prazoRest} meses`} sub={fmtPrazo(prazoRest)} />
        <Kpi label="Quitação prevista" valor={quitacao ? fmtDate(quitacao) : 'Quitado'} sub={base.linhas.length > atual.linhas.length ? `${base.linhas.length - atual.linhas.length} meses antes` : 'prazo original'} />
        <Kpi label="Total já amortizado" valor={fmtBRL(jaAmortizado)} sub={`${pagas} parcela${pagas === 1 ? '' : 's'} paga${pagas === 1 ? '' : 's'}`} />
        <Kpi label="Economia de juros" valor={fmtBRL(econJuros)} sub={`Bruta c/ seguros e taxas: ${fmtBRL(econBruta)}`} tone="emerald" className="col-span-2" />
      </div>

      <Card className="space-y-3">
        <Progress label="Imóvel quitado" pct={pctQuitado} color="bg-emerald-500" />
        <Progress label="Juros economizados (vs. contrato original)" pct={pctJuros} color="bg-violet-500" />
      </Card>

      <Button className="w-full !min-h-14 !text-base" onClick={() => setSheet({ mes: Math.min(pagas + 1, atual.linhas.length || 1) })}>+ Simular / Lançar Amortização Extra</Button>

      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Evolução do saldo devedor</h2>
        </div>
        <BalanceChart base={base} real={real} sim={visao === 'simulacao' ? atual : undefined} />
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Lançamentos</h2>
          <span className="text-[11px] text-slate-500">{confirmados.length} confirmados · {planejados.length} planejados</span>
        </div>
        {confirmados.length + planejados.length === 0 && <p className="text-sm text-slate-500">Nenhum aporte ainda. Use o botão acima ou digite direto na tabela.</p>}
        {[...confirmados, ...planejados].map((a) => (
          <div key={a.id} className={`flex items-center gap-3 rounded-xl border p-3 ${a.ativo ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-60'}`}>
            <button className="min-w-0 flex-1 text-left" onClick={() => setSheet({ editando: a })}>
              <div className="flex flex-wrap items-center gap-1.5">
                <Pill tone={a.tipo === 'confirmado' ? 'emerald' : 'violet'}>{a.tipo === 'confirmado' ? 'Confirmado' : 'Planejado'}</Pill>
                <Pill>{RECORR_LABEL[a.recorrencia]}</Pill>
                <Pill tone="sky">{a.modalidade === 'prazo' ? 'Reduz prazo' : 'Reduz prestação'}</Pill>
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                {a.recorrencia === 'bolaDeNeve' ? `Teto ${fmtBRL(a.teto ?? 0)}` : fmtBRL(a.valor)}
                <span className="font-normal text-slate-500"> · mês {a.mesInicio} ({fmtMesAno(vencimento(c, a.mesInicio))}){a.mesFim ? ` até ${a.mesFim}` : ''}</span>
              </div>
              {a.descricao && <div className="truncate text-[11px] text-slate-500">{a.descricao}</div>}
            </button>
            {a.tipo === 'planejado' && (
              <div className="flex flex-col gap-1">
                <button className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${a.ativo ? 'bg-violet-100 text-violet-700' : 'bg-slate-100 text-slate-500'}`}
                  onClick={() => onChange({ ...data, aportes: data.aportes.map((x) => (x.id === a.id ? { ...x, ativo: !x.ativo } : x)) })}>
                  {a.ativo ? 'Ativo' : 'Inativo'}
                </button>
                <button className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700"
                  onClick={() => onChange({ ...data, aportes: data.aportes.map((x) => (x.id === a.id ? { ...x, tipo: 'confirmado', ativo: true } : x)) })}>
                  Confirmar
                </button>
              </div>
            )}
          </div>
        ))}
      </Card>

      <MetaCard data={data} visao={visao} mesInicio={Math.min(pagas + 1, atual.linhas.length || 1)} onCriar={salvarAporte} />

      <Card className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Ajuste de Saldo Real (TR)</h2>
          <Button variant="secondary" className="!min-h-9 !text-xs" onClick={() => setTrMes(Math.min(pagas + 1, atual.linhas.length || 1))}>Atualizar saldo</Button>
        </div>
        <p className="text-[11px] text-slate-500">Digite o saldo devedor mostrado no app da Caixa (corrigido pela TR) e toda a curva futura é recalculada.</p>
        {Object.entries(data.ajustesSaldo).sort((a, b) => Number(a[0]) - Number(b[0])).map(([n, v]) => (
          <div key={n} className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-sm">
            <span>Antes da parcela {n} ({fmtDate(vencimento(c, Number(n)))})</span>
            <span className="flex items-center gap-2 font-semibold">{fmtBRL(v)}
              <button className="text-rose-500" aria-label="Remover ajuste" onClick={() => { const a = { ...data.ajustesSaldo }; delete a[Number(n)]; onChange({ ...data, ajustesSaldo: a }) }}>✕</button>
            </span>
          </div>
        ))}
      </Card>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Tabela mês a mês</h2>
          <span className="text-[11px] text-slate-500">{visao === 'real' ? 'Aportes digitados = confirmados' : 'Aportes digitados = planejados'}</span>
        </div>
        <ScheduleTable atual={atual} base={base} status={status} inlineExtra={inlineExtra} tone={visao === 'real' ? 'real' : 'sim'} onEditExtra={editExtra} onTR={setTrMes} />
      </section>

      <Button variant="secondary" className="w-full" onClick={() => setMenu(true)}>⬇ Exportar Backup / Planilha (CSV/JSON)</Button>

      <Sheet open={!!sheet} onClose={() => setSheet(null)} title={sheet?.editando ? 'Editar lançamento' : 'Simular / Lançar Amortização Extra'}>
        {sheet && <AporteSheetBody data={data} visao={visao} mesPadrao={sheet.mes ?? pagas + 1} editando={sheet.editando} onSave={salvarAporte} onDelete={removerAporte} />}
      </Sheet>

      <Sheet open={trMes !== null} onClose={() => setTrMes(null)} title="Ajuste de Saldo Real (TR)">
        {trMes !== null && <TrBody data={data} mes={trMes} previsto={atual.linhas.find((l) => l.n === trMes)?.saldoInicial} max={atual.linhas.length}
          onSave={(n, v) => { const a = { ...data.ajustesSaldo }; if (v && v > 0) a[n] = v; else delete a[n]; onChange({ ...data, ajustesSaldo: a }); setTrMes(null) }} />}
      </Sheet>

      <Sheet open={menu} onClose={() => setMenu(false)} title="Menu">
        <div className="space-y-2 pb-2">
          <Button variant="secondary" className="w-full" onClick={() => exportarCSV(c.nome, atual, base, status)}>⬇ Exportar planilha (CSV) — visão {visao === 'real' ? 'real' : 'simulação'}</Button>
          <Button variant="secondary" className="w-full" onClick={() => exportarJSON(store)}>⬇ Exportar backup completo (JSON)</Button>
          <Button variant="secondary" className="w-full" onClick={() => { setMenu(false); onEditContrato() }}>✎ Editar dados do contrato</Button>
          <Card className="space-y-2">
            <Field label="Parcelas já pagas" hint="Por padrão, calculado pela data de vencimento. Ajuste se necessário.">
              <div className="flex gap-2">
                <NumberInput className="flex-1" decimals={0} value={data.parcelasPagas ?? pagas} onChange={(v) => onChange({ ...data, parcelasPagas: v === undefined ? undefined : Math.max(0, Math.min(c.prazoTotal, Math.round(v))) })} />
                <Button variant="ghost" onClick={() => onChange({ ...data, parcelasPagas: undefined })}>Auto</Button>
              </div>
            </Field>
          </Card>
          <Button variant="secondary" className="w-full" onClick={() => { setMenu(false); onNovo() }}>+ Novo contrato / Importar PDF / Restaurar</Button>
          <Button variant="danger" className="w-full" onClick={() => { if (confirm(`Excluir o contrato "${c.nome}" e todos os seus lançamentos?`)) { setMenu(false); onExcluir() } }}>Excluir contrato</Button>
          <p className="pt-2 text-center text-[11px] text-slate-400">Dados salvos somente neste dispositivo. Faça backup periodicamente.</p>
        </div>
      </Sheet>
    </div>
  )
}

function Kpi({ label, valor, sub, destaque, tone, className = '' }: { label: string; valor: string; sub?: string; destaque?: boolean; tone?: 'emerald'; className?: string }) {
  return (
    <Card className={`!p-3 ${destaque ? '!bg-slate-900 text-white !ring-0' : tone === 'emerald' ? '!bg-emerald-50 !ring-emerald-200' : ''} ${className}`}>
      <div className={`text-[11px] font-medium ${destaque ? 'text-slate-300' : tone === 'emerald' ? 'text-emerald-700' : 'text-slate-500'}`}>{label}</div>
      <div className={`mt-0.5 text-[17px] leading-tight font-extrabold tabular-nums ${destaque ? 'text-white' : tone === 'emerald' ? 'text-emerald-800' : 'text-slate-900'}`}>{valor}</div>
      {sub && <div className={`mt-0.5 text-[11px] ${destaque ? 'text-slate-400' : 'text-slate-500'}`}>{sub}</div>}
    </Card>
  )
}

function Progress({ label, pct, color }: { label: string; pct: number; color: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs"><span className="font-medium text-slate-600">{label}</span><span className="font-bold text-slate-900">{fmtPct(pct, 1)}</span></div>
      <div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${Math.min(100, pct)}%` }} /></div>
    </div>
  )
}

function TrBody({ data, mes, previsto, max, onSave }: { data: ContratoData; mes: number; previsto?: number; max: number; onSave: (n: number, v: number | undefined) => void }) {
  const [n, setN] = useState(mes)
  const [v, setV] = useState<number | undefined>(data.ajustesSaldo[mes] ?? previsto)
  return (
    <div className="space-y-4 pb-2">
      <Field label="Parcela de referência" hint="Saldo devedor antes do pagamento desta parcela">
        <select className={inputCls} value={n} onChange={(e) => { const k = Number(e.target.value); setN(k); setV(data.ajustesSaldo[k]) }}>
          {Array.from({ length: max }, (_, i) => i + 1).map((k) => <option key={k} value={k}>Parcela {k} – {fmtDate(vencimento(data.contrato, k))}</option>)}
        </select>
      </Field>
      <Field label="Saldo devedor real (app da Caixa)" hint={previsto !== undefined && n === mes ? `Saldo calculado sem TR: ${fmtBRL(previsto)}` : undefined}>
        <NumberInput prefix="R$" value={v} onChange={setV} autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="danger" onClick={() => onSave(n, undefined)}>Remover ajuste</Button>
        <Button onClick={() => onSave(n, v)}>Salvar e recalcular</Button>
      </div>
    </div>
  )
}

function MetaCard({ data, visao, mesInicio, onCriar }: { data: ContratoData; visao: Visao; mesInicio: number; onCriar: (a: Aporte) => void }) {
  const [anos, setAnos] = useState<number | undefined>(5)
  const [res, setRes] = useState<{ valor?: number; alvo: number } | null>(null)
  const calcular = () => {
    if (!anos || anos <= 0) return
    const alvo = Math.min(data.contrato.prazoTotal, mesInicio - 1 + Math.round(anos * 12))
    setRes({ valor: aporteParaMeta(data, visao, mesInicio, alvo), alvo })
  }
  return (
    <Card className="space-y-3">
      <div>
        <h2 className="text-sm font-bold text-slate-900">Meta de quitação</h2>
        <p className="text-[11px] text-slate-500">Quanto aportar por mês (reduzindo prazo) para quitar em X anos a partir do mês {mesInicio}.</p>
      </div>
      <div className="flex items-end gap-2">
        <Field label="Quitar em (anos)"><NumberInput decimals={1} value={anos} onChange={setAnos} /></Field>
        <Button className="mb-0" onClick={calcular}>Calcular</Button>
      </div>
      {res && (
        res.valor === undefined ? <p className="text-sm text-rose-600">Meta inviável.</p>
          : res.valor === 0 ? <p className="text-sm text-emerald-700">Você já quita dentro dessa meta!</p>
            : (
              <div className="space-y-2 rounded-xl bg-violet-50 p-3 text-sm text-violet-900">
                <div>Aporte mensal necessário: <b>{fmtBRL(res.valor)}</b> (quitação até {fmtDate(vencimento(data.contrato, res.alvo))}).</div>
                <Button variant="secondary" className="w-full !bg-white" onClick={() => onCriar({ id: uid(), tipo: 'planejado', ativo: true, mesInicio, valor: res.valor!, modalidade: 'prazo', recorrencia: 'mensal', descricao: `Meta: quitar em ${anos} anos`, criadoEm: new Date().toISOString() })}>
                  Salvar como Cenário Planejado
                </Button>
              </div>
            )
      )}
    </Card>
  )
}
