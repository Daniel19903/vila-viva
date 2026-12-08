import { RAIO_JOGADOR } from './jogo'

// --- Muro (medidas do bairro.py: MURO = 62, espessura 0.8) ---
export const MURO_POSICAO = 62
export const MURO_ESPESSURA = 0.8

// O centro do jogador nunca passa deste valor, em x ou em z.
export const LIMITE_MAPA = MURO_POSICAO - MURO_ESPESSURA / 2 - RAIO_JOGADOR

// --- Pegada das construções (base de pedra incluída) ---
// Casa: 7 x 6 m + base. Loja: 8 x 7 m + base.
export const PEGADA = {
  casa: { largura: 7.5, profundidade: 6.5 },
  loja: { largura: 8.5, profundidade: 7.5 },
}

// --- Obstáculos fixos do cenário ---
// circulo: centro (x, z) e raio r | retangulo: centro e meia-medida em cada eixo
export const OBSTACULOS_FIXOS = [
  { tipo: 'circulo', x: 0, z: 0, r: 3.8 }, // fonte da praça
  { tipo: 'circulo', x: 15, z: -15, r: 2.8 }, // coreto
  { tipo: 'retangulo', x: 11, z: 11, meioX: 1.6, meioZ: 0.8 }, // barracas da feira
  { tipo: 'retangulo', x: 19, z: 11, meioX: 1.6, meioZ: 0.8 },
  { tipo: 'retangulo', x: 11, z: 19, meioX: 1.6, meioZ: 0.8 },
  { tipo: 'retangulo', x: 19, z: 19, meioX: 1.6, meioZ: 0.8 },
  { tipo: 'retangulo', x: 46.5, z: 17, meioX: 1.3, meioZ: 1.3 }, // torre do parquinho
]

// Cria os retângulos das casas e lojas a partir do mapa.json
export function retangulosDoMapa(lugares) {
  const retangulos = []
  for (const lugar of lugares) {
    const pegada = PEGADA[lugar.tipo]
    if (!pegada) continue
    // casa virada de lado (giro de 90°) troca largura e profundidade
    const deLado = Math.abs(Math.sin(lugar.rot)) > 0.7
    const largura = deLado ? pegada.profundidade : pegada.largura
    const profundidade = deLado ? pegada.largura : pegada.profundidade
    retangulos.push({
      tipo: 'retangulo',
      x: lugar.x,
      z: lugar.z,
      meioX: largura / 2,
      meioZ: profundidade / 2,
    })
  }
  return retangulos
}

// Empurra o jogador (círculo) para fora dos obstáculos e do muro.
// Muda posicao.x e posicao.z diretamente.
export function resolverColisoes(posicao, obstaculos) {
  for (const o of obstaculos) {
    if (o.tipo === 'circulo') {
      const dx = posicao.x - o.x
      const dz = posicao.z - o.z
      const distancia = Math.hypot(dx, dz) || 0.0001
      const minimo = o.r + RAIO_JOGADOR
      if (distancia < minimo) {
        posicao.x = o.x + (dx / distancia) * minimo
        posicao.z = o.z + (dz / distancia) * minimo
      }
    } else {
      // ponto do retângulo mais próximo do jogador
      const proximoX = Math.max(o.x - o.meioX, Math.min(posicao.x, o.x + o.meioX))
      const proximoZ = Math.max(o.z - o.meioZ, Math.min(posicao.z, o.z + o.meioZ))
      const dx = posicao.x - proximoX
      const dz = posicao.z - proximoZ
      const distancia = Math.hypot(dx, dz)
      if (distancia >= RAIO_JOGADOR) continue
      if (distancia > 0.0001) {
        posicao.x = proximoX + (dx / distancia) * RAIO_JOGADOR
        posicao.z = proximoZ + (dz / distancia) * RAIO_JOGADOR
      } else {
        // centro dentro do retângulo: sai pelo lado mais curto
        const saidas = [
          [o.x + o.meioX - posicao.x, 'x', 1],
          [posicao.x - (o.x - o.meioX), 'x', -1],
          [o.z + o.meioZ - posicao.z, 'z', 1],
          [posicao.z - (o.z - o.meioZ), 'z', -1],
        ].sort((a, b) => a[0] - b[0])
        const [folga, eixo, sinal] = saidas[0]
        posicao[eixo] += sinal * (folga + RAIO_JOGADOR)
      }
    }
  }
  // limites do mapa: o muro
  posicao.x = Math.max(-LIMITE_MAPA, Math.min(LIMITE_MAPA, posicao.x))
  posicao.z = Math.max(-LIMITE_MAPA, Math.min(LIMITE_MAPA, posicao.z))
}