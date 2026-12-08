import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CIRCULOS_NPCS } from '../config/npcs'

// Medidor de desempenho SÓ para desenvolvimento (npm run dev).
// Na versão publicada ele não faz nada. Tecla F3 mostra/esconde.
// Atualiza o texto 2 vezes por segundo, direto no DOM (sem estado do React).
//
// O que mostra:
//   FPS e pior quadro (ms) | chamadas de desenho e triângulos do último quadro
//   geometrias e texturas na GPU | moradores carregados | memória do JavaScript (Chrome)
const INTERVALO = 0.5 // segundos

export default function MedidorDesempenho() {
  const gl = useThree((estado) => estado.gl)
  const caixa = useRef(null)
  const visivel = useRef(true)
  const medida = useRef({ tempo: 0, quadros: 0, pior: 0 })

  useEffect(() => {
    if (!import.meta.env.DEV) return undefined
    const elemento = document.createElement('div')
    elemento.style.cssText =
      'position:fixed;right:8px;top:8px;z-index:50;padding:6px 8px;border-radius:6px;' +
      'background:rgba(0,0,0,.7);color:#9f9;font:12px/1.35 monospace;white-space:pre;pointer-events:none'
    document.body.appendChild(elemento)
    caixa.current = elemento

    function aoTecla(evento) {
      if (evento.key !== 'F3') return
      evento.preventDefault()
      visivel.current = !visivel.current
      elemento.style.display = visivel.current ? 'block' : 'none'
    }
    window.addEventListener('keydown', aoTecla)
    return () => {
      window.removeEventListener('keydown', aoTecla)
      elemento.remove()
      caixa.current = null
    }
  }, [])

  useFrame((_, delta) => {
    const elemento = caixa.current
    if (!elemento || !visivel.current) return
    const m = medida.current
    m.tempo += delta
    m.quadros += 1
    m.pior = Math.max(m.pior, delta)
    if (m.tempo < INTERVALO) return

    const { render, memory } = gl.info
    const memoriaJs = performance.memory
      ? `${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB`
      : 'n/d'
    elemento.textContent =
      `FPS ${Math.round(m.quadros / m.tempo)}  (pior quadro ${Math.round(m.pior * 1000)} ms)\n` +
      `desenhos ${render.calls}  triângulos ${render.triangles}\n` +
      `GPU: ${memory.geometries} geometrias, ${memory.textures} texturas\n` +
      `moradores carregados: ${CIRCULOS_NPCS.length}\n` +
      `memória JS: ${memoriaJs}`
    m.tempo = 0
    m.quadros = 0
    m.pior = 0
  })

  return null
}