import { useRef } from 'react'
import { useTeclado } from './useTeclado'

// Junta as fontes de movimento (teclado + joystick de toque) em uma só.
// Devolve:
//   - joystick: ref que o JoystickToque preenche
//   - ler(): função que o controlador chama a cada quadro e devolve { x, y, correr }
export function useEntrada() {
  const teclado = useTeclado()
  const joystick = useRef({ x: 0, y: 0, correr: false })
  const resultado = useRef({ x: 0, y: 0, correr: false })

  function ler() {
    const t = teclado.current
    const j = joystick.current
    // vence a fonte com mais intensidade (maior vetor)
    const forcaT = Math.hypot(t.x, t.y)
    const forcaJ = Math.hypot(j.x, j.y)
    const fonte = forcaJ > forcaT ? j : t
    resultado.current.x = fonte.x
    resultado.current.y = fonte.y
    resultado.current.correr = t.correr || j.correr
    return resultado.current
  }

  return { joystick, ler }
}