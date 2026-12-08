import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  ALTURA_JOGADOR,
  CAMERA_DISTANCIA,
  CAMERA_DISTANCIA_MIN,
  CAMERA_DISTANCIA_MAX,
  CAMERA_ALTURA_ALVO,
  CAMERA_SENSIBILIDADE,
  CAMERA_ANGULO_MIN,
  CAMERA_ANGULO_MAX,
} from '../config/jogo'

// Câmera de terceira pessoa.
// Props:
//   alvoRef      -> ref do grupo do jogador (de onde lemos a posição)
//   anguloCamera -> ref que ESTE componente atualiza com o ângulo horizontal
//                   (o Jogador usa para andar "para onde a câmera olha")
// Controles:
//   PC:      arrastar com o botão esquerdo ou direito gira; roda do mouse dá zoom
//   Celular: um dedo na metade DIREITA gira; pinça (dois dedos) dá zoom
export default function CameraTerceiraPessoa({ alvoRef, anguloCamera }) {
  const { camera, gl } = useThree()
  const estado = useRef({
    horizontal: Math.PI, // começa atrás do jogador (olhando para +Z... ajustável)
    vertical: 0.6, // inclinação: 0 = nível do chão, maior = mais de cima
    distancia: CAMERA_DISTANCIA,
  })
  const alvoSuave = useRef({ x: 0, y: 0, z: 0, pronto: false })

  useEffect(() => {
    const canvas = gl.domElement
    canvas.style.touchAction = 'none' // evita rolagem/zoom da página

    const dedos = new Map() // pointerId -> { x, y }
    let distanciaPinca = 0

    function limitar(valor, min, max) {
      return Math.max(min, Math.min(max, valor))
    }

    function aoApertar(e) {
      // no celular, a metade esquerda é do joystick
      if (e.pointerType === 'touch' && e.clientX < window.innerWidth / 2) return
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY })
      canvas.setPointerCapture?.(e.pointerId)
      if (dedos.size === 2) {
        const [a, b] = [...dedos.values()]
        distanciaPinca = Math.hypot(a.x - b.x, a.y - b.y)
      }
    }

    function aoMover(e) {
      const anterior = dedos.get(e.pointerId)
      if (!anterior) return
      const atual = { x: e.clientX, y: e.clientY }

      if (dedos.size === 1) {
        // um dedo/botão: gira
        const s = estado.current
        s.horizontal -= (atual.x - anterior.x) * CAMERA_SENSIBILIDADE
        s.vertical = limitar(
          s.vertical + (atual.y - anterior.y) * CAMERA_SENSIBILIDADE,
          CAMERA_ANGULO_MIN,
          CAMERA_ANGULO_MAX,
        )
      }
      dedos.set(e.pointerId, atual)

      if (dedos.size === 2) {
        // pinça: zoom
        const [a, b] = [...dedos.values()]
        const nova = Math.hypot(a.x - b.x, a.y - b.y)
        const s = estado.current
        s.distancia = limitar(
          s.distancia - (nova - distanciaPinca) * 0.02,
          CAMERA_DISTANCIA_MIN,
          CAMERA_DISTANCIA_MAX,
        )
        distanciaPinca = nova
      }
    }

    function aoSoltar(e) {
      dedos.delete(e.pointerId)
    }

    function aoRolar(e) {
      e.preventDefault()
      const s = estado.current
      s.distancia = limitar(
        s.distancia + e.deltaY * 0.01,
        CAMERA_DISTANCIA_MIN,
        CAMERA_DISTANCIA_MAX,
      )
    }

    function semMenu(e) {
      e.preventDefault() // botão direito não abre o menu do navegador
    }

    canvas.addEventListener('pointerdown', aoApertar)
    canvas.addEventListener('pointermove', aoMover)
    canvas.addEventListener('pointerup', aoSoltar)
    canvas.addEventListener('pointercancel', aoSoltar)
    canvas.addEventListener('wheel', aoRolar, { passive: false })
    canvas.addEventListener('contextmenu', semMenu)
    return () => {
      canvas.removeEventListener('pointerdown', aoApertar)
      canvas.removeEventListener('pointermove', aoMover)
      canvas.removeEventListener('pointerup', aoSoltar)
      canvas.removeEventListener('pointercancel', aoSoltar)
      canvas.removeEventListener('wheel', aoRolar)
      canvas.removeEventListener('contextmenu', semMenu)
    }
  }, [gl])

  useFrame((_, delta) => {
    const jogador = alvoRef.current
    if (!jogador) return
    const s = estado.current
    const dt = Math.min(delta, 0.05)

    // ponto que a câmera mira: altura do peito/cabeça
    const alvoX = jogador.position.x
    const alvoY = jogador.position.y + ALTURA_JOGADOR * CAMERA_ALTURA_ALVO
    const alvoZ = jogador.position.z

    // suaviza o seguimento (na primeira vez, já começa no lugar certo)
    const t = alvoSuave.current
    if (!t.pronto) {
      t.x = alvoX
      t.y = alvoY
      t.z = alvoZ
      t.pronto = true
    }
    const fator = 1 - Math.exp(-10 * dt)
    t.x += (alvoX - t.x) * fator
    t.y += (alvoY - t.y) * fator
    t.z += (alvoZ - t.z) * fator

    // posição da câmera em esfera ao redor do alvo
    const horizontalDist = Math.cos(s.vertical) * s.distancia
    camera.position.set(
      t.x + Math.sin(s.horizontal) * horizontalDist,
      t.y + Math.sin(s.vertical) * s.distancia,
      t.z + Math.cos(s.horizontal) * horizontalDist,
    )
    camera.lookAt(t.x, t.y, t.z)

    // direção em que a câmera "olha" (do lado oposto à posição dela)
    anguloCamera.current = s.horizontal + Math.PI
  })

  return null
}