import { useEffect, useRef } from 'react'

// Lê WASD (e setas) e Shift.
// Devolve um ref com o estado atual, sem causar re-render do React.
// Formato: { x, y, correr }
//   x: -1 (esquerda) a 1 (direita)
//   y: -1 (frente) a 1 (trás)   -> mesmo sinal do joystick de toque
//   correr: true enquanto Shift estiver pressionado
export function useTeclado() {
  const entrada = useRef({ x: 0, y: 0, correr: false })

  useEffect(() => {
    const teclas = new Set()

    function atualizar() {
      const x = (teclas.has('d') || teclas.has('arrowright') ? 1 : 0) -
                (teclas.has('a') || teclas.has('arrowleft') ? 1 : 0)
      const y = (teclas.has('s') || teclas.has('arrowdown') ? 1 : 0) -
                (teclas.has('w') || teclas.has('arrowup') ? 1 : 0)
      // na diagonal, normaliza para não andar mais rápido
      const tamanho = Math.hypot(x, y) || 1
      entrada.current.x = x / tamanho
      entrada.current.y = y / tamanho
      entrada.current.correr = teclas.has('shift')
    }

    function aoApertar(e) {
      teclas.add(e.key.toLowerCase())
      atualizar()
    }
    function aoSoltar(e) {
      teclas.delete(e.key.toLowerCase())
      atualizar()
    }
    function aoPerderFoco() {
      teclas.clear() // evita o personagem "andar sozinho" ao trocar de aba
      atualizar()
    }

    window.addEventListener('keydown', aoApertar)
    window.addEventListener('keyup', aoSoltar)
    window.addEventListener('blur', aoPerderFoco)
    return () => {
      window.removeEventListener('keydown', aoApertar)
      window.removeEventListener('keyup', aoSoltar)
      window.removeEventListener('blur', aoPerderFoco)
    }
  }, [])

  return entrada
}