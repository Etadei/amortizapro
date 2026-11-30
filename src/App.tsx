import { useState } from 'react'
import { ContractForm, contratoDeExtraidos, contratoVazio } from './components/ContractForm'
import { Dashboard } from './components/Dashboard'
import { Home } from './components/Home'
import { usePersistentStore } from './lib/storage'
import type { Contrato, ContratoData } from './lib/types'

type Tela = { t: 'home' } | { t: 'form'; inicial: Contrato; avisos: string[]; editar: boolean } | { t: 'dash' }

export default function App() {
  const [store, setStore] = usePersistentStore()
  const ativo = store.contratos.find((c) => c.contrato.id === store.ativoId) ?? store.contratos[0]
  const [tela, setTela] = useState<Tela>(ativo ? { t: 'dash' } : { t: 'home' })

  const atualizar = (d: ContratoData) =>
    setStore((s) => ({ ...s, contratos: s.contratos.map((x) => (x.contrato.id === d.contrato.id ? d : x)) }))

  const salvarContrato = (c: Contrato) => {
    setStore((s) => {
      const existe = s.contratos.some((x) => x.contrato.id === c.id)
      const contratos = existe
        ? s.contratos.map((x) => (x.contrato.id === c.id ? { ...x, contrato: c } : x))
        : [...s.contratos, { contrato: c, aportes: [], ajustesSaldo: {} }]
      return { ...s, contratos, ativoId: c.id }
    })
    setTela({ t: 'dash' })
  }

  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      {tela.t === 'home' && (
        <Home
          temContratos={!!ativo}
          onVoltar={() => setTela({ t: 'dash' })}
          onManual={() => setTela({ t: 'form', inicial: contratoVazio(), avisos: [], editar: false })}
          onPdf={(d) => setTela({ t: 'form', inicial: contratoDeExtraidos(d), avisos: d.avisos, editar: false })}
          onRestore={(s) => { setStore(s); setTela(s.contratos.length ? { t: 'dash' } : { t: 'home' }) }}
        />
      )}
      {tela.t === 'form' && (
        <ContractForm
          key={tela.inicial.id}
          titulo={tela.editar ? 'Editar contrato' : 'Confira os dados do contrato'}
          inicial={tela.inicial}
          avisos={tela.avisos}
          onSave={salvarContrato}
          onCancel={() => setTela(ativo ? { t: 'dash' } : { t: 'home' })}
        />
      )}
      {tela.t === 'dash' && ativo && (
        <Dashboard
          key={ativo.contrato.id}
          data={ativo}
          store={store}
          onChange={atualizar}
          onEditContrato={() => setTela({ t: 'form', inicial: ativo.contrato, avisos: [], editar: true })}
          onNovo={() => setTela({ t: 'home' })}
          onSelecionar={(id) => setStore((s) => ({ ...s, ativoId: id }))}
          onExcluir={() => {
            const resto = store.contratos.filter((x) => x.contrato.id !== ativo.contrato.id)
            setStore((s) => ({ ...s, contratos: resto, ativoId: resto[0]?.contrato.id }))
            if (!resto.length) setTela({ t: 'home' })
          }}
        />
      )}
    </div>
  )
}
