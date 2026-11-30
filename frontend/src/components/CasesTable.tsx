import { useState } from 'react'
import { montarQuery, urlExportacao, type Filtros, type PaginaCasos } from '../services/api'
import { EVOLUCAO, fmtData, fmtInteiro, rotulo, SUPORTE } from '../services/formato'
import { useDados } from '../services/useDados'
import Paginacao from './Paginacao'
import { Painel } from './Painel'

const TAMANHO = 20

const COLUNAS = [
  'Nº da notificação',
  'Primeiros sintomas',
  'Notificado em',
  'Sexo',
  'Idade',
  'Município / UF',
  'Evolução',
  'Suporte ventilatório',
  'Comorbidades',
]

const BOTAO = 'rounded border border-black/20 px-3 py-1.5 text-sm disabled:opacity-40'

// O App recria este componente quando os filtros mudam, voltando a pagina 1
export default function CasesTable({ filtros }: { filtros: Filtros }) {
  const [pagina, setPagina] = useState(1)
  const estado = useDados<PaginaCasos>(
    `/api/casos-criticos${montarQuery(filtros, { pagina, tamanho: TAMANHO })}`,
  )

  return (
    <Painel
      titulo="Casos críticos"
      descricao="Pacientes internados em UTI sem agente etiológico detectado."
      estado={estado}
    >
      {({ total, itens }) => {
        const paginas = Math.max(1, Math.ceil(total / TAMANHO))
        return (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">{fmtInteiro(total)} casos no recorte</p>
              {total > 0 && (
                <a className={BOTAO} href={urlExportacao(filtros)}>
                  Exportar CSV (todos os casos)
                </a>
              )}
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm tabular-nums">
                <thead>
                  <tr>
                    {COLUNAS.map((c) => (
                      <th key={c} className="border-b border-black/10 py-2 pr-3 font-medium">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {itens.map((caso) => (
                    <tr key={caso.numero_notificacao} className="border-b border-black/5 align-top">
                      <td className="py-1.5 pr-3">{caso.numero_notificacao}</td>
                      <td className="pr-3">{fmtData(caso.data_primeiros_sintomas)}</td>
                      <td className="pr-3">{fmtData(caso.data_notificacao)}</td>
                      <td className="pr-3">{caso.sexo ?? '—'}</td>
                      <td className="pr-3">{caso.idade ?? '—'}</td>
                      <td className="pr-3">
                        {caso.municipio ? `${caso.municipio} / ${caso.uf ?? '—'}` : '—'}
                      </td>
                      <td className="pr-3">{rotulo(EVOLUCAO, caso.evolucao)}</td>
                      <td className="pr-3">{rotulo(SUPORTE, caso.suporte_ventilatorio)}</td>
                      <td>{caso.comorbidades ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Paginacao
              pagina={pagina}
              paginas={paginas}
              aoMudar={setPagina}
              ocupado={estado.carregando}
            />
          </>
        )
      }}
    </Painel>
  )
}
