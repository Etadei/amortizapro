import { fmtDate, fmtNum } from './format'
import type { Cronograma } from './engine'
import type { Store } from './types'

function download(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const stamp = () => new Date().toISOString().slice(0, 10)

export function exportarJSON(store: Store) {
  download(`amortizapro-backup-${stamp()}.json`, JSON.stringify(store, null, 2), 'application/json')
}

export function exportarCSV(nome: string, cr: Cronograma, base: Cronograma, status: (n: number) => string) {
  const head = ['Parcela', 'Vencimento', 'Saldo Inicial', 'Amortização', 'Juros', 'Seguro MIP', 'Seguro DFI', 'Taxa Adm', 'Parcela Normal', 'Aporte Extra', 'Saldo Final', 'Status']
  const rows = [head.join(';')]
  for (const l of cr.linhas) {
    rows.push([String(l.n), fmtDate(l.vencimento), l.saldoInicial, l.amortizacao, l.juros, l.mip, l.dfi, l.adm, l.parcela, l.extra, l.saldoFinal]
      .map((v) => (typeof v === 'number' ? fmtNum(v) : v)).concat(status(l.n)).join(';'))
  }
  for (const l of base.linhas.slice(cr.linhas.length)) {
    rows.push([String(l.n), fmtDate(l.vencimento), '', '', '', '', '', '', fmtNum(l.parcela), '', '', 'Eliminada'].join(';'))
  }
  const slug = nome.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'contrato'
  download(`amortizapro-${slug}-${stamp()}.csv`, '\ufeff' + rows.join('\n'), 'text/csv;charset=utf-8')
}
