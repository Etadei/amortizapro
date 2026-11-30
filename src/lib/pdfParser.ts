import { brDateToIso, parseBRNumber } from './format'
import { nominalDaEfetiva } from './engine'
import type { MipFaixa, Sistema } from './types'

export interface DadosExtraidos {
  valorFinanciamento?: number
  prazoTotal?: number
  sistema?: Sistema
  taxaNominalAnual?: number
  taxaNominalExibida?: number
  taxaEfetivaAnual?: number
  cet?: number
  data1aPrestacao?: string
  taxaAdm?: number
  seguroDFI?: number
  mipFaixas: MipFaixa[]
  dataNascimento?: string
  valorImovel?: number
  linhasPlanilha: number
  avisos: string[]
}

const MONEY = 'R\\$\\s*([\\d.]+,\\d{2})'
const PCT = '([\\d.]+,\\d+)\\s*%'

function first(text: string, patterns: RegExp[]): string | undefined {
  for (const p of patterns) {
    const m = text.match(p)
    if (m) return m[1]
  }
  return undefined
}

const money = (text: string, labels: string[]) =>
  parseBRNumber(first(text, labels.map((l) => new RegExp(`${l}[^\\n\\dR]{0,40}\\n?\\s*${MONEY}`, 'i'))) ?? '')

const pct = (text: string, labels: string[]) =>
  parseBRNumber(first(text, labels.map((l) => new RegExp(`${l}[^\\n\\d]{0,40}\\n?\\s*${PCT}`, 'i'))) ?? '')

interface LinhaPlanilha {
  n: number
  vencimento: string
  prestacao: number
  mip: number
  dfi: number
  adm: number
  saldo: number
}

export function parsePlanilha(text: string): LinhaPlanilha[] {
  const re = new RegExp(
    `N[úu]mero\\s+(\\d+)\\s+Vencimento\\s+(\\d{2}/\\d{2}/\\d{4})\\s+Presta[çc][ãa]o\\s+${MONEY}\\s+MIP\\s+${MONEY}\\s+DFI(?:/DFC)?\\s+${MONEY}` +
      `(?:\\s+Seguros(?:/FGHAB)?\\s+${MONEY})?\\s+Taxa\\s+(?:de\\s+)?administra[çc][ãa]o\\s+${MONEY}\\s+Encargo\\s+${MONEY}\\s+Saldo\\s+devedor\\s+${MONEY}`,
    'gi',
  )
  const out: LinhaPlanilha[] = []
  for (const m of text.matchAll(re)) {
    out.push({
      n: Number(m[1]),
      vencimento: m[2],
      prestacao: parseBRNumber(m[3]),
      mip: parseBRNumber(m[4]),
      dfi: parseBRNumber(m[5]),
      adm: parseBRNumber(m[7]),
      saldo: parseBRNumber(m[9]),
    })
  }
  return out
}

/** Curva do MIP: taxa = MIP / saldo devedor após a amortização; nova faixa quando a taxa muda > 1,5%. */
export function curvaMip(linhas: LinhaPlanilha[]): MipFaixa[] {
  const faixas: MipFaixa[] = []
  for (const l of linhas) {
    if (l.saldo < 1000 || l.mip <= 0) continue
    const taxa = l.mip / l.saldo
    const ult = faixas.at(-1)
    if (!ult || Math.abs(taxa - ult.taxa) / ult.taxa > 0.015) {
      faixas.push({ aPartirDaParcela: l.n, taxa: Math.round(taxa * 1e7) / 1e7 })
    }
  }
  return faixas
}

export function parseCaixaText(raw: string): DadosExtraidos {
  const text = raw.replace(/\r/g, '').replace(/[ \t]+/g, ' ')
  const avisos: string[] = []
  const planilha = parsePlanilha(text)

  const valorFinanciamento = money(text, ['Valor de financiamento', 'Valor do financiamento', 'Valor financiado', 'Valor da d[íi]vida'])
  const prazoStr = first(text, [
    /Prazo escolhido\s*\n?\s*(\d{2,3})\s*meses/i,
    /Prazo (?:de amortiza[çc][ãa]o|total|do financiamento)[^\n\d]{0,30}\n?\s*(\d{2,3})/i,
    /(\d{2,3})\s*meses/i,
  ])
  let sistema: Sistema | undefined
  const sis = first(text, [/Amortiza[çc][ãa]o\/Indexador\s*\n?\s*(SAC|PRICE|SACRE)/i, /Sistema de amortiza[çc][ãa]o[^\n]{0,20}\n?\s*(SAC|PRICE|Tabela Price)/i, /\b(SAC|PRICE)\b/i])
  if (sis) sistema = /price/i.test(sis) ? 'PRICE' : 'SAC'

  const nominal = pct(text, ['Juros nominais', 'Taxa (?:de juros )?nominal(?: anual)?', 'Nominal'])
  const efetiva = pct(text, ['Juros efetivos', 'Taxa (?:de juros )?efetiva(?: anual)?', 'Efetiva'])
  const cet = pct(text, ['CET', 'Custo Efetivo Total(?: - CET)?'])

  let data1a = planilha[0]?.vencimento ? brDateToIso(planilha[0].vencimento) : undefined
  if (!data1a) {
    const d = first(text, [/(?:Data|Vencimento) d[ao] (?:1[ªa°º]|primeira) presta[çc][ãa]o[^\n\d]{0,20}\n?\s*(\d{2}\/\d{2}\/\d{4})/i])
    if (d) data1a = brDateToIso(d)
  }

  const admPlanilha = planilha.find((l) => l.adm > 0)?.adm
  const taxaAdm = admPlanilha ?? money(text, ['Taxa de administra[çc][ãa]o', 'Tarifa de administra[çc][ãa]o'])

  const dfiPlanilha = planilha.find((l) => l.dfi > 0)?.dfi
  let seguroDFI = dfiPlanilha ?? money(text, ['Seguro DFI\\*?', 'DFI'])
  if (dfiPlanilha && money(text, ['Seguro DFI\\*?']) === 0) avisos.push('Seguro DFI: a composição da 1ª prestação mostra R$ 0,00, mas a planilha aplica o valor fixo usado aqui.')

  let mipFaixas = curvaMip(planilha)
  if (!mipFaixas.length) {
    const mip1 = money(text, ['Seguro MIP\\*?', 'MIP'])
    if (mip1 > 0 && valorFinanciamento > 0) {
      mipFaixas = [{ aPartirDaParcela: 1, taxa: Math.round((mip1 / valorFinanciamento) * 1e7) / 1e7 }]
      avisos.push('Curva do MIP não encontrada; usamos taxa única estimada pela 1ª prestação. Ajuste as faixas por idade se necessário.')
    }
  }

  // A taxa nominal exibida costuma vir arredondada (ex.: 10,65%); usamos o equivalente exato da efetiva.
  let taxaNominalAnual = Number.isFinite(nominal) ? nominal : undefined
  if (Number.isFinite(efetiva)) {
    const exata = nominalDaEfetiva(efetiva)
    if (taxaNominalAnual === undefined || Math.abs(exata - taxaNominalAnual) < 0.01) {
      if (taxaNominalAnual !== undefined && Math.abs(exata - taxaNominalAnual) > 0.00005)
        avisos.push(`Taxa nominal ajustada de ${taxaNominalAnual.toFixed(2).replace('.', ',')}% para ${exata.toFixed(4).replace('.', ',')}% (equivalente exato à efetiva), igual ao cálculo da Caixa.`)
      taxaNominalAnual = Math.round(exata * 1e4) / 1e4
    }
  }

  if (!Number.isFinite(seguroDFI)) seguroDFI = NaN
  const nasc = first(text, [/Nascimento\s*\n?\s*(\d{2}\/\d{2}\/\d{4})/i, /Data de nascimento[^\n\d]{0,10}\n?\s*(\d{2}\/\d{2}\/\d{4})/i])
  const valorImovel = money(text, ['Valor do im[óo]vel', 'Valor de avalia[çc][ãa]o'])

  const num = (v: number) => (Number.isFinite(v) ? v : undefined)
  return {
    valorFinanciamento: num(valorFinanciamento),
    prazoTotal: prazoStr ? Number(prazoStr) : planilha.at(-1)?.n,
    sistema,
    taxaNominalAnual,
    taxaNominalExibida: num(nominal),
    taxaEfetivaAnual: num(efetiva),
    cet: num(cet),
    data1aPrestacao: data1a,
    taxaAdm: num(taxaAdm),
    seguroDFI: num(seguroDFI),
    mipFaixas,
    dataNascimento: nasc ? brDateToIso(nasc) : undefined,
    valorImovel: num(valorImovel),
    linhasPlanilha: planilha.length,
    avisos,
  }
}

export async function extrairTextoPdf(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const linhas: string[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const tc = await page.getTextContent()
    let linha = ''
    for (const it of tc.items) {
      if (!('str' in it)) continue
      linha += it.str
      if (it.hasEOL) { linhas.push(linha); linha = '' }
    }
    if (linha) linhas.push(linha)
  }
  return linhas.join('\n')
}
