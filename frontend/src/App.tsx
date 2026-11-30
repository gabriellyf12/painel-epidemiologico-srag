import { useEffect, useState } from 'react'
import AgentsChart from './components/AgentsChart'
import BrazilMap from './components/BrazilMap'
import CasesTable from './components/CasesTable'
import FilterSidebar from './components/FilterSidebar'
import KpiCards from './components/KpiCards'
import ParteTres from './components/ParteTres'
import SymptomsChart from './components/SymptomsChart'
import TimelineChart from './components/TimelineChart'
import { montarQuery, SEM_FILTROS, type Filtros, type OpcoesFiltros } from './services/api'
import { useDados } from './services/useDados'

const ABAS = [
  { id: 'mapa', nome: 'Mapa e UF' },
  { id: 'sintomas', nome: 'Sintomas' },
  { id: 'agentes', nome: 'Agentes' },
  { id: 'criticos', nome: 'Casos críticos' },
  { id: 'parte3', nome: 'Consultas da Parte 3' },
] as const

type Aba = (typeof ABAS)[number]['id']

export default function App() {
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTROS)
  // Filtros usados nas consultas: mudam apos uma pausa, para nao consultar o
  // banco a cada tecla digitada na faixa etaria
  const [aplicados, setAplicados] = useState<Filtros>(SEM_FILTROS)
  const [aba, setAba] = useState<Aba>('mapa')
  const opcoes = useDados<OpcoesFiltros>('/api/filtros')

  const erroIdade =
    filtros.idade_min !== '' &&
    filtros.idade_max !== '' &&
    Number(filtros.idade_min) > Number(filtros.idade_max)
      ? 'A idade mínima é maior que a máxima.'
      : null

  useEffect(() => {
    if (erroIdade) return
    const espera = setTimeout(() => setAplicados(filtros), 400)
    return () => clearTimeout(espera)
  }, [filtros, erroIdade])

  const criticos = aba === 'criticos'
  // As consultas da Parte 3 nao usam filtros nem os cartoes do painel
  const parte3 = aba === 'parte3'
  // Nos casos criticos, cartoes e tabela ignoram o filtro de agente
  const consulta = criticos ? { ...aplicados, agente: '' } : aplicados

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="z-30 w-full bg-blue-800 border-b border-blue-900 px-6 py-4 shadow-sm lg:sticky lg:top-0">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">
              Painel Epidemiológico SRAG – SIVEP-Gripe 2019
            </h1>
            <p className="text-xs text-blue-100 mt-0.5">
              Vigilância epidemiológica de casos hospitalizados • SIVEP-Gripe / DATASUS
            </p>
          </div>
        </div>
      </header>

      {/* No celular os filtros ficam acima do conteudo */}
      <div className="flex flex-1 flex-col lg:flex-row">
        <FilterSidebar
          filtros={filtros}
          aoMudar={setFiltros}
          opcoes={opcoes}
          semAgente={criticos}
          semFiltros={parte3}
          erroIdade={erroIdade}
        />

        <main className="min-w-0 flex-1 space-y-5 px-4 pb-6 sm:px-6">
          {/* O bloco so fica fixo em telas largas, para nao cobrir o conteudo */}
          <div className="z-20 -mx-4 bg-slate-50/95 backdrop-blur pt-5 border-b border-slate-200 sm:-mx-6 lg:sticky lg:top-[79px]">
  {!parte3 && (
    <div className="px-4 pb-4 sm:px-6">
      <KpiCards filtros={consulta} />
    </div>
  )}

  <nav
    className="flex flex-wrap gap-1 bg-blue-50 border-t border-blue-100 px-6 pt-1.5"
    aria-label="Seções"
  >
    {ABAS.map((item) => (
      <button
        key={item.id}
        type="button"
        aria-current={aba === item.id ? 'page' : undefined}
        onClick={() => setAba(item.id)}
        className={`-mb-px rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
          aba === item.id
            ? 'border-blue-800 bg-white text-blue-800 font-semibold shadow-sm'
            : 'border-transparent text-slate-600 hover:bg-blue-100/70 hover:text-blue-900'
        }`}
      >
        {item.nome}
      </button>
    ))}
  </nav>
</div>  

          {aba === 'mapa' && (
            <>
              <BrazilMap filtros={consulta} />
              <TimelineChart filtros={consulta} />
            </>
          )}
          {aba === 'sintomas' && <SymptomsChart filtros={consulta} />}
          {aba === 'agentes' && <AgentsChart filtros={consulta} />}
          {criticos && <CasesTable key={montarQuery(consulta)} filtros={consulta} />}
          {parte3 && <ParteTres />}
        </main>
      </div>
    </div>
  )
}