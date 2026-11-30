import { useMemo, useState } from 'react'
import { analisar, calcularImpacto, dicaParcelas } from '../lib/engine'
import { fmtBRL, fmtDate, fmtMesAno, fmtPrazo, uid } from '../lib/format'
import type { Aporte, ContratoData, Modalidade, Recorrencia, TipoAporte, Visao } from '../lib/types'
import { Button, Card, Field, NumberInput, Segmented, inputCls } from './ui'

const RECORRENCIAS: { value: Recorrencia; label: string; desc: string }[] = [
  { value: 'unico', label: 'Aporte Único (Avulso)', desc: 'Um aporte no mês escolhido (PLR, 13º, férias…)' },
  { value: 'mensal', label: 'Recorrente Mensal (Valor Fixo)', desc: 'O mesmo valor todo mês a partir do mês escolhido' },
  { value: 'anual', label: 'Recorrente Anual', desc: 'Repete a cada 12 meses (ex.: 13º todo dezembro)' },
  { value: 'bolaDeNeve', label: 'Bola de Neve Reversa', desc: 'Aporta todo mês a diferença entre seu teto orçamentário e a parcela do mês' },
]

export function AporteSheetBody({ data, visao, mesPadrao, editando, onSave, onDelete }: {
  data: ContratoData
  visao: Visao
  mesPadrao: number
  editando?: Aporte
  onSave: (a: Aporte) => void
  onDelete?: (a: Aporte) => void
}) {
  const [mes, setMes] = useState(editando?.mesInicio ?? mesPadrao)
  const [mesFim, setMesFim] = useState<number | undefined>(editando?.mesFim)
  const [valor, setValor] = useState<number | undefined>(editando?.valor ?? 5000)
  const [teto, setTeto] = useState<number | undefined>(editando?.teto)
  const [modalidade, setModalidade] = useState<Modalidade>(editando?.modalidade ?? 'prazo')
  const [recorrencia, setRecorrencia] = useState<Recorrencia>(editando?.recorrencia ?? 'unico')
  const [descricao, setDescricao] = useState(editando?.descricao ?? '')
  const [id] = useState(() => editando?.id ?? uid())
  const [criadoEm] = useState(() => editando?.criadoEm ?? new Date().toISOString())

  const semEste = useMemo<ContratoData>(() => ({ ...data, aportes: data.aportes.filter((a) => a.id !== editando?.id) }), [data, editando])
  const visaoCalc: Visao = editando?.tipo === 'planejado' ? 'simulacao' : visao

  const aporte: Aporte = {
    id, tipo: editando?.tipo ?? 'planejado', ativo: true, mesInicio: mes,
    mesFim: recorrencia === 'mensal' || recorrencia === 'anual' || recorrencia === 'bolaDeNeve' ? mesFim : undefined,
    valor: recorrencia === 'bolaDeNeve' ? 0 : valor ?? 0, teto: recorrencia === 'bolaDeNeve' ? teto : undefined,
    modalidade, recorrencia, descricao: descricao || undefined, criadoEm,
  }
  const valido = recorrencia === 'bolaDeNeve' ? (teto ?? 0) > 0 : (valor ?? 0) > 0

  const { antes, depois } = useMemo(() => {
    const a = analisar(semEste, visaoCalc)
    const d = valido ? analisar(semEste, visaoCalc, [aporte]) : a
    return { antes: a.atual, depois: d.atual }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [semEste, visaoCalc, valido, JSON.stringify(aporte)])

  const imp = calcularImpacto(antes, depois, mes)
  const la = antes.linhas.find((l) => l.n === mes)
  const ld = depois.linhas.find((l) => l.n === mes)
  const valorNoMes = ld?.extras.find((e) => e.aporteId === aporte.id)?.valor ?? 0
  const dica = la && modalidade === 'prazo' ? dicaParcelas(data.contrato, la.saldoFinal, la.prazoRestante, valorNoMes) : undefined

  const salvar = (tipo: TipoAporte) => onSave({ ...aporte, tipo })

  return (
    <div className="space-y-4">
      <Field label="Mês / data do aporte">
        <select className={inputCls} value={mes} onChange={(e) => setMes(Number(e.target.value))}>
          {antes.linhas.map((l) => (
            <option key={l.n} value={l.n}>Mês {l.n} – {fmtMesAno(l.vencimento)} ({fmtDate(l.vencimento)})</option>
          ))}
        </select>
      </Field>

      <Field label="Recorrência">
        <div className="space-y-2">
          {RECORRENCIAS.map((r) => (
            <button key={r.value} type="button" onClick={() => setRecorrencia(r.value)}
              className={`w-full rounded-xl border p-3 text-left transition ${recorrencia === r.value ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/20' : 'border-slate-200 bg-white'}`}>
              <div className="text-sm font-semibold text-slate-900">{r.label}</div>
              <div className="text-[11px] text-slate-500">{r.desc}</div>
            </button>
          ))}
        </div>
      </Field>

      {recorrencia === 'bolaDeNeve' ? (
        <Field label="Teto orçamentário mensal (parcela + aporte)" hint={la ? `Parcela do mês ${mes}: ${fmtBRL(la.parcela)} → aporte inicial de ${fmtBRL(Math.max(0, (teto ?? 0) - la.parcela))}` : undefined}>
          <NumberInput prefix="R$" value={teto} onChange={setTeto} autoFocus />
        </Field>
      ) : (
        <Field label={recorrencia === 'unico' ? 'Valor do aporte extra' : 'Valor do aporte por ocorrência'}>
          <NumberInput prefix="R$" value={valor} onChange={setValor} autoFocus />
        </Field>
      )}

      {recorrencia !== 'unico' && (
        <Field label="Até o mês (opcional)" hint="Deixe em branco para manter até a quitação">
          <select className={inputCls} value={mesFim ?? ''} onChange={(e) => setMesFim(e.target.value ? Number(e.target.value) : undefined)}>
            <option value="">Até quitar</option>
            {antes.linhas.filter((l) => l.n >= mes).map((l) => <option key={l.n} value={l.n}>Mês {l.n} – {fmtMesAno(l.vencimento)}</option>)}
          </select>
        </Field>
      )}

      <Field label="Modalidade">
        <Segmented value={modalidade} onChange={setModalidade} options={[
          { value: 'prazo', label: 'Reduzir Prazo ★' },
          { value: 'prestacao', label: 'Reduzir Prestação' },
        ]} />
      </Field>

      <Field label="Descrição (opcional)">
        <input className={inputCls} placeholder="Ex.: PLR 2027, 13º, sobra mensal" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      </Field>

      {dica && valorNoMes > 0 && (
        <Card className="space-y-1 border-l-4 border-sky-400 !bg-sky-50 text-sm text-sky-900">
          <div className="font-bold">Parcelas inteiras abatidas no mês {mes}</div>
          <div>
            {fmtBRL(valorNoMes)} elimina <b>{dica.eliminadas} parcela{dica.eliminadas === 1 ? '' : 's'}</b> (cota de amortização ≈ {fmtBRL(dica.cota)}).
          </div>
          {dica.faltaParaMais > 0 && (
            <div><b>+</b> Com mais <b>{fmtBRL(dica.faltaParaMais)}</b> (total {fmtBRL(dica.valorParaMais)}) você elimina <b>{dica.eliminadas + 1}</b> parcelas.</div>
          )}
          {dica.eliminadas > 0 && dica.sobra > 0.01 && (
            <div><b>−</b> Com <b>{fmtBRL(dica.sobra)}</b> a menos (total {fmtBRL(dica.valorExato)}) você ainda elimina {dica.eliminadas} parcela{dica.eliminadas === 1 ? '' : 's'}; a sobra só reduz o saldo.</div>
          )}
          {dica.eliminadas === 0 && <div>O valor não cobre uma parcela inteira: ele reduz o saldo e a cota das próximas parcelas.</div>}
        </Card>
      )}

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Impacto Imediato</h3>
          <span className="text-[11px] text-slate-500">Antes → Depois</span>
        </div>
        <Row label="Saldo devedor após o mês" antes={fmtBRL(imp.saldoAntes)} depois={fmtBRL(imp.saldoDepois)} />
        <Row label="Prazo total" antes={fmtPrazo(antes.linhas.length)} depois={fmtPrazo(depois.linhas.length)} />
        <Row label="Data de quitação" antes={imp.quitacaoAntes ? fmtDate(imp.quitacaoAntes) : '-'} depois={imp.quitacaoDepois ? fmtDate(imp.quitacaoDepois) : '-'} />
        <Row label={`Prestação do mês ${mes + 1}`} antes={imp.proximaAntes !== undefined ? fmtBRL(imp.proximaAntes) : '-'} depois={imp.proximaDepois ? fmtBRL(imp.proximaDepois) : 'Quitado'} />
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="rounded-xl bg-emerald-50 p-3">
            <div className="text-[11px] font-medium text-emerald-700">Meses abatidos</div>
            <div className="text-lg font-extrabold text-emerald-800">{imp.mesesAbatidos}</div>
            <div className="text-[11px] text-emerald-700">{fmtPrazo(Math.max(0, imp.mesesAbatidos))}</div>
          </div>
          <div className="rounded-xl bg-emerald-50 p-3">
            <div className="text-[11px] font-medium text-emerald-700">Economia total bruta</div>
            <div className="text-lg font-extrabold text-emerald-800">{fmtBRL(imp.economiaBruta)}</div>
            <div className="text-[11px] text-emerald-700">Juros {fmtBRL(imp.economiaJuros)} · Seguros/taxas {fmtBRL(imp.economiaSeguros)}</div>
          </div>
        </div>
        {imp.totalAportado > 0 && imp.economiaBruta > 0 && (
          <p className="text-[11px] text-slate-500">Total aportado: {fmtBRL(imp.totalAportado)} · cada R$ 1 aportado economiza {fmtBRL(imp.economiaBruta / imp.totalAportado)}.</p>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-2 pb-2">
        <Button disabled={!valido} onClick={() => salvar('confirmado')}>Salvar como Aporte Confirmado</Button>
        <Button disabled={!valido} variant="secondary" onClick={() => salvar('planejado')}>Salvar como Cenário Planejado</Button>
        {editando && onDelete && <Button variant="danger" onClick={() => onDelete(editando)}>Excluir lançamento</Button>}
      </div>
    </div>
  )
}

function Row({ label, antes, depois }: { label: string; antes: string; depois: string }) {
  const mudou = antes !== depois
  return (
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 text-sm last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="text-right">
        <span className={mudou ? 'text-slate-400 line-through' : 'text-slate-700'}>{antes}</span>
        {mudou && <span className="ml-2 font-bold text-emerald-700">{depois}</span>}
      </span>
    </div>
  )
}
