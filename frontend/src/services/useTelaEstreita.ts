import { useEffect, useState } from 'react'

// Largura de celular (abaixo do ponto "sm" do Tailwind)
const CONSULTA = '(max-width: 639px)'

export function useTelaEstreita() {
  const [estreita, setEstreita] = useState(() => window.matchMedia(CONSULTA).matches)

  useEffect(() => {
    const midia = window.matchMedia(CONSULTA)
    const atualizar = () => setEstreita(midia.matches)
    atualizar()
    midia.addEventListener('change', atualizar)
    return () => midia.removeEventListener('change', atualizar)
  }, [])

  return estreita
}
