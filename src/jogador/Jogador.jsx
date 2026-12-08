import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  POSICAO_INICIAL,
  VELOCIDADE_ANDAR,
  VELOCIDADE_CORRER,
  SUAVIDADE_GIRO,
} from '../config/jogo'
import { OBSTACULOS_FIXOS, retangulosDoMapa, resolverColisoes } from '../config/colisao'
import { CIRCULOS_NPCS } from '../config/npcs'
import AparenciaJogador from './AparenciaJogador'

// Controlador do jogador.
// Props:
//   entrada      -> objeto devolvido por useEntrada() ({ ler })
//   mapa         -> conteúdo do mapa.json (para as colisões); pode ser null no início
//   grupoRef     -> ref do grupo 3D (a câmera e a proximidade leem a posição daqui)
//   anguloCamera -> ref com o ângulo horizontal da câmera (para andar "para onde a câmera olha")
export default function Jogador({ entrada, mapa, grupoRef, anguloCamera }) {
  const velocidadeRef = useRef({ velocidade: 0, andando: false, correndo: false })
  const obstaculos = useRef(OBSTACULOS_FIXOS)

  // monta a lista de colisões quando o mapa chega
  useEffect(() => {
    if (!mapa) return
    obstaculos.current = [...OBSTACULOS_FIXOS, ...retangulosDoMapa(mapa.casas)]
  }, [mapa])

  useFrame((_, delta) => {
    const grupo = grupoRef.current
    if (!grupo) return
    const dt = Math.min(delta, 0.05) // evita "saltos" se o quadro demorar

    const { x, y, correr } = entrada.ler()
    const forca = Math.min(Math.hypot(x, y), 1)

    if (forca > 0.05) {
      // converte a entrada para o mundo, relativa à câmera
      const ang = anguloCamera.current
      const seno = Math.sin(ang)
      const cosseno = Math.cos(ang)
      const dirX = -x * cosseno - y * seno
      const dirZ = x * seno - y * cosseno

      const velocidade = (correr ? VELOCIDADE_CORRER : VELOCIDADE_ANDAR) * forca
      grupo.position.x += (dirX / forca) * velocidade * dt
      grupo.position.z += (dirZ / forca) * velocidade * dt

      // gira o corpo suavemente para a direção do movimento
      const alvo = Math.atan2(dirX, dirZ)
      let diferenca = alvo - grupo.rotation.y
      diferenca = Math.atan2(Math.sin(diferenca), Math.cos(diferenca)) // menor caminho
      grupo.rotation.y += diferenca * Math.min(1, SUAVIDADE_GIRO * dt)

      velocidadeRef.current.velocidade = velocidade
      velocidadeRef.current.andando = true
      velocidadeRef.current.correndo = correr
    } else {
      velocidadeRef.current.velocidade = 0
      velocidadeRef.current.andando = false
      velocidadeRef.current.correndo = false
    }

    resolverColisoes(grupo.position, obstaculos.current)
    // moradores carregados também são sólidos (lista vazia = custo zero)
    if (CIRCULOS_NPCS.length > 0) resolverColisoes(grupo.position, CIRCULOS_NPCS)
  })

  return (
    <group ref={grupoRef} position={POSICAO_INICIAL}>
      <AparenciaJogador velocidadeRef={velocidadeRef} />
    </group>
  )
}