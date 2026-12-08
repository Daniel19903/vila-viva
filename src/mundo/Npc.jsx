// Um morador da VILA VIVA como personagem VRM.
//
// Este componente cuida do CORPO: carregar o .vrm, deixá-lo em pé de forma
// natural, respirar, passear pela área em frente à loja, parar e olhar para o
// jogador quando ele chega perto, e liberar a memória quando sai de cena. Quem
// decide QUANDO montar/desmontar (estratégia de carga) e ONDE fica o ponto do
// morador é o GerenciadorNpcs, usando config/npcs.js.
//
// Regras de desempenho:
//  • O arquivo original .vrm nunca é alterado; ele só é lido.
//  • Carregamento manual (sem useGLTF do drei, que guarda tudo em cache para
//    sempre) e descarte completo no desmonte: geometrias e texturas voltam a 0.
//  • Nada de estado do React por frame. Tudo abaixo roda só quando `perto` é
//    verdadeiro. Parado, o esqueleto atualiza a ~30 Hz (respiração e cabelos);
//    andando, a cada quadro, para o movimento ficar suave.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'
import {
  CIRCULOS_NPCS,
  RAIO_COLISAO_NPC,
  RAIO_CONVERSA,
  RAIO_CONVERSA_SAIDA,
  RONDA_PADRAO,
} from '../config/npcs'

// VRM nasce em T-pose (braços abertos). Esta pose baixa os braços uma vez só.
// Ângulos em radianos no eixo Z dos ossos normalizados do VRM.
const BRACO_RELAXADO = 1.25
const ANTEBRACO_RELAXADO = 0.12

// Respiração: balanço bem sutil do peito.
const RESPIRACAO_VELOCIDADE = 1.5 // radianos por segundo (um respiro a cada ~4 s)
const RESPIRACAO_AMPLITUDE = 0.012 // radianos

const PASSO_ATUALIZACAO = 1 / 30 // segundos entre atualizações paradas (≈30 Hz)
const PASSO_MAXIMO = 0.05 // evita "salto" da física depois de uma pausa

// Caminhada procedural (o VRM não traz animações).
// Convenção: o personagem olha para +Z; girar um osso em X com valor NEGATIVO
// leva a parte de baixo dele para a frente.
const CICLO_METROS = 1.2 // um ciclo completo (dois passos) a cada 1,2 m
const AMPLITUDE_COXA = 0.45
const AMPLITUDE_JOELHO = 0.6
const AMPLITUDE_BRACO = 0.35
const AMPLITUDE_QUADRIL = 0.02 // sobe e desce do corpo, em metros
const SUAVIDADE_MARCHA = 8 // quão rápido entra/sai da caminhada
const GIRO_VELOCIDADE = 6 // radianos por segundo ao virar
const GIRO_TOLERANCIA = 0.4 // só começa a andar quando já está virado para o destino

// Passeio
const DISTANCIA_MINIMA_TRECHO = 1.5 // metros
const MARGEM_OBSTACULO = 0.6 // folga entre o morador e qualquer obstáculo
const TENTATIVAS_DESTINO = 10
const PASSO_VERIFICACAO = 0.5 // metros entre os pontos testados no caminho

// Sombra: medida no F3, a sombra de 4 moradores custava ~220 mil triângulos e ~6 FPS.
// Por isso só projeta sombra quem está perto do jogador (liga a 10 m, desliga a 12 m).
const RAIO_SOMBRA = 10 // metros
const RAIO_SOMBRA_SAIDA = 12 // metros (histerese, evita piscar)

function osso(vrm, nome) {
  return vrm.humanoid.getNormalizedBoneNode(nome)
}

function girarX(vrm, nome, valor) {
  const no = osso(vrm, nome)
  if (no) no.rotation.x = valor
}

function aplicarPoseRelaxada(vrm) {
  const bracoEsq = osso(vrm, 'leftUpperArm')
  const bracoDir = osso(vrm, 'rightUpperArm')
  const antebracoEsq = osso(vrm, 'leftLowerArm')
  const antebracoDir = osso(vrm, 'rightLowerArm')
  if (bracoEsq) bracoEsq.rotation.z = -BRACO_RELAXADO
  if (bracoDir) bracoDir.rotation.z = BRACO_RELAXADO
  if (antebracoEsq) antebracoEsq.rotation.z = -ANTEBRACO_RELAXADO
  if (antebracoDir) antebracoDir.rotation.z = ANTEBRACO_RELAXADO
  vrm.update(0) // aplica a pose nos ossos reais uma vez
}

// Pernas e braços em oposição. fase = ângulo do ciclo; intensidade 0..1.
function aplicarMarcha(vrm, fase, intensidade, quadril) {
  const seno = Math.sin(fase)
  const cosseno = Math.cos(fase)
  girarX(vrm, 'leftUpperLeg', -AMPLITUDE_COXA * intensidade * seno)
  girarX(vrm, 'rightUpperLeg', AMPLITUDE_COXA * intensidade * seno)
  girarX(vrm, 'leftLowerLeg', AMPLITUDE_JOELHO * intensidade * Math.max(0, cosseno))
  girarX(vrm, 'rightLowerLeg', AMPLITUDE_JOELHO * intensidade * Math.max(0, -cosseno))
  girarX(vrm, 'leftUpperArm', AMPLITUDE_BRACO * intensidade * seno)
  girarX(vrm, 'rightUpperArm', -AMPLITUDE_BRACO * intensidade * seno)
  if (quadril) {
    quadril.osso.position.y = quadril.y + AMPLITUDE_QUADRIL * intensidade * Math.cos(2 * fase)
  }
}

function diferencaAngulo(destino, origem) {
  return Math.atan2(Math.sin(destino - origem), Math.cos(destino - origem))
}

function sortear(minimo, maximo) {
  return minimo + Math.random() * (maximo - minimo)
}

// Referencial da loja -> mundo.
//   d = deslocamento ao longo da fachada, f = deslocamento para a rua,
//   ambos a partir do ponto do morador (x, z). Mesma conta do posicaoDoNpc().
function paraMundo(x, z, rot, d, f) {
  const seno = Math.sin(rot)
  const cosseno = Math.cos(rot)
  return [x + d * cosseno + f * seno, z - d * seno + f * cosseno]
}

// O ponto (px, pz) está perto demais de algum obstáculo ou de outro morador?
function bloqueado(px, pz, obstaculos, proprio) {
  for (const o of obstaculos) {
    if (o.tipo === 'circulo') {
      if (Math.hypot(px - o.x, pz - o.z) < o.r + MARGEM_OBSTACULO) return true
    } else {
      const perto = Math.max(o.x - o.meioX, Math.min(px, o.x + o.meioX))
      const pertoZ = Math.max(o.z - o.meioZ, Math.min(pz, o.z + o.meioZ))
      if (Math.hypot(px - perto, pz - pertoZ) < MARGEM_OBSTACULO) return true
    }
  }
  for (const c of CIRCULOS_NPCS) {
    if (c === proprio) continue
    if (Math.hypot(px - c.x, pz - c.z) < c.r + RAIO_COLISAO_NPC + 0.2) return true
  }
  return false
}

// O caminho reto entre dois pontos do mundo está livre?
function caminhoLivre(ax, az, bx, bz, obstaculos, proprio) {
  const comprimento = Math.hypot(bx - ax, bz - az)
  const passos = Math.max(1, Math.ceil(comprimento / PASSO_VERIFICACAO))
  for (let i = 1; i <= passos; i += 1) {
    const t = i / passos
    if (bloqueado(ax + (bx - ax) * t, az + (bz - az) * t, obstaculos, proprio)) return false
  }
  return true
}

// Sorteia o próximo destino dentro da área do passeio. Devolve { d, f } ou null.
function sortearDestino(r, x, z, rot, ronda, obstaculos, proprio) {
  const [ax, az] = paraMundo(x, z, rot, r.d, r.f)
  for (let tentativa = 0; tentativa < TENTATIVAS_DESTINO; tentativa += 1) {
    const d = sortear(ronda.de, ronda.ate)
    const f = sortear(ronda.frenteMin, ronda.frenteMax)
    if (Math.hypot(d - r.d, f - r.f) < DISTANCIA_MINIMA_TRECHO) continue
    const [bx, bz] = paraMundo(x, z, rot, d, f)
    if (bloqueado(bx, bz, obstaculos, proprio)) continue
    if (!caminhoLivre(ax, az, bx, bz, obstaculos, proprio)) continue
    return { d, f }
  }
  return null
}

function novoEstadoRonda(rot, ronda) {
  return {
    d: 0, // posição na fachada, a partir do ponto do morador
    f: 0, // posição para a rua, a partir do ponto do morador
    dAlvo: 0,
    fAlvo: 0,
    andando: false,
    conversando: false, // jogador perto: para e olha para ele
    espera: ronda ? sortear(2, 5) : Infinity,
    yaw: rot, // olha para a rua
    fase: 0,
    mistura: 0, // 0 = parado, 1 = caminhada completa
  }
}

// props:
//   npc        = item de NPCS (usa npc.modelo, npc.escala, npc.id, npc.ronda)
//   x, z       = ponto do morador no mundo; rot = giro da loja (0 = olha para +z)
//   perto      = true quando o jogador está dentro de RAIO_ATUALIZACAO
//   jogadorRef = ref do grupo 3D do jogador (a posição é só LIDA daqui)
//   obstaculos = lista de colisão do cenário (config/colisao.js)
//   aoMudarConversa = (idDoMorador, ativo) chamada SÓ quando o jogador entra ou
//                     sai do alcance de conversa (não a cada quadro)
export default function Npc({ npc, x, z, rot, perto, jogadorRef, obstaculos, aoMudarConversa }) {
  const grupo = useRef(null)
  const vrmRef = useRef(null)
  const circuloRef = useRef(null)
  const quadrilRef = useRef(null)
  const pertoRef = useRef(perto)
  const sombraRef = useRef(false)
  const acumulado = useRef(0)
  const tempo = useRef(0)
  const gl = useThree((estado) => estado.gl)

  // `ronda: false` no morador = fica parado.
  const ronda = npc.ronda === false ? null : { ...RONDA_PADRAO, ...npc.ronda }
  const estadoRonda = useRef(novoEstadoRonda(rot, ronda))

  const aoMudarConversaRef = useRef(aoMudarConversa)

  pertoRef.current = perto
  aoMudarConversaRef.current = aoMudarConversa

  // Se o morador sair de cena durante a conversa, avisa que ela acabou.
  useEffect(
    () => () => {
      aoMudarConversaRef.current?.(npc.id, false)
    },
    [npc.id],
  )

  // Coloca o grupo no ponto do morador (e recomeça o passeio se o ponto mudar).
  useLayoutEffect(() => {
    estadoRonda.current = novoEstadoRonda(rot, ronda)
    grupo.current.position.set(x, 0, z)
    grupo.current.rotation.y = rot
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, z, rot])

  // Carrega ao montar e descarta ao desmontar (ou se o modelo mudar).
  useEffect(() => {
    if (!npc.modelo) return undefined
    let cancelado = false
    let vrm = null
    let circulo = null // colisão do morador (lida pelo Jogador)
    const inicio = performance.now()

    const carregador = new GLTFLoader()
    carregador.register((parser) => new VRMLoaderPlugin(parser))

    carregador.loadAsync(npc.modelo).then(
      (gltf) => {
        const carregado = gltf.userData.vrm
        if (!carregado) {
          console.warn(`[NPC ${npc.id}] o arquivo não é um VRM válido`)
          return
        }
        if (cancelado) {
          VRMUtils.deepDispose(carregado.scene)
          return
        }
        vrm = carregado

        // VRM 0.x olha para -Z; isto gira só ele. VRM 1.0 (o do VRoid atual) já olha para +Z.
        VRMUtils.rotateVRM0(vrm)
        // Tira vértices que não são usados e junta esqueletos repetidos.
        VRMUtils.removeUnnecessaryVertices(gltf.scene)
        VRMUtils.combineSkeletons(gltf.scene)
        // Malhas com esqueleto podem sumir da tela por engano; com no máximo 4
        // moradores carregados, desligar esse corte é barato e seguro.
        // A sombra do morador (só projeta, não recebe) liga no useFrame, só quando
        // o jogador está perto. Ao carregar, começa desligada.
        sombraRef.current = false
        vrm.scene.traverse((objeto) => {
          objeto.frustumCulled = false
          if (objeto.isMesh) objeto.castShadow = false
        })

        aplicarPoseRelaxada(vrm)
        vrmRef.current = vrm
        const quadril = osso(vrm, 'hips')
        quadrilRef.current = quadril ? { osso: quadril, y: quadril.position.y } : null
        grupo.current.add(vrm.scene)

        // O corpo só é sólido enquanto está carregado (e visível).
        circulo = {
          tipo: 'circulo',
          x: grupo.current.position.x,
          z: grupo.current.position.z,
          r: RAIO_COLISAO_NPC,
        }
        circuloRef.current = circulo
        CIRCULOS_NPCS.push(circulo)

        if (import.meta.env.DEV) {
          const { geometries, textures } = gl.info.memory
          console.info(
            `[NPC ${npc.id}] carregado em ${Math.round(performance.now() - inicio)} ms | ` +
              `memória da GPU: ${geometries} geometrias, ${textures} texturas`,
          )
        }
      },
      (erro) => {
        // Falha de um morador não pode derrubar o jogo.
        console.warn(`[NPC ${npc.id}] não foi possível carregar ${npc.modelo}`, erro)
      },
    )

    return () => {
      cancelado = true
      if (circulo) {
        const indice = CIRCULOS_NPCS.indexOf(circulo)
        if (indice >= 0) CIRCULOS_NPCS.splice(indice, 1)
        circuloRef.current = null
      }
      if (vrm) {
        vrm.scene.removeFromParent()
        VRMUtils.deepDispose(vrm.scene) // geometrias, materiais e texturas
        vrmRef.current = null
        quadrilRef.current = null
        if (import.meta.env.DEV) {
          const { geometries, textures } = gl.info.memory
          console.info(
            `[NPC ${npc.id}] descarregado | memória da GPU agora: ${geometries} geometrias, ${textures} texturas`,
          )
        }
      }
    }
  }, [npc.id, npc.modelo, gl])

  // Passeio + conversa + caminhada + respiração + física: só de perto.
  useFrame((_, delta) => {
    const vrm = vrmRef.current
    const corpo = grupo.current
    if (!vrm || !corpo || !pertoRef.current) return
    const dt = Math.min(delta, PASSO_MAXIMO)
    const r = estadoRonda.current
    const jogador = jogadorRef?.current?.position

    // --- 1) O jogador está perto para conversar? (histerese: entra a RAIO_CONVERSA, sai a _SAIDA) ---
    if (jogador) {
      const distancia = Math.hypot(jogador.x - corpo.position.x, jogador.z - corpo.position.z)
      const agora = distancia <= (r.conversando ? RAIO_CONVERSA_SAIDA : RAIO_CONVERSA)
      if (agora && !r.conversando) r.andando = false // para onde está
      if (!agora && r.conversando) r.espera = sortear(1.5, 3) // respira antes de voltar a andar
      if (agora !== r.conversando) aoMudarConversaRef.current?.(npc.id, agora)
      r.conversando = agora

      // Sombra só para quem está perto (com histerese).
      const querSombra = distancia <= (sombraRef.current ? RAIO_SOMBRA_SAIDA : RAIO_SOMBRA)
      if (querSombra !== sombraRef.current) {
        sombraRef.current = querSombra
        vrm.scene.traverse((objeto) => {
          if (objeto.isMesh) objeto.castShadow = querSombra
        })
      }
    }

    // --- 2) Para onde olhar e para onde ir ---
    let yawAlvo = rot // parado: olha para a rua
    if (r.conversando && jogador) {
      yawAlvo = Math.atan2(jogador.x - corpo.position.x, jogador.z - corpo.position.z)
    } else if (ronda) {
      if (!r.andando) {
        r.espera -= dt
        if (r.espera <= 0) {
          const destino = sortearDestino(r, x, z, rot, ronda, obstaculos ?? [], circuloRef.current)
          if (destino) {
            r.dAlvo = destino.d
            r.fAlvo = destino.f
            r.andando = true
          } else {
            r.espera = sortear(ronda.pausaMin, ronda.pausaMax) // sem caminho livre: espera mais um pouco
          }
        }
      }
      if (r.andando) {
        const [alvoX, alvoZ] = paraMundo(x, z, rot, r.dAlvo, r.fAlvo)
        yawAlvo = Math.atan2(alvoX - corpo.position.x, alvoZ - corpo.position.z)
      }
    }

    // --- 3) Vira suavemente e, já virado, anda em direção ao destino ---
    const diferenca = diferencaAngulo(yawAlvo, r.yaw)
    r.yaw += Math.sign(diferenca) * Math.min(Math.abs(diferenca), GIRO_VELOCIDADE * dt)

    let movendo = false
    if (r.andando && !r.conversando && Math.abs(diferenca) < GIRO_TOLERANCIA) {
      const faltaD = r.dAlvo - r.d
      const faltaF = r.fAlvo - r.f
      const falta = Math.hypot(faltaD, faltaF)
      const passoMetros = Math.min(falta, ronda.velocidade * dt)
      if (falta > 0.0001) {
        r.d += (faltaD / falta) * passoMetros
        r.f += (faltaF / falta) * passoMetros
      }
      movendo = true
      if (falta - passoMetros < 0.01) {
        r.andando = false
        r.espera = sortear(ronda.pausaMin, ronda.pausaMax)
      }
    }

    const [mundoX, mundoZ] = paraMundo(x, z, rot, r.d, r.f)
    corpo.position.x = mundoX
    corpo.position.z = mundoZ
    corpo.rotation.y = r.yaw
    if (circuloRef.current) {
      circuloRef.current.x = mundoX
      circuloRef.current.z = mundoZ
    }

    // --- 4) Esqueleto: a cada quadro andando; a ~30 Hz parado ---
    r.mistura += ((movendo ? 1 : 0) - r.mistura) * Math.min(1, SUAVIDADE_MARCHA * dt)
    if (!movendo && r.mistura < 0.002) r.mistura = 0
    const animando = movendo || r.mistura > 0

    acumulado.current += dt
    if (!animando && acumulado.current < PASSO_ATUALIZACAO) return
    const passo = Math.min(acumulado.current, PASSO_MAXIMO)
    acumulado.current = 0
    tempo.current += passo

    if (movendo) r.fase += (ronda.velocidade / CICLO_METROS) * Math.PI * 2 * dt
    aplicarMarcha(vrm, r.fase, r.mistura, quadrilRef.current)

    const respiro = Math.sin(tempo.current * RESPIRACAO_VELOCIDADE) * RESPIRACAO_AMPLITUDE
    const peito = osso(vrm, 'chest')
    if (peito) peito.rotation.x = respiro
    vrm.update(passo)
  })

  return <group ref={grupo} scale={npc.escala} />
}