import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { PROXIMIDADE_ENTRAR, PROXIMIDADE_SAIR } from '../config/jogo'

// Descobre qual loja está perto do jogador.
// Parâmetros:
//   grupoRef  -> ref do grupo 3D do jogador (posição)
//   mapa      -> conteúdo do mapa.json (pode ser null no início)
//   aoMudar   -> função chamada SÓ quando a loja próxima muda (loja ou null)
export function useProximidade(grupoRef, mapa, aoMudar) {
  const lojas = useRef([])
  const atual = useRef(null) // loja atualmente "próxima"
  const callback = useRef(aoMudar)
  const contador = useRef(0)

  useEffect(() => {
    callback.current = aoMudar
  }, [aoMudar])

  // guarda só as lojas (as casas não têm vitrine)
  useEffect(() => {
    if (!mapa) return
    lojas.current = mapa.casas.filter((lugar) => lugar.tipo === 'loja')
  }, [mapa])

  useFrame(() => {
    const grupo = grupoRef.current
    if (!grupo || lojas.current.length === 0) return

    // não precisa checar todo quadro: 1 a cada 6 já é suficiente (~10x por segundo)
    contador.current = (contador.current + 1) % 6
    if (contador.current !== 0) return

    const { x, z } = grupo.position
    let melhor = null
    let melhorDistancia = Infinity

    for (const loja of lojas.current) {
      const d = Math.hypot(x - loja.x, z - loja.z)
      if (d < melhorDistancia) {
        melhorDistancia = d
        melhor = loja
      }
    }

    let proxima = atual.current

    if (proxima) {
      // já tem uma loja: só troca se sair do raio de saída
      const dAtual = Math.hypot(x - proxima.x, z - proxima.z)
      if (dAtual > PROXIMIDADE_SAIR) {
        proxima = melhorDistancia <= PROXIMIDADE_ENTRAR ? melhor : null
      } else if (melhor !== proxima && melhorDistancia <= PROXIMIDADE_ENTRAR) {
        // outra loja ficou mais perto E dentro do raio de entrada: troca
        const dMelhor = melhorDistancia
        if (dMelhor < dAtual - 1) proxima = melhor // folga de 1 m evita ficar alternando
      }
    } else if (melhorDistancia <= PROXIMIDADE_ENTRAR) {
      proxima = melhor
    }

    if (proxima !== atual.current) {
      atual.current = proxima
      callback.current?.(proxima)
    }
  })
}