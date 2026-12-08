import { useCallback, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  NPCS,
  RAIO_CARGA,
  RAIO_DESCARGA,
  RAIO_ATUALIZACAO,
  MAX_NPCS_CARREGADOS,
  posicaoDoNpc,
} from '../config/npcs'
import { OBSTACULOS_FIXOS, retangulosDoMapa } from '../config/colisao'
import Npc from './Npc'

// Decide QUAIS moradores ficam carregados (nunca todos de uma vez).
//
// Regras (valores em config/npcs.js):
//  • carrega o morador quando o jogador chega a RAIO_CARGA metros dele;
//  • descarrega quando o jogador passa de RAIO_DESCARGA (maior que o de carga,
//    para não ficar carregando e descarregando na borda);
//  • no máximo MAX_NPCS_CARREGADOS ao mesmo tempo (os mais próximos têm prioridade);
//  • `perto` (física e respiração ligadas) vale dentro de RAIO_ATUALIZACAO.
// A distância é conferida 2 vezes por segundo, não a cada quadro, e o React só
// é avisado quando alguma coisa realmente muda.
//
// Props:
//   grupoRef -> ref do grupo 3D do jogador (a posição é só LIDA daqui)
//   mapa     -> conteúdo do mapa.json (pode ser null no início)
//   aoMudarConversavel -> chamada SÓ quando muda o morador ao alcance de conversa
//                         (recebe o item de NPCS, ou null quando não há nenhum)
const INTERVALO_CHECAGEM = 0.5 // segundos
const FOLGA_PERTO = 2 // metros: histerese do "perto", evita liga/desliga na borda

export default function GerenciadorNpcs({ grupoRef, mapa, aoMudarConversavel }) {
  // Só moradores que já têm modelo VRM entregue e cuja loja existe no mapa.
  // A posição vem da loja real (nada de coordenada inventada).
  const moradores = useMemo(() => {
    if (!mapa) return []
    const lista = []
    for (const npc of NPCS) {
      if (!npc.modelo) continue
      const loja = mapa.casas.find((lugar) => lugar.tipo === 'loja' && lugar.id === npc.lojaId)
      if (!loja) {
        console.warn(`[NPC ${npc.id}] loja "${npc.lojaId}" não encontrada no mapa; morador ignorado`)
        continue
      }
      lista.push({ npc, ...posicaoDoNpc(npc, loja) })
    }
    return lista
  }, [mapa])

  // Obstáculos do cenário (os moradores evitam eles ao passear).
  const obstaculos = useMemo(
    () => (mapa ? [...OBSTACULOS_FIXOS, ...retangulosDoMapa(mapa.casas)] : OBSTACULOS_FIXOS),
    [mapa],
  )

  // Quem está ao alcance de conversa agora (no máximo um por vez).
  const avisarConversavel = useRef(aoMudarConversavel)
  avisarConversavel.current = aoMudarConversavel
  const emConversa = useRef(null)
  const aoMudarConversa = useCallback((id, ativo) => {
    if (ativo) emConversa.current = id
    else if (emConversa.current === id) emConversa.current = null
    else return
    const npc = emConversa.current ? NPCS.find((item) => item.id === emConversa.current) : null
    avisarConversavel.current?.(npc ?? null)
  }, [])

  // { idDoMorador: perto(boolean) } — só entra quem está carregado.
  const [estado, setEstado] = useState({})
  const estadoRef = useRef({})
  const acumulado = useRef(0)

  useFrame((_, delta) => {
    const jogador = grupoRef.current
    if (!jogador || moradores.length === 0) return

    acumulado.current += delta
    if (acumulado.current < INTERVALO_CHECAGEM) return
    acumulado.current = 0

    const { x, z } = jogador.position
    const anterior = estadoRef.current
    const proximo = {}

    // 1) quem já está carregado continua até passar do raio de descarga
    const candidatos = []
    for (const m of moradores) {
      const distancia = Math.hypot(x - m.x, z - m.z)
      if (m.npc.id in anterior) {
        if (distancia <= RAIO_DESCARGA) {
          const limite = anterior[m.npc.id] ? RAIO_ATUALIZACAO + FOLGA_PERTO : RAIO_ATUALIZACAO
          proximo[m.npc.id] = distancia <= limite
        }
      } else if (distancia <= RAIO_CARGA) {
        candidatos.push({ id: m.npc.id, distancia })
      }
    }

    // 2) novos moradores entram do mais perto para o mais longe, respeitando o teto
    candidatos.sort((a, b) => a.distancia - b.distancia)
    for (const c of candidatos) {
      if (Object.keys(proximo).length >= MAX_NPCS_CARREGADOS) break
      proximo[c.id] = c.distancia <= RAIO_ATUALIZACAO
    }

    // 3) só atualiza o React se algo mudou
    const idsAntes = Object.keys(anterior)
    const idsDepois = Object.keys(proximo)
    const mudou =
      idsAntes.length !== idsDepois.length ||
      idsDepois.some((id) => anterior[id] !== proximo[id])
    if (mudou) {
      estadoRef.current = proximo
      setEstado(proximo)
    }
  })

  return moradores
    .filter((m) => m.npc.id in estado)
    .map((m) => (
      <Npc
        key={m.npc.id}
        npc={m.npc}
        x={m.x}
        z={m.z}
        rot={m.rot}
        perto={estado[m.npc.id]}
        jogadorRef={grupoRef}
        obstaculos={obstaculos}
        aoMudarConversa={aoMudarConversa}
      />
    ))
}