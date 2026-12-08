import { useCallback, useEffect, useRef, useState } from 'react'
import { obterSaldo } from '../dados/jogador'

// Guarda o saldo do jogador (vindo do servidor) para o HUD.
//   saldo     -> número inteiro, ou null enquanto o servidor não confirmou
//   atualizar -> busca de novo (chamar depois de uma compra)
export function useSaldo() {
  const [saldo, setSaldo] = useState(null)
  const montado = useRef(true)
  const ultimaBusca = useRef(0)

  const atualizar = useCallback(async () => {
    const numero = ++ultimaBusca.current
    const valor = await obterSaldo()
    // ignora resposta antiga (outra busca começou depois) ou componente desmontado
    if (montado.current && numero === ultimaBusca.current) setSaldo(valor)
  }, [])

  // carrega ao abrir o jogo
  useEffect(() => {
    montado.current = true
    atualizar()
    return () => {
      montado.current = false
    }
  }, [atualizar])

  // se o servidor estava desligado, tenta de novo a cada 5 s até conseguir
  const semSaldo = saldo === null
  useEffect(() => {
    if (!semSaldo) return
    const intervalo = setInterval(atualizar, 5000)
    return () => clearInterval(intervalo)
  }, [semSaldo, atualizar])

  return { saldo, atualizar }
}