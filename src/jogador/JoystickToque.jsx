import { useEffect, useRef, useState } from 'react'

const RAIO = 60 // raio do círculo do joystick, em pixels
const LIMITE_CORRIDA = 0.85 // empurrou até 85% da borda = corre

// Joystick flutuante: aparece onde o dedo toca na metade ESQUERDA da tela.
// Escreve o resultado em `entrada.current` com o formato { x, y, correr },
// o mesmo do useTeclado (y = -1 é "para frente").
export default function JoystickToque({ entrada }) {
  const [ativo, setAtivo] = useState(false)
  const [base, setBase] = useState({ x: 0, y: 0 }) // onde o dedo encostou
  const [bolinha, setBolinha] = useState({ x: 0, y: 0 }) // onde o dedo está
  const [ehToque, setEhToque] = useState(false)
  const idDoDedo = useRef(null)
  const centro = useRef({ x: 0, y: 0 })

  // só mostra em telas de toque (celular/tablet)
  useEffect(() => {
    setEhToque(window.matchMedia('(pointer: coarse)').matches)
  }, [])

  useEffect(() => {
    if (!ehToque) return

    function aoTocar(e) {
      // só a metade esquerda, e só se nenhum dedo estiver no joystick
      if (idDoDedo.current !== null) return
      if (e.clientX > window.innerWidth / 2) return
      idDoDedo.current = e.pointerId
      centro.current = { x: e.clientX, y: e.clientY }
      setBase({ x: e.clientX, y: e.clientY })
      setBolinha({ x: 0, y: 0 })
      setAtivo(true)
    }

    function aoMover(e) {
      if (e.pointerId !== idDoDedo.current) return
      let dx = e.clientX - centro.current.x
      let dy = e.clientY - centro.current.y
      const distancia = Math.hypot(dx, dy)
      if (distancia > RAIO) {
        dx = (dx / distancia) * RAIO // a bolinha não passa da borda
        dy = (dy / distancia) * RAIO
      }
      setBolinha({ x: dx, y: dy })
      const forca = Math.min(distancia / RAIO, 1)
      entrada.current.x = dx / RAIO
      entrada.current.y = dy / RAIO
      entrada.current.correr = forca >= LIMITE_CORRIDA
    }

    function aoSoltar(e) {
      if (e.pointerId !== idDoDedo.current) return
      idDoDedo.current = null
      entrada.current.x = 0
      entrada.current.y = 0
      entrada.current.correr = false
      setAtivo(false)
    }

    window.addEventListener('pointerdown', aoTocar)
    window.addEventListener('pointermove', aoMover)
    window.addEventListener('pointerup', aoSoltar)
    window.addEventListener('pointercancel', aoSoltar)
    return () => {
      window.removeEventListener('pointerdown', aoTocar)
      window.removeEventListener('pointermove', aoMover)
      window.removeEventListener('pointerup', aoSoltar)
      window.removeEventListener('pointercancel', aoSoltar)
    }
  }, [ehToque, entrada])

  if (!ehToque || !ativo) return null

  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', touchAction: 'none' }}>
      {/* círculo de fundo */}
      <div
        style={{
          position: 'absolute',
          left: base.x - RAIO,
          top: base.y - RAIO,
          width: RAIO * 2,
          height: RAIO * 2,
          borderRadius: '50%',
          background: 'rgba(255,255,255,0.25)',
          border: '2px solid rgba(255,255,255,0.6)',
        }}
      />
      {/* bolinha que segue o dedo */}
      <div
        style={{
          position: 'absolute',
          left: base.x + bolinha.x - 26,
          top: base.y + bolinha.y - 26,
          width: 52,
          height: 52,
          borderRadius: '50%',
          background: 'rgba(255,255,255,0.8)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
        }}
      />
    </div>
  )
}