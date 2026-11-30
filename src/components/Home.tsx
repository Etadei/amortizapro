import { useRef, useState } from 'react'
import { extrairTextoPdf, parseCaixaText, type DadosExtraidos } from '../lib/pdfParser'
import { isStore } from '../lib/storage'
import type { Store } from '../lib/types'
import { Card } from './ui'

export function Home({ onPdf, onManual, onRestore, temContratos, onVoltar }: {
  onPdf: (d: DadosExtraidos) => void
  onManual: () => void
  onRestore: (s: Store) => void
  temContratos: boolean
  onVoltar: () => void
}) {
  const pdfRef = useRef<HTMLInputElement>(null)
  const jsonRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState<string>()

  const lerPdf = async (f: File) => {
    setLoading(true)
    setErro(undefined)
    try {
      const txt = await extrairTextoPdf(f)
      if (txt.replace(/\s/g, '').length < 50) throw new Error('O PDF não contém texto selecionável (talvez seja uma imagem digitalizada). Preencha manualmente.')
      const d = parseCaixaText(txt)
      if (!d.valorFinanciamento && !d.prazoTotal) d.avisos.unshift('Não reconhecemos o layout deste PDF. Confira e complete os campos.')
      onPdf(d)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao ler o PDF.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-[80dvh] flex-col justify-center space-y-6">
      <div className="text-center">
        <img src={`${import.meta.env.BASE_URL}pwa-192x192.png`} alt="" className="mx-auto mb-3 h-16 w-16 rounded-2xl shadow" />
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">AmortizaPro</h1>
        <p className="mt-1 text-sm text-slate-500">Gestão e simulação de amortização extraordinária — padrão Caixa (SAC)</p>
      </div>

      <div className="space-y-3">
        <button disabled={loading} onClick={() => pdfRef.current?.click()} className="w-full text-left">
          <Card className="flex items-center gap-4 !bg-emerald-600 text-white active:!bg-emerald-700">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/15 text-sm font-black">PDF</div>
            <div>
              <div className="font-bold">{loading ? 'Lendo PDF…' : 'Importar Proposta/Contrato (PDF)'}</div>
              <div className="text-xs text-emerald-50/90">Extrai valor, prazo, taxas, seguros e curva do MIP automaticamente</div>
            </div>
          </Card>
        </button>
        <button onClick={onManual} className="w-full text-left">
          <Card className="flex items-center gap-4 active:bg-slate-50">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-slate-100 text-2xl">✎</div>
            <div>
              <div className="font-bold text-slate-900">Preencher Manualmente</div>
              <div className="text-xs text-slate-500">Digite os dados do seu contrato</div>
            </div>
          </Card>
        </button>
        {erro && <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{erro}</div>}
      </div>

      <div className="flex flex-col items-center gap-2 text-sm">
        <button className="text-slate-500 underline" onClick={() => jsonRef.current?.click()}>Restaurar backup (JSON)</button>
        {temContratos && <button className="font-semibold text-emerald-700" onClick={onVoltar}>← Voltar ao contrato</button>}
      </div>
      <p className="text-center text-[11px] text-slate-400">Seus dados ficam salvos apenas neste dispositivo. Nenhum login necessário.</p>

      <input ref={pdfRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) lerPdf(f); e.target.value = '' }} />
      <input ref={jsonRef} type="file" accept="application/json,.json" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (!f) return
        try {
          const s = JSON.parse(await f.text())
          if (!isStore(s)) throw new Error()
          onRestore(s)
        } catch {
          setErro('Arquivo de backup inválido.')
        }
      }} />
    </div>
  )
}
