import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Cronograma } from '../lib/engine'
import { fmtBRL, fmtMesAnoCurto } from '../lib/format'

export function BalanceChart({ base, real, sim }: { base: Cronograma; real: Cronograma; sim?: Cronograma }) {
  const dados = base.linhas.map((l, i) => ({
    n: l.n,
    label: fmtMesAnoCurto(l.vencimento),
    ano: l.vencimento.getFullYear(),
    original: l.saldoFinal,
    real: i < real.linhas.length ? real.linhas[i].saldoFinal : i === real.linhas.length ? 0 : null,
    sim: sim ? (i < sim.linhas.length ? sim.linhas[i].saldoFinal : i === sim.linhas.length ? 0 : null) : undefined,
  }))
  const k = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <LineChart data={dados} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis dataKey="n" tickFormatter={(n) => String(dados[n - 1]?.ano ?? '')} interval={Math.max(0, Math.floor(dados.length / 6) - 1)} tick={{ fontSize: 10 }} />
          <YAxis tickFormatter={k} tick={{ fontSize: 10 }} />
          <Tooltip
            formatter={(v, name) => [fmtBRL(Number(v)), name]}
            labelFormatter={(n) => `Parcela ${n} · ${dados[Number(n) - 1]?.label}`}
            contentStyle={{ fontSize: 12, borderRadius: 12 }}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Line type="monotone" dataKey="original" name="Original (sem aportes)" stroke="#94a3b8" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="real" name="Real (confirmados)" stroke="#059669" strokeWidth={2.5} dot={false} connectNulls={false} />
          {sim && <Line type="monotone" dataKey="sim" name="Simulação" stroke="#7c3aed" strokeWidth={2} strokeDasharray="5 3" dot={false} />}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
