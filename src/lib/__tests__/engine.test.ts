import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import { analisar, calcularImpacto, dicaParcelas, gerarCronograma } from '../engine'
import { parseCaixaText, parsePlanilha } from '../pdfParser'
import type { Contrato, ContratoData } from '../types'

const TXT = '/tmp/pdfjs.txt'
const hasPdf = fs.existsSync(TXT)

describe.runIf(hasPdf)('proposta Caixa real', () => {
  const text = fs.readFileSync(TXT, 'utf8')
  const dados = parseCaixaText(text)
  it('extrai campos', () => {
    expect(dados.valorFinanciamento).toBe(657149.26)
    expect(dados.prazoTotal).toBe(420)
    expect(dados.sistema).toBe('SAC')
    expect(dados.taxaEfetivaAnual).toBe(11.19)
    expect(dados.cet).toBe(12.24)
    expect(dados.data1aPrestacao).toBe('2026-12-25')
    expect(dados.taxaAdm).toBe(25)
    expect(dados.seguroDFI).toBe(64.02)
    expect(dados.linhasPlanilha).toBe(420)
    console.log(dados.taxaNominalAnual, dados.mipFaixas, dados.avisos)
  })
  it('bate com a planilha da Caixa', () => {
    const c: Contrato = { id: 'x', nome: 'x', criadoEm: '', ...(dados as Required<typeof dados>) }
    const cr = gerarCronograma(c, [])
    const pl = parsePlanilha(text)
    expect(cr.linhas.length).toBe(420)
    let maxP = 0, maxS = 0, maxMip = 0
    for (const l of pl) {
      const m = cr.linhas[l.n - 1]
      maxP = Math.max(maxP, Math.abs(m.amortizacao + m.juros - l.prestacao))
      maxS = Math.max(maxS, Math.abs(m.saldoFinal - l.saldo))
      maxMip = Math.max(maxMip, Math.abs(m.mip - l.mip))
    }
    console.log({ maxP, maxS, maxMip })
    expect(maxP).toBeLessThan(0.1)
    expect(maxMip).toBeLessThan(0.1)
  })
})

const contrato: Contrato = {
  id: 'c', nome: 'Teste', valorFinanciamento: 420000, prazoTotal: 420, sistema: 'SAC', taxaNominalAnual: 12,
  taxaEfetivaAnual: 12.68, data1aPrestacao: '2027-01-10', taxaAdm: 25, seguroDFI: 50, mipFaixas: [{ aPartirDaParcela: 1, taxa: 0.0003 }], criadoEm: '',
}

describe('motor SAC', () => {
  it('parcela 1', () => {
    const l = gerarCronograma(contrato, []).linhas[0]
    expect(l.amortizacao).toBe(1000)
    expect(l.juros).toBe(4200)
    expect(l.mip).toBe(125.7)
    expect(l.parcela).toBe(1000 + 4200 + 125.7 + 50 + 25)
  })
  it('aporte reduzir prazo elimina parcelas inteiras', () => {
    const d: ContratoData = { contrato, aportes: [], ajustesSaldo: {} }
    const ap = { id: 'a', tipo: 'planejado' as const, ativo: true, mesInicio: 1, valor: 5000, modalidade: 'prazo' as const, recorrencia: 'unico' as const, criadoEm: '' }
    const a = analisar(d, 'simulacao', [ap])
    expect(a.atual.linhas.length).toBe(415)
    const imp = calcularImpacto(a.real, a.atual, 1)
    expect(imp.mesesAbatidos).toBe(5)
    expect(imp.economiaBruta).toBeGreaterThan(0)
    const dica = dicaParcelas(contrato, 419000, 419, 5500)!
    expect(dica.eliminadas).toBe(5)
    expect(dica.faltaParaMais).toBe(500)
    expect(dica.sobra).toBe(500)
  })
  it('reduzir prestação mantém prazo', () => {
    const ap = { id: 'a', tipo: 'planejado' as const, ativo: true, mesInicio: 1, valor: 41900, modalidade: 'prestacao' as const, recorrencia: 'unico' as const, criadoEm: '' }
    const cr = gerarCronograma(contrato, [ap])
    expect(cr.linhas.length).toBe(420)
    expect(cr.linhas[1].amortizacao).toBe(900)
  })
  it('ajuste TR recalcula curva', () => {
    const cr = gerarCronograma(contrato, [], { ajustes: { 3: 420000 } })
    expect(cr.linhas[2].saldoInicial).toBe(420000)
    expect(cr.linhas[2].amortizacao).toBe(round(420000 / 418))
  })
  it('bola de neve', () => {
    const ap = { id: 'a', tipo: 'planejado' as const, ativo: true, mesInicio: 1, valor: 0, teto: 6000, modalidade: 'prazo' as const, recorrencia: 'bolaDeNeve' as const, criadoEm: '' }
    const cr = gerarCronograma(contrato, [ap])
    expect(cr.linhas[0].extra).toBeCloseTo(6000 - cr.linhas[0].parcela, 2)
    expect(cr.linhas.length).toBeLessThan(200)
  })
})
const round = (v: number) => Math.round(v * 100) / 100
