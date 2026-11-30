import { fmtInteiro } from '../services/formato'

const BOTAO = 'rounded border border-black/20 px-3 py-1.5 text-sm disabled:opacity-40'

interface Props {
  pagina: number
  paginas: number
  aoMudar: (pagina: number) => void
  // Evita novos cliques enquanto a pagina anterior ainda esta carregando
  ocupado?: boolean
}

export default function Paginacao({ pagina, paginas, aoMudar, ocupado = false }: Props) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
      <button
        type="button"
        className={BOTAO}
        disabled={ocupado || pagina <= 1}
        onClick={() => aoMudar(pagina - 1)}
      >
        Anterior
      </button>
      <span className="text-sm">
        Página {fmtInteiro(pagina)} de {fmtInteiro(paginas)}
      </span>
      <button
        type="button"
        className={BOTAO}
        disabled={ocupado || pagina >= paginas}
        onClick={() => aoMudar(pagina + 1)}
      >
        Próxima
      </button>
    </div>
  )
}
