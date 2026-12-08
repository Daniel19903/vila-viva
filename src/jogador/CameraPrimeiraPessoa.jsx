import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CAMERA_SENSIBILIDADE } from '../config/jogo'

// Câmera em PRIMEIRA PESSOA (os olhos do jogador).
// Props (as mesmas da câmera de terceira pessoa, então a troca no App é de uma linha):
//   alvoRef      -> ref do grupo do jogador (de onde lemos a posição)
//   anguloCamera -> ref que ESTE componente atualiza com o ângulo horizontal
//                   (o Jogador usa para andar "para onde a câmera olha")
// Controles:
//   PC:      arrastar com o botão esquerdo ou direito do mouse gira a visão
//   Celular: um dedo na metade DIREITA da tela gira (a esquerda é o joystick)
// Não usa "travar o mouse": assim os botões da vitrine e do diálogo continuam clicáveis.
// Altura dos olhos, em metros acima dos pés. Os moradores medem de 1,61 a 1,88 m
// (média 1,72), com os olhos em volta de 1,5 a 1,65 m. Ajuste aqui: menor = mais baixo.
const ALTURA_OLHOS = 1.5
const CAMPO_DE_VISAO = 70 // graus (a terceira pessoa usa 55)
const INCLINACAO_MAX = 1.2 // limite de olhar para cima/baixo, em radianos

// Balanço da cabeça ao andar (bem leve). Ponha BALANCO_AMPLITUDE = 0 para desligar.
const BALANCO_AMPLITUDE = 0.03 // metros de sobe-e-desce andando (corrida balança um pouco mais)
const BALANCO_PASSO = 2.2 // radianos por metro andado

export default function CameraPrimeiraPessoa({ alvoRef, anguloCamera }) {
  const { camera, gl } = useThree()
  // yaw = direção horizontal para onde se olha (começa olhando para -Z, como antes)
  const olhar = useRef({ yaw: Math.PI, inclinacao: 0 })
  const passo = useRef({ x: 0, z: 0, fase: 0, pronto: false })

  // campo de visão mais aberto enquanto esta câmera existe; devolve ao sair
  useEffect(() => {
    const fovAntigo = camera.fov
    camera.fov = CAMPO_DE_VISAO
    camera.rotation.order = 'YXZ' // gira primeiro para os lados, depois para cima/baixo
    camera.updateProjectionMatrix()
    return () => {
      camera.fov = fovAntigo
      camera.rotation.order = 'XYZ'
      camera.updateProjectionMatrix()
    }
  }, [camera])

  useEffect(() => {
    const canvas = gl.domElement
    canvas.style.touchAction = 'none' // evita rolagem/zoom da página

    let idDoDedo = null
    let anterior = { x: 0, y: 0 }

    function aoApertar(e) {
      // no celular, a metade esquerda é do joystick
      if (e.pointerType === 'touch' && e.clientX < window.innerWidth / 2) return
      if (idDoDedo !== null) return
      idDoDedo = e.pointerId
      anterior = { x: e.clientX, y: e.clientY }
      canvas.setPointerCapture?.(e.pointerId)
    }

    function aoMover(e) {
      if (e.pointerId !== idDoDedo) return
      const o = olhar.current
      // arrastar para a direita = olhar para a direita; para baixo = olhar para baixo
      o.yaw -= (e.clientX - anterior.x) * CAMERA_SENSIBILIDADE
      o.inclinacao = Math.max(
        -INCLINACAO_MAX,
        Math.min(INCLINACAO_MAX, o.inclinacao - (e.clientY - anterior.y) * CAMERA_SENSIBILIDADE),
      )
      anterior = { x: e.clientX, y: e.clientY }
    }

    function aoSoltar(e) {
      if (e.pointerId === idDoDedo) idDoDedo = null
    }

    function semMenu(e) {
      e.preventDefault() // botão direito não abre o menu do navegador
    }

    canvas.addEventListener('pointerdown', aoApertar)
    canvas.addEventListener('pointermove', aoMover)
    canvas.addEventListener('pointerup', aoSoltar)
    canvas.addEventListener('pointercancel', aoSoltar)
    canvas.addEventListener('contextmenu', semMenu)
    return () => {
      canvas.removeEventListener('pointerdown', aoApertar)
      canvas.removeEventListener('pointermove', aoMover)
      canvas.removeEventListener('pointerup', aoSoltar)
      canvas.removeEventListener('pointercancel', aoSoltar)
      canvas.removeEventListener('contextmenu', semMenu)
    }
  }, [gl])

  useFrame((_, delta) => {
    const jogador = alvoRef.current
    if (!jogador) return
    const o = olhar.current
    const p = passo.current
    const dt = Math.max(Math.min(delta, 0.05), 0.0001)

    // velocidade real (metros por segundo), para balançar só quando anda de verdade
    if (!p.pronto) {
      p.x = jogador.position.x
      p.z = jogador.position.z
      p.pronto = true
    }
    const andado = Math.hypot(jogador.position.x - p.x, jogador.position.z - p.z)
    p.x = jogador.position.x
    p.z = jogador.position.z
    const velocidade = Math.min(andado / dt, 12)
    p.fase += andado * BALANCO_PASSO
    const balanco = Math.sin(p.fase) * BALANCO_AMPLITUDE * Math.min(velocidade / 5, 1.4)

    camera.position.set(
      jogador.position.x,
      jogador.position.y + ALTURA_OLHOS + balanco,
      jogador.position.z,
    )
    // a câmera olha para -Z por padrão; somar PI alinha com o "yaw" do Jogador
    camera.rotation.set(o.inclinacao, o.yaw + Math.PI, 0)

    // mesma convenção da terceira pessoa: o Jogador anda para (sen yaw, cos yaw)
    anguloCamera.current = o.yaw
  })

  return null
}