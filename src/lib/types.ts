export type Sistema = 'SAC' | 'PRICE'
export type Modalidade = 'prazo' | 'prestacao'
export type Recorrencia = 'unico' | 'mensal' | 'anual' | 'bolaDeNeve'
export type TipoAporte = 'confirmado' | 'planejado'
export type Visao = 'real' | 'simulacao'

/** Taxa do seguro MIP (fração) aplicada sobre o saldo devedor após a amortização do mês. */
export interface MipFaixa {
  aPartirDaParcela: number
  taxa: number
}

export interface Contrato {
  id: string
  nome: string
  valorFinanciamento: number
  prazoTotal: number
  sistema: Sistema
  /** % a.a. — juros mensais = nominal / 12 */
  taxaNominalAnual: number
  /** % a.a. */
  taxaEfetivaAnual: number
  /** Custo Efetivo Total % a.a. (informativo) */
  cet?: number
  /** ISO yyyy-mm-dd */
  data1aPrestacao: string
  taxaAdm: number
  seguroDFI: number
  mipFaixas: MipFaixa[]
  dataNascimento?: string
  valorImovel?: number
  criadoEm: string
}

export interface Aporte {
  id: string
  tipo: TipoAporte
  ativo: boolean
  mesInicio: number
  mesFim?: number
  valor: number
  teto?: number
  modalidade: Modalidade
  recorrencia: Recorrencia
  descricao?: string
  /** aporte criado pela edição direta na tabela */
  origemTabela?: boolean
  criadoEm: string
}

export interface ContratoData {
  contrato: Contrato
  aportes: Aporte[]
  /** saldo devedor real (Caixa, corrigido pela TR) antes da parcela N */
  ajustesSaldo: Record<number, number>
  /** se definido, sobrepõe o status "Paga" calculado pela data */
  parcelasPagas?: number
}

export interface Store {
  versao: 1
  contratos: ContratoData[]
  ativoId?: string
}
