// Aba com as seis consultas da Parte 3. Nao usa os filtros globais.
import { useState, type ReactNode } from 'react'
import type {
  ConsultasSql,
  P3Ficha,
  P3Idade,
  P3Municipio,
  P3Quantidade,
  P3Residencia,
  Pagina,
  Sintoma,
} from '../services/api'
import { EVOLUCAO, fmtData, fmtDecimal, fmtInteiro, RACAS, rotulo } from '../services/formato'
import { useDados, type Estado } from '../services/useDados'
import Paginacao from './Paginacao'
import { Painel } from './Painel'
import { BarrasSintomas } from './SymptomsChart'

const TAMANHO = 20
const CELULA = 'border-b border-black/5 py-1.5 pr-3'
const CABECALHO = 'border-b border-black/10 py-2 pr-3 font-medium'

function VerSql({ consultas, nome }: { consultas: Estado<ConsultasSql>; nome: keyof ConsultasSql }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-medium text-blue-800">Ver SQL</summary>
      <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded bg-slate-100 p-3 text-xs">
        {consultas.erro ?? consultas.dados?.[nome] ?? 'Carregando…'}
      </pre>
    </details>
  )
}

function Tabela({ colunas, children }: { colunas: string[]; children: ReactNode }) {
  return (
    <table className="w-full text-left text-sm tabular-nums">
      <thead>
        <tr>
          {colunas.map((coluna) => (
            <th key={coluna} className={CABECALHO}>
              {coluna}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

interface PropsPaginada<T> {
  rota: string
  titulo: string
  descricao: string
  colunas: string[]
  celulas: (linha: T) => ReactNode[]
  rodape: ReactNode
}

function TabelaPaginada<T>({ rota, titulo, descricao, colunas, celulas, rodape }: PropsPaginada<T>) {
  const [pagina, setPagina] = useState(1)
  const estado = useDados<Pagina<T>>(`${rota}?pagina=${pagina}&tamanho=${TAMANHO}`)

  return (
    <Painel titulo={titulo} descricao={descricao} estado={estado} rodape={rodape}>
      {({ total, itens }) => (
        <>
          <p className="text-sm">{fmtInteiro(total)} linhas no resultado</p>
          <div className="mt-2 overflow-x-auto">
            <Tabela colunas={colunas}>
              {itens.map((linha, i) => (
                <tr key={i} className="align-top">
                  {celulas(linha).map((valor, j) => (
                    <td key={j} className={CELULA}>
                      {valor}
                    </td>
                  ))}
                </tr>
              ))}
            </Tabela>
          </div>
          <Paginacao
            pagina={pagina}
            paginas={Math.max(1, Math.ceil(total / TAMANHO))}
            aoMudar={setPagina}
            ocupado={estado.carregando}
          />
        </>
      )}
    </Painel>
  )
}

const NUMERO = 'text-3xl font-semibold'

export default function ParteTres() {
  const sql = useDados<ConsultasSql>('/api/parte3/sql')
  const q1 = useDados<P3Quantidade>('/api/parte3/q1')
  const q2 = useDados<P3Municipio[]>('/api/parte3/q2')
  const q3 = useDados<Sintoma[]>('/api/parte3/q3')
  const q5 = useDados<P3Idade>('/api/parte3/q5')

  return (
    <div className="space-y-5">
      <p className="text-sm text-[#52514e]">
        As seis consultas da Parte 3, na numeração do relatório. Elas consideram o banco inteiro,
        sem os filtros globais.
      </p>

      <Painel
        titulo="Q1 · Influenza B sem vacina contra gripe"
        descricao="Notificações com Influenza B detectada e resposta “não” para a vacina contra gripe. Respostas ignoradas ou em branco não entram."
        estado={q1}
        rodape={<VerSql consultas={sql} nome="q1" />}
      >
        {(dados) => <p className={NUMERO}>{fmtInteiro(dados.qtd_flu_b)}</p>}
      </Painel>

      <Painel
        titulo="Q2 · Municípios com óbitos acima da média"
        descricao="Municípios de notificação com mais óbitos que a média dos municípios que tiveram pelo menos um óbito."
        estado={q2}
        rodape={<VerSql consultas={sql} nome="q2" />}
      >
        {(municipios) => (
          <>
            <p className="text-sm">{fmtInteiro(municipios.length)} municípios</p>
            <div className="mt-2 max-h-96 overflow-auto">
              <Tabela colunas={['Posição', 'Município', 'UF', 'Óbitos']}>
                {municipios.map((m, i) => (
                  <tr key={`${m.nome}-${m.uf}`}>
                    <td className={CELULA}>{i + 1}</td>
                    <td className={CELULA}>{m.nome}</td>
                    <td className={CELULA}>{m.uf ?? '—'}</td>
                    <td className={CELULA}>{fmtInteiro(m.total)}</td>
                  </tr>
                ))}
              </Tabela>
            </div>
          </>
        )}
      </Painel>

      <Painel
        titulo="Q3 · Sintomas nos casos que evoluíram para óbito"
        descricao="Todos os sintomas cadastrados, mesmo os sem ocorrência."
        estado={q3}
        rodape={<VerSql consultas={sql} nome="q3" />}
      >
        {(sintomas) => <BarrasSintomas sintomas={sintomas} />}
      </Painel>

      <TabelaPaginada<P3Residencia>
        rota="/api/parte3/q4"
        titulo="Q4 · Notificações no município de residência"
        descricao="Notificações em que o município de notificação é o mesmo da residência."
        colunas={['Nº da notificação', 'Município']}
        celulas={(l) => [l.numero_notificacao, l.nome]}
        rodape={<VerSql consultas={sql} nome="q4" />}
      />

      <Painel
        titulo="Q5 · Idade média nos óbitos"
        descricao="Idade na data dos primeiros sintomas, nos casos que evoluíram para óbito."
        estado={q5}
        rodape={<VerSql consultas={sql} nome="q5" />}
      >
        {(dados) => <p className={NUMERO}>{fmtDecimal(dados.media_idade)} anos</p>}
      </Painel>

      <TabelaPaginada<P3Ficha>
        rota="/api/parte3/q6"
        titulo="Q6 · Ficha geral das notificações"
        descricao="Uma notificação com mais de um agente ou comorbidade ocupa mais de uma linha. O total é de linhas, não de notificações. Cada página pode levar alguns segundos."
        colunas={[
          'Nº da notificação',
          'Notificado em',
          'Sexo',
          'Raça/cor',
          'Nascimento',
          'Agente',
          'Descrição do agente',
          'Comorbidade',
          'Município',
          'UF',
          'Evolução',
        ]}
        celulas={(l) => [
          l.numero_notificacao,
          fmtData(l.data_notificacao),
          l.sexo ?? '—',
          rotulo(RACAS, l.raca_cor),
          fmtData(l.data_nascimento),
          l.sigla ?? '—',
          l.descricao ?? '—',
          l.sigla_comorbidade ?? '—',
          l.nome ?? '—',
          l.uf ?? '—',
          rotulo(EVOLUCAO, l.evolucao),
        ]}
        rodape={<VerSql consultas={sql} nome="q6" />}
      />
    </div>
  )
}
