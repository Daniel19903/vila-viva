// Inspeção SOMENTE LEITURA dos arquivos .vrm dos moradores.
// Não altera, não copia e não otimiza nada: só lê o cabeçalho de cada arquivo
// e mostra o que importa para o jogo (versão, ossos, física, texturas, peso).
//
// Uso (na pasta vila-viva):
//   node inspecionar-vrms.mjs                      -> lê public\assets\npcs
//   node inspecionar-vrms.mjs caminho\da\pasta     -> lê outra pasta
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const PASTA = process.argv[2] ?? join('public', 'assets', 'npcs')

const OSSOS_OBRIGATORIOS = [
  'hips', 'spine', 'chest', 'head',
  'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm',
  'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg',
]

function acharVrms(pasta) {
  const achados = []
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) achados.push(...acharVrms(caminho))
    else if (nome.toLowerCase().endsWith('.vrm')) achados.push(caminho)
  }
  return achados
}

// Lê só o JSON e o bloco binário de um GLB (formato do .vrm).
function lerGlb(caminho) {
  const buffer = readFileSync(caminho)
  if (buffer.readUInt32LE(0) !== 0x46546c67) throw new Error('não é um GLB/VRM')
  let posicao = 12
  let json = null
  let bin = null
  while (posicao < buffer.length) {
    const tamanho = buffer.readUInt32LE(posicao)
    const tipo = buffer.readUInt32LE(posicao + 4)
    const dados = buffer.subarray(posicao + 8, posicao + 8 + tamanho)
    if (tipo === 0x4e4f534a) json = JSON.parse(dados.toString('utf8'))
    else if (tipo === 0x004e4942) bin = dados
    posicao += 8 + tamanho
  }
  return { json, bin, tamanhoArquivo: buffer.length }
}

// Largura x altura de uma imagem PNG ou JPEG embutida.
function dimensoes(bytes) {
  if (bytes.length > 24 && bytes.readUInt32BE(0) === 0x89504e47) {
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2
    while (i < bytes.length) {
      if (bytes[i] !== 0xff) { i += 1; continue }
      const marcador = bytes[i + 1]
      const tamanho = bytes.readUInt16BE(i + 2)
      if (marcador >= 0xc0 && marcador <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marcador)) {
        return [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)]
      }
      i += 2 + tamanho
    }
  }
  return [0, 0]
}

function inspecionar(caminho) {
  const { json, bin, tamanhoArquivo } = lerGlb(caminho)
  const ext = json.extensions ?? {}
  const vrm1 = ext.VRMC_vrm
  const vrm0 = ext.VRM

  let versao = 'desconhecida'
  let nome = ''
  let licenca = ''
  let ossos = []
  let molas = 0
  if (vrm1) {
    versao = `VRM ${vrm1.specVersion ?? '1.0'}`
    nome = vrm1.meta?.name ?? ''
    licenca = vrm1.meta?.licenseUrl ?? ''
    ossos = Object.keys(vrm1.humanoid?.humanBones ?? {})
    molas = (ext.VRMC_springBone?.springs ?? []).reduce((soma, m) => soma + (m.joints?.length ?? 0), 0)
  } else if (vrm0) {
    versao = `VRM ${vrm0.specVersion ?? '0.x'}`
    nome = vrm0.meta?.title ?? ''
    licenca = vrm0.meta?.licenseName ?? ''
    ossos = (vrm0.humanoid?.humanBones ?? []).map((osso) => osso.bone)
    molas = (vrm0.secondaryAnimation?.boneGroups ?? []).reduce((soma, g) => soma + (g.bones?.length ?? 0), 0)
  }
  const ossosFaltando = OSSOS_OBRIGATORIOS.filter((osso) => !ossos.includes(osso))

  // Texturas: dimensões de cada imagem e memória estimada na GPU (RGBA + mipmaps).
  let memoriaGpu = 0
  let maior = [0, 0]
  const imagens = json.images ?? []
  for (const imagem of imagens) {
    const vista = json.bufferViews?.[imagem.bufferView]
    if (!vista || !bin) continue
    const bytes = bin.subarray(vista.byteOffset ?? 0, (vista.byteOffset ?? 0) + vista.byteLength)
    const [largura, altura] = dimensoes(bytes)
    memoriaGpu += largura * altura * 4 * (4 / 3)
    if (largura * altura > maior[0] * maior[1]) maior = [largura, altura]
  }

  // Triângulos e altura aproximada (a partir dos acessores).
  let triangulos = 0
  let minY = Infinity
  let maxY = -Infinity
  for (const malha of json.meshes ?? []) {
    for (const primitiva of malha.primitives ?? []) {
      if (primitiva.indices !== undefined) triangulos += json.accessors[primitiva.indices].count / 3
      const posicao = json.accessors[primitiva.attributes?.POSITION]
      if (posicao?.min && posicao?.max) {
        minY = Math.min(minY, posicao.min[1])
        maxY = Math.max(maxY, posicao.max[1])
      }
    }
  }

  return {
    arquivo: relative(PASTA, caminho).split(sep).join('/'),
    MB: +(tamanhoArquivo / 1048576).toFixed(1),
    versao,
    nome,
    triangulos: Math.round(triangulos),
    malhas: (json.meshes ?? []).length,
    materiais: (json.materials ?? []).length,
    texturas: imagens.length,
    maiorTextura: maior.join('x'),
    gpuMB: Math.round(memoriaGpu / 1048576),
    molas,
    alturaAprox: Number.isFinite(minY) ? +(maxY - minY).toFixed(2) : 0,
    ossosFaltando: ossosFaltando.join(',') || '-',
    licenca: licenca ? 'sim' : 'vazia',
  }
}

const arquivos = acharVrms(PASTA).sort()
if (arquivos.length === 0) {
  console.log(`Nenhum .vrm encontrado em ${PASTA}`)
  process.exit(0)
}

const linhas = []
for (const arquivo of arquivos) {
  try {
    linhas.push(inspecionar(arquivo))
  } catch (erro) {
    linhas.push({ arquivo: relative(PASTA, arquivo), versao: `ERRO: ${erro.message}` })
  }
}

console.table(linhas)
const total = linhas.reduce((soma, l) => soma + (l.MB ?? 0), 0)
const piores = [...linhas].sort((a, b) => (b.gpuMB ?? 0) - (a.gpuMB ?? 0)).slice(0, 4)
const gpu4 = piores.reduce((soma, l) => soma + (l.gpuMB ?? 0), 0)
console.log(`\nArquivos: ${linhas.length} | Disco: ${total.toFixed(1)} MB`)
console.log(`Pior caso de texturas na GPU com 4 moradores ao mesmo tempo: ~${gpu4} MB`)
const avisos = linhas.filter((l) => (l.ossosFaltando && l.ossosFaltando !== '-') || l.versao?.startsWith('ERRO'))
if (avisos.length) {
  console.log('\nATENÇÃO:')
  for (const l of avisos) console.log(` - ${l.arquivo}: ${l.versao.startsWith('ERRO') ? l.versao : `faltam ossos ${l.ossosFaltando}`}`)
}