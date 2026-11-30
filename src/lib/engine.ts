import { addMonths, round2 } from './format'
import type { Aporte, Contrato, ContratoData, Modalidade, Sistema, Visao } from './types'

export interface ExtraAplicado {
  aporteId: string
  valor: number
  modalidade: Modalidade
  tipo: Aporte['tipo']
}

export interface Linha {
  n: number
  vencimento: Date
  saldoInicial: number
  amortizacao: number
  juros: number
  mip: number
  dfi: number
  adm: number
  seguros: number
  parcela: number
  extra: number
  extras: ExtraAplicado[]
  saldoFinal: number
  /** prazo restante (em parcelas) após esta parcela e seus aportes */
  prazoRestante: number
  /** parcelas eliminadas pelos aportes deste mês */
  eliminadas: number
  /** cota de amortização de referência do mês seguinte, antes do aporte */
  cotaReferencia: number
  ajusteTR?: number
}

export interface Cronograma {
  linhas: Linha[]
  fatoresTR: Record<number, number>
  totalJuros: number
  totalSeguros: number
  totalPago: number
  totalExtra: number
}

export function taxaMensal(c: Contrato): number {
  return c.taxaNominalAnual / 100 / 12
}

export function nominalDaEfetiva(efetivaPct: number): number {
  return 12 * (Math.pow(1 + efetivaPct / 100, 1 / 12) - 1) * 100
}

export function efetivaDaNominal(nominalPct: number): number {
  return (Math.pow(1 + nominalPct / 100 / 12, 12) - 1) * 100
}

export function taxaMip(c: Contrato, n: number): number {
  let t = 0
  for (const f of [...c.mipFaixas].sort((a, b) => a.aPartirDaParcela - b.aPartirDaParcela)) {
    if (n >= f.aPartirDaParcela) t = f.taxa
  }
  return t
}

export const vencimento = (c: Contrato, n: number) => addMonths(c.data1aPrestacao, n - 1)

function pmt(S: number, i: number, R: number) {
  if (R <= 0) return S
  if (i === 0) return S / R
  return (S * i) / (1 - Math.pow(1 + i, -R))
}

/** Prazo restante após um aporte em "Reduzir Prazo", mantendo a cota (SAC) ou a prestação (Price). */
export function novoPrazo(sistema: Sistema, saldoAntes: number, prazoAntes: number, saldoDepois: number, i: number): number {
  if (saldoDepois <= 0.005) return 0
  if (prazoAntes <= 0) return 0
  if (sistema === 'SAC') {
    const cota = saldoAntes / prazoAntes
    return Math.max(1, Math.min(prazoAntes, Math.ceil(saldoDepois / cota - 1e-9)))
  }
  const p = pmt(saldoAntes, i, prazoAntes)
  if (i === 0) return Math.max(1, Math.ceil(saldoDepois / p - 1e-9))
  const x = 1 - (saldoDepois * i) / p
  if (x <= 0) return prazoAntes
  return Math.max(1, Math.min(prazoAntes, Math.ceil(-Math.log(x) / Math.log(1 + i) - 1e-9)))
}

export function valorAporteNoMes(a: Aporte, n: number, parcela: number): number {
  if (!a.ativo || n < a.mesInicio) return 0
  if (a.mesFim && n > a.mesFim) return 0
  switch (a.recorrencia) {
    case 'unico':
      return n === a.mesInicio ? a.valor : 0
    case 'mensal':
      return a.valor
    case 'anual':
      return (n - a.mesInicio) % 12 === 0 ? a.valor : 0
    case 'bolaDeNeve':
      return Math.max(0, round2((a.teto ?? 0) - parcela))
  }
}

export interface OpcoesCronograma {
  ajustes?: Record<number, number>
  /** aplica fatores proporcionais de TR (para a curva sem aportes) */
  fatores?: Record<number, number>
}

export function gerarCronograma(c: Contrato, aportes: Aporte[], opts: OpcoesCronograma = {}): Cronograma {
  const i = taxaMensal(c)
  const linhas: Linha[] = []
  const fatoresTR: Record<number, number> = {}
  let S = round2(c.valorFinanciamento)
  let R = c.prazoTotal
  let totalJuros = 0, totalSeguros = 0, totalPago = 0, totalExtra = 0
  const ativos = aportes.filter((a) => a.ativo && a.valor >= 0)

  for (let n = 1; n <= c.prazoTotal && S > 0.005 && R > 0; n++) {
    let ajusteTR: number | undefined
    const aj = opts.ajustes?.[n]
    if (aj !== undefined && aj > 0) {
      fatoresTR[n] = aj / S
      S = round2(aj)
      ajusteTR = aj
    } else if (opts.fatores?.[n]) {
      S = round2(S * opts.fatores[n])
    }
    const saldoInicial = S
    const juros = round2(S * i)
    let amortizacao = R <= 1 ? S : c.sistema === 'SAC' ? round2(S / R) : round2(pmt(S, i, R) - S * i)
    amortizacao = Math.min(amortizacao, S)
    const saldoAposAmort = round2(S - amortizacao)
    const mip = round2(taxaMip(c, n) * saldoAposAmort)
    const dfi = saldoAposAmort > 0.005 ? c.seguroDFI : 0
    const adm = c.taxaAdm
    const seguros = round2(mip + dfi + adm)
    const parcela = round2(amortizacao + juros + seguros)

    let Rapos = R - 1
    let saldo = saldoAposAmort
    const cotaReferencia = Rapos > 0 ? (c.sistema === 'SAC' ? saldo / Rapos : pmt(saldo, i, Rapos) - saldo * i) : 0
    const extras: ExtraAplicado[] = []
    // "Reduzir prazo" primeiro, depois "Reduzir prestação"
    const ordenados = [...ativos].sort((a, b) => (a.modalidade === b.modalidade ? 0 : a.modalidade === 'prazo' ? -1 : 1))
    for (const a of ordenados) {
      if (saldo <= 0.005) break
      let v = valorAporteNoMes(a, n, parcela)
      if (v <= 0) continue
      v = round2(Math.min(v, saldo))
      const depois = round2(saldo - v)
      if (a.modalidade === 'prazo') Rapos = novoPrazo(c.sistema, saldo, Rapos, depois, i)
      saldo = depois
      extras.push({ aporteId: a.id, valor: v, modalidade: a.modalidade, tipo: a.tipo })
    }
    if (saldo <= 0.005) { saldo = 0; Rapos = 0 }
    const extra = round2(extras.reduce((s, e) => s + e.valor, 0))

    totalJuros += juros
    totalSeguros += seguros
    totalPago += parcela
    totalExtra += extra

    linhas.push({
      n, vencimento: vencimento(c, n), saldoInicial, amortizacao, juros, mip, dfi, adm, seguros, parcela,
      extra, extras, saldoFinal: saldo, prazoRestante: Rapos, eliminadas: R - 1 - Rapos, cotaReferencia, ajusteTR,
    })
    S = saldo
    R = Rapos
  }
  return { linhas, fatoresTR, totalJuros: round2(totalJuros), totalSeguros: round2(totalSeguros), totalPago: round2(totalPago), totalExtra: round2(totalExtra) }
}

export function aportesDaVisao(d: ContratoData, visao: Visao): Aporte[] {
  return d.aportes.filter((a) => a.ativo && (a.tipo === 'confirmado' || visao === 'simulacao'))
}

export interface Analise {
  base: Cronograma
  real: Cronograma
  atual: Cronograma
}

export function analisar(d: ContratoData, visao: Visao, extra: Aporte[] = []): Analise {
  const real = gerarCronograma(d.contrato, aportesDaVisao(d, 'real'), { ajustes: d.ajustesSaldo })
  const base = gerarCronograma(d.contrato, [], { fatores: real.fatoresTR })
  const atual = visao === 'real' && extra.length === 0
    ? real
    : gerarCronograma(d.contrato, [...aportesDaVisao(d, visao), ...extra], { ajustes: d.ajustesSaldo })
  return { base, real, atual }
}

export function custoNaoAmortizacao(cr: Cronograma) {
  return round2(cr.totalJuros + cr.totalSeguros)
}

export interface Impacto {
  saldoAntes: number
  saldoDepois: number
  mesesAbatidos: number
  quitacaoAntes?: Date
  quitacaoDepois?: Date
  economiaBruta: number
  economiaJuros: number
  economiaSeguros: number
  proximaAntes?: number
  proximaDepois?: number
  totalAportado: number
}

export function calcularImpacto(antes: Cronograma, depois: Cronograma, mes: number): Impacto {
  const la = antes.linhas.find((l) => l.n === mes)
  const ld = depois.linhas.find((l) => l.n === mes)
  const pa = antes.linhas.find((l) => l.n === mes + 1)
  const pd = depois.linhas.find((l) => l.n === mes + 1)
  return {
    saldoAntes: la?.saldoFinal ?? 0,
    saldoDepois: ld?.saldoFinal ?? 0,
    mesesAbatidos: antes.linhas.length - depois.linhas.length,
    quitacaoAntes: antes.linhas.at(-1)?.vencimento,
    quitacaoDepois: depois.linhas.at(-1)?.vencimento,
    economiaBruta: round2(custoNaoAmortizacao(antes) - custoNaoAmortizacao(depois)),
    economiaJuros: round2(antes.totalJuros - depois.totalJuros),
    economiaSeguros: round2(antes.totalSeguros - depois.totalSeguros),
    proximaAntes: pa?.parcela,
    proximaDepois: pd?.parcela ?? 0,
    totalAportado: round2(depois.totalExtra - antes.totalExtra),
  }
}

export interface DicaParcelas {
  cota: number
  eliminadas: number
  /** valor adicional para eliminar mais uma parcela */
  faltaParaMais: number
  valorParaMais: number
  /** valor que sobra além das parcelas inteiras (só reduz saldo) */
  sobra: number
  valorExato: number
}

/** Quantas parcelas inteiras um aporte "reduzir prazo" elimina e quanto falta/sobra para a próxima. */
export function dicaParcelas(c: Contrato, saldoAposAmort: number, prazoApos: number, valor: number): DicaParcelas | undefined {
  if (prazoApos <= 0 || saldoAposAmort <= 0 || valor <= 0) return undefined
  const i = taxaMensal(c)
  const elim = (v: number) => prazoApos - novoPrazo(c.sistema, saldoAposAmort, prazoApos, round2(saldoAposAmort - Math.min(v, saldoAposAmort)), i)
  const k = elim(valor)
  const limiar = (alvo: number) => {
    let lo = 0, hi = saldoAposAmort
    for (let it = 0; it < 60; it++) {
      const mid = (lo + hi) / 2
      if (elim(mid) >= alvo) hi = mid
      else lo = mid
    }
    return Math.ceil(hi * 100) / 100
  }
  const valorExato = k > 0 ? limiar(k) : 0
  const valorParaMais = k < prazoApos ? limiar(k + 1) : valor
  return {
    cota: c.sistema === 'SAC' ? saldoAposAmort / prazoApos : valorParaMais - valorExato,
    eliminadas: k,
    faltaParaMais: round2(Math.max(0, valorParaMais - valor)),
    valorParaMais,
    sobra: round2(Math.max(0, valor - valorExato)),
    valorExato,
  }
}

/** Aporte mensal fixo necessário (a partir do mês informado) para quitar até o mês alvo. */
export function aporteParaMeta(d: ContratoData, visao: Visao, mesInicio: number, mesAlvo: number): number | undefined {
  const mk = (v: number): Aporte => ({ id: '__meta', tipo: 'planejado', ativo: true, mesInicio, valor: v, modalidade: 'prazo', recorrencia: 'mensal', criadoEm: '' })
  const fim = (v: number) => analisar(d, visao, [mk(v)]).atual.linhas.length
  if (fim(0) <= mesAlvo) return 0
  let lo = 0, hi = d.contrato.valorFinanciamento
  if (fim(hi) > mesAlvo) return undefined
  for (let it = 0; it < 50; it++) {
    const mid = (lo + hi) / 2
    if (fim(mid) <= mesAlvo) hi = mid
    else lo = mid
  }
  return Math.ceil(hi)
}

export function parcelasPagas(d: ContratoData, hoje = new Date()): number {
  if (d.parcelasPagas !== undefined) return d.parcelasPagas
  let n = 0
  const h = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  while (n < d.contrato.prazoTotal && vencimento(d.contrato, n + 1) <= h) n++
  return n
}
