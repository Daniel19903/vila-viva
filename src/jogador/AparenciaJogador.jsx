import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { ALTURA_JOGADOR, RAIO_JOGADOR } from '../config/jogo'

// Visual PROVISÓRIO do jogador (cápsula).
// Contrato com o controlador:
//   props: velocidadeRef -> ref com { velocidade, andando, correndo }
//   origem do modelo: nos PÉS, olhando para +Z
// O controlador cuida de posição e giro. Aqui só desenhamos.

// Primeira pessoa: a câmera fica DENTRO do corpo, então ele não é desenhado
// (nem projeta sombra). Para voltar a ver o corpo (câmera de terceira pessoa),
// troque para false.
const PRIMEIRA_PESSOA = true

export default function AparenciaJogador({ velocidadeRef }) {
  const corpo = useRef()

  // altura total = cilindro + duas meias-esferas
  const comprimentoCilindro = ALTURA_JOGADOR - RAIO_JOGADOR * 2

  useFrame((estado) => {
    if (!corpo.current || !velocidadeRef) return
    const { andando, correndo } = velocidadeRef.current
    // balanço leve só para dar sensação de passo
    const balanco = andando
      ? Math.sin(estado.clock.elapsedTime * (correndo ? 16 : 10)) * 0.04
      : 0
    corpo.current.position.y = balanco
  })

  if (PRIMEIRA_PESSOA) return null

  return (
    <group ref={corpo}>
      {/* capsula: a origem do grupo fica nos pés */}
      <mesh position={[0, ALTURA_JOGADOR / 2, 0]} castShadow>
        <capsuleGeometry args={[RAIO_JOGADOR, comprimentoCilindro, 6, 12]} />
        <meshStandardMaterial color="#e8643c" roughness={0.8} />
      </mesh>

      {/* "nariz" para enxergar para onde ele olha (+Z) */}
      <mesh position={[0, ALTURA_JOGADOR * 0.75, RAIO_JOGADOR]} castShadow>
        <boxGeometry args={[0.2, 0.2, 0.25]} />
        <meshStandardMaterial color="#fff1b0" roughness={0.8} />
      </mesh>
    </group>
  )
}