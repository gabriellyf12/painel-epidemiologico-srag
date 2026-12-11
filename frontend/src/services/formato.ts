const inteiro = new Intl.NumberFormat('pt-BR')
const decimal = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

export const fmtInteiro = (valor: number | null) => (valor == null ? '—' : inteiro.format(valor))
export const fmtDecimal = (valor: number | null) => (valor == null ? '—' : decimal.format(valor))
export const fmtPercentual = (valor: number | null) =>
  valor == null ? '—' : `${decimal.format(valor)}%`

// Codigos do dicionario de dados
export const EVOLUCAO: Record<number, string> = {
  1: 'Cura',
  2: 'Óbito',
  3: 'Óbito por outras causas',
  9: 'Ignorado',
}

export const SUPORTE: Record<number, string> = {
  1: 'Invasivo',
  2: 'Não invasivo',
  3: 'Não usou',
  9: 'Ignorado',
}

export const RACAS: Record<number, string> = {
  1: 'Branca',
  2: 'Preta',
  3: 'Amarela',
  4: 'Parda',
  5: 'Indígena',
  9: 'Ignorado',
}

export const rotulo = (nomes: Record<number, string>, codigo: number | null) =>
  codigo == null ? '—' : (nomes[codigo] ?? `Código ${codigo}`)

export const fmtData = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '—')

export const SEXOS: Record<string, string> = { F: 'Feminino', M: 'Masculino', I: 'Ignorado' }

export const CORES = {
  azul: '#2a78d6',
  laranja: '#eb6834',
  verdeAgua: '#1baf7a',
  neutro: '#c3c2b7',
  superficie: '#fcfcfb',
  grade: '#e1e0d9',
  eixo: '#898781',
  texto: '#0b0b0b',
  semDados: '#f0efec',
  sequencial: ['#cde2fb', '#9ec5f4', '#6da7ec', '#2a78d6', '#184f95'],
}
