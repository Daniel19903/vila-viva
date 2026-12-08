// PROTÓTIPO DESCARTÁVEL do criador de personagem (etapa 1).
// Nenhum arquivo do jogo importa este arquivo. Para remover tudo:
//   apagar prototipo-criador.html e a pasta src/criador
// O tonho.vrm é só LIDO (o navegador baixa o arquivo); nada é gravado em disco.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { VRMLoaderPlugin } from '@pixiv/three-vrm'

const URL_VRM = '/assets/npcs/tonho/tonho.vrm'
const ALVO_Y = 0.9 // altura (m) do ponto que a câmera olha
const MB = (bytes) => (bytes / 1048576).toFixed(1)
const media = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0)
const limitar = (v, min, max) => Math.min(max, Math.max(min, v))

const estado = {
  fase: 'vazio', // 'vazio' | 'carregando' | 'carregado' | 'descartando'
  renderer: null,
  scene: null,
  camera: null,
  vrm: null,
  quadro: 0,
  ultimo: 0,
  orbita: { yaw: 0, pitch: 0.1, raio: 4.2 },
  materiais: [], // { material, nome, tipo, textura, malhas:Set, classe, original:{cor,sombra} }
  contornos: new Set(),
  isolado: null,
  confirmado: false,
  ouvintes: new Set(), // ouvintes DA CENA (todos registrados por ouvirCena)
  snapshots: { antes: null, carregado: null, descartado: null },
  stats: { dt: [], cpu: [], upd: [], ultimaTela: 0 },
}
const ui = {}
let ouvintesPainel = 0

// ---------------------------------------------------------------- utilidades
function el(tag, atributos = {}, ...filhos) {
  const no = document.createElement(tag)
  for (const [chave, valor] of Object.entries(atributos)) {
    if (chave === 'style') Object.assign(no.style, valor)
    else no[chave] = valor
  }
  no.append(...filhos)
  return no
}

// Todo ouvinte da cena passa por aqui, então dá para contar e remover todos.
function ouvirCena(alvo, tipo, fn, opcoes) {
  alvo.addEventListener(tipo, fn, opcoes)
  estado.ouvintes.add({ alvo, tipo, fn, opcoes })
}
function removerOuvintesDaCena() {
  for (const o of estado.ouvintes) o.alvo.removeEventListener(o.tipo, o.fn, o.opcoes)
  estado.ouvintes.clear()
}
function ouvirPainel(alvo, tipo, fn) {
  alvo.addEventListener(tipo, fn)
  ouvintesPainel++
}

function aguardarQuadros(n) {
  return new Promise((resolve) => {
    let i = 0
    const passo = () => (++i >= n ? resolve() : requestAnimationFrame(passo))
    requestAnimationFrame(passo)
  })
}

function status(texto, classe = '') {
  ui.status.textContent = texto
  ui.status.className = 'aviso ' + classe
}

// ------------------------------------------------- coleta de recursos de uma cena
const CHAVES_TEXTURA = [
  'map', 'normalMap', 'emissiveMap', 'shadeMultiplyTexture', 'shadingShiftTexture',
  'matcapTexture', 'rimMultiplyTexture', 'outlineWidthMultiplyTexture', 'uvAnimationMaskTexture',
]
function materiaisDaMalha(malha) {
  return Array.isArray(malha.material) ? malha.material : [malha.material]
}
function texturasDoMaterial(mat) {
  const achadas = new Set()
  for (const k of CHAVES_TEXTURA) if (mat[k] && mat[k].isTexture) achadas.add(mat[k])
  if (mat.uniforms) {
    for (const u of Object.values(mat.uniforms)) if (u && u.value && u.value.isTexture) achadas.add(u.value)
  }
  return achadas
}
function colher(raiz) {
  const r = { objetos: 0, malhas: 0, skinned: 0, ossos: 0, geometrias: new Set(), materiais: new Set(), texturas: new Set() }
  raiz.traverse((o) => {
    r.objetos++
    if (o.isBone) r.ossos++
    if (!o.isMesh) return
    r.malhas++
    if (o.isSkinnedMesh) r.skinned++
    if (o.geometry) r.geometrias.add(o.geometry)
    for (const m of materiaisDaMalha(o)) {
      if (!m) continue
      r.materiais.add(m)
      for (const t of texturasDoMaterial(m)) r.texturas.add(t)
    }
  })
  return r
}
function bytesGeometria(g) {
  const dados = (a) => (a.array ?? a.data?.array)?.byteLength ?? 0
  let b = 0
  for (const a of Object.values(g.attributes)) b += dados(a)
  if (g.index) b += dados(g.index)
  for (const lista of Object.values(g.morphAttributes ?? {})) for (const a of lista) b += dados(a)
  return b
}
function bytesTextura(t) {
  const w = t.image?.width ?? 0
  const h = t.image?.height ?? 0
  return w * h * 4 * (t.generateMipmaps ? 4 / 3 : 1) // RGBA8 + mipmaps (ESTIMATIVA)
}

// ------------------------------------------------------------------ medições
function medir() {
  const { renderer, scene } = estado
  const c = colher(scene)
  let bytesGeo = 0
  for (const g of c.geometrias) bytesGeo += bytesGeometria(g)
  let bytesTex = 0
  for (const t of c.texturas) bytesTex += bytesTextura(t)
  const mem = performance.memory // só Chromium/Edge
  const info = renderer.info
  const L = (grupo, rotulo, valor) => ({ grupo, rotulo, valor })
  return {
    numeros: { geo: info.memory.geometries, tex: info.memory.textures, ouvintes: estado.ouvintes.size },
    linhas: [
      L('Medido', 'Geometrias na GPU (renderer.info)', info.memory.geometries),
      L('Medido', 'Texturas na GPU (renderer.info)', info.memory.textures),
      L('Medido', 'Programas de shader (renderer.info)', info.programs ? info.programs.length : 0),
      L('Medido', 'Chamadas de desenho (último quadro)', info.render.calls),
      L('Medido', 'Triângulos (último quadro)', info.render.triangles),
      L('Medido', 'Objetos na cena', c.objetos),
      L('Medido', 'Malhas / com esqueleto', `${c.malhas} / ${c.skinned}`),
      L('Medido', 'Ossos', c.ossos),
      L('Medido', 'Geometrias / materiais / texturas únicas', `${c.geometrias.size} / ${c.materiais.size} / ${c.texturas.size}`),
      L('Medido', 'Ouvintes de eventos da cena', estado.ouvintes.size),
      L('Medido', 'Ouvintes fixos do painel (não são da cena)', ouvintesPainel),
      L('Medido', 'Heap JS (MB, só Chromium, impreciso)', mem ? MB(mem.usedJSHeapSize) : 'indisponível'),
      L('Estimado', 'Texturas (MB, RGBA8 + mipmaps)', MB(bytesTex)),
      L('Estimado', 'Buffers de geometria (MB)', MB(bytesGeo)),
      L('Estimado', 'Total de GPU estimado (MB)', MB(bytesTex + bytesGeo)),
    ],
  }
}

function lerHeap() {
  const mem = performance.memory
  ui.heap.textContent = mem
    ? `Heap JS agora: ${MB(mem.usedJSHeapSize)} MB (só cai quando o navegador coleta lixo; pode demorar)`
    : 'Heap JS indisponível neste navegador.'
}

function mostrarSnapshots() {
  const { antes, carregado, descartado } = estado.snapshots
  ui.tbody.replaceChildren()
  const base = antes ?? carregado ?? descartado
  if (!base) return
  const cel = (s, i) => el('td', { className: 'mono', textContent: s ? String(s.linhas[i].valor) : '—' })
  let grupoAtual = null
  base.linhas.forEach((linha, i) => {
    if (linha.grupo !== grupoAtual) {
      grupoAtual = linha.grupo
      ui.tbody.append(
        el('tr', { className: 'grupo' }, el('td', { colSpan: 4, textContent: grupoAtual === 'Medido' ? 'MEDIDO (lido do navegador/three.js)' : 'ESTIMADO (calculado por nós)' })),
      )
    }
    ui.tbody.append(el('tr', {}, el('td', { textContent: linha.rotulo }), cel(antes, i), cel(carregado, i), cel(descartado, i)))
  })
}

// ------------------------------------------------------------- cena e câmera
function posicionarCamera() {
  const { yaw, pitch, raio } = estado.orbita
  estado.camera.position.set(
    Math.sin(yaw) * Math.cos(pitch) * raio,
    ALVO_Y + Math.sin(pitch) * raio,
    Math.cos(yaw) * Math.cos(pitch) * raio,
  )
  estado.camera.lookAt(0, ALVO_Y, 0)
}
function ajustarTamanho() {
  const { renderer, camera } = estado
  if (!renderer) return
  const w = Math.max(1, ui.area.clientWidth)
  const h = Math.max(1, ui.area.clientHeight)
  renderer.setSize(w, h)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}
function ligarOrbita(canvas) {
  let arrastando = false
  let x0 = 0
  let y0 = 0
  ouvirCena(canvas, 'pointerdown', (e) => {
    arrastando = true
    x0 = e.clientX
    y0 = e.clientY
    canvas.setPointerCapture(e.pointerId)
  })
  ouvirCena(canvas, 'pointermove', (e) => {
    if (!arrastando) return
    estado.orbita.yaw -= (e.clientX - x0) * 0.008
    estado.orbita.pitch = limitar(estado.orbita.pitch + (e.clientY - y0) * 0.005, -0.6, 1.0)
    x0 = e.clientX
    y0 = e.clientY
  })
  const soltar = () => { arrastando = false }
  ouvirCena(canvas, 'pointerup', soltar)
  ouvirCena(canvas, 'pointercancel', soltar)
  ouvirCena(
    canvas,
    'wheel',
    (e) => {
      e.preventDefault()
      estado.orbita.raio = limitar(estado.orbita.raio * (1 + Math.sign(e.deltaY) * 0.08), 1.5, 7)
    },
    { passive: false },
  )
}
function criarCena() {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setClearColor(0x1b1d23)
  ui.area.append(renderer.domElement)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30)
  const luz = new THREE.DirectionalLight(0xffffff, Math.PI)
  luz.position.set(1, 1, 1).normalize()
  const luzCostas = new THREE.DirectionalLight(0xffffff, Math.PI * 0.5)
  luzCostas.position.set(-1, 0.5, -1).normalize()
  scene.add(luz, luzCostas)
  Object.assign(estado, { renderer, scene, camera })
  estado.orbita = { yaw: 0, pitch: 0.1, raio: 4.2 }
  posicionarCamera()
  ajustarTamanho()
  ouvirCena(window, 'resize', ajustarTamanho)
  ligarOrbita(renderer.domElement)
}

// ---------------------------------------------------------------------- loop
function registrarQuadro(agora, dtMs, cpuMs, updMs) {
  const s = estado.stats
  s.dt.push(dtMs)
  s.cpu.push(cpuMs)
  s.upd.push(updMs)
  if (s.dt.length > 120) {
    s.dt.shift()
    s.cpu.shift()
    s.upd.shift()
  }
  if (agora - s.ultimaTela > 500) {
    s.ultimaTela = agora
    ui.vivo.textContent =
      `FPS: ${(1000 / (media(s.dt) || 1)).toFixed(0)}  |  CPU por quadro (update + render): ${media(s.cpu).toFixed(2)} ms` +
      `  |  só vrm.update: ${media(s.upd).toFixed(2)} ms  (medido; NÃO inclui tempo de GPU)`
  }
}
function ciclo(agora) {
  estado.quadro = requestAnimationFrame(ciclo)
  const dtMs = Math.max(0, agora - estado.ultimo)
  estado.ultimo = agora
  const t0 = performance.now()
  if (estado.vrm) estado.vrm.update(Math.min(dtMs / 1000, 0.05))
  const t1 = performance.now()
  posicionarCamera()
  estado.renderer.render(estado.scene, estado.camera)
  const t2 = performance.now()
  registrarQuadro(agora, dtMs, t2 - t0, t1 - t0)
}

// ------------------------------------------------- identificação dos materiais
function ehContorno(m) {
  return m.isOutline === true || /\(Outline\)\s*$/i.test(m.name ?? '')
}
function sugerirClasse(nome) {
  if (/hair|cabelo/i.test(nome)) return 'cabelo'
  if (/skin|pele/i.test(nome)) return 'pele'
  return 'outro'
}
function dimensao(textura) {
  const i = textura?.image
  return i && i.width ? `${i.width}×${i.height}` : 'sem textura'
}
function inventariarMateriais() {
  const mapa = new Map()
  estado.contornos.clear()
  estado.vrm.scene.traverse((o) => {
    if (!o.isMesh) return
    for (const m of materiaisDaMalha(o)) {
      if (!m) continue
      if (ehContorno(m)) {
        estado.contornos.add(m)
        continue
      }
      let reg = mapa.get(m)
      if (!reg) {
        reg = {
          material: m,
          nome: m.name || '(sem nome)',
          tipo: m.type,
          textura: dimensao(m.map),
          malhas: new Set(),
          classe: sugerirClasse(m.name || ''),
          original: {
            cor: m.color ? m.color.clone() : null,
            sombra: m.shadeColorFactor ? m.shadeColorFactor.clone() : null,
          },
        }
        mapa.set(m, reg)
      }
      reg.malhas.add(o)
    }
  })
  estado.materiais = [...mapa.values()]
}

function contarClasse(classe) {
  return estado.materiais.filter((r) => r.classe === classe && r.original.cor).length
}
function podeConfirmar() {
  return contarClasse('pele') > 0 && contarClasse('cabelo') > 0
}
function restaurarCores() {
  for (const reg of estado.materiais) {
    if (reg.original.cor) reg.material.color.copy(reg.original.cor)
    if (reg.original.sombra && reg.material.shadeColorFactor) reg.material.shadeColorFactor.copy(reg.original.sombra)
  }
  ui.corPele.value = '#ffffff'
  ui.corCabelo.value = '#ffffff'
}
function desconfirmar() {
  if (estado.confirmado) restaurarCores()
  estado.confirmado = false
  ui.corPele.disabled = true
  ui.corCabelo.disabled = true
  ui.btnRestaurar.disabled = true
  ui.btnConfirmar.disabled = !podeConfirmar()
  ui.resumo.textContent = podeConfirmar()
    ? 'Confira cada material com "Isolar" e confirme.'
    : 'Falta classificar pelo menos 1 material como Pele e 1 como Cabelo.'
}
function confirmar() {
  if (!podeConfirmar()) return
  estado.confirmado = true
  ui.corPele.disabled = false
  ui.corCabelo.disabled = false
  ui.btnRestaurar.disabled = false
  ui.btnConfirmar.disabled = true
  ui.resumo.textContent = `Confirmado: ${contarClasse('pele')} material(is) de pele e ${contarClasse('cabelo')} de cabelo. Cores liberadas.`
}
function aplicarCores() {
  if (!estado.confirmado) return
  const tom = { pele: new THREE.Color(ui.corPele.value), cabelo: new THREE.Color(ui.corCabelo.value) }
  for (const reg of estado.materiais) {
    if (reg.classe === 'outro' || !reg.original.cor) continue
    // Multiplica o tom sobre a cor ORIGINAL (branco = como veio do arquivo).
    reg.material.color.copy(reg.original.cor).multiply(tom[reg.classe])
    if (reg.original.sombra && reg.material.shadeColorFactor) {
      reg.material.shadeColorFactor.copy(reg.original.sombra).multiply(tom[reg.classe])
    }
  }
}
function isolar(reg) {
  const todas = []
  estado.vrm.scene.traverse((o) => { if (o.isMesh) todas.push(o) })
  if (estado.isolado === reg) {
    for (const m of todas) m.visible = true
    estado.isolado = null
  } else {
    for (const m of todas) m.visible = reg.malhas.has(m)
    estado.isolado = reg
  }
  for (const r of estado.materiais) r.botao.textContent = estado.isolado === r ? 'Mostrar tudo' : 'Isolar'
}
function montarTabelaMateriais() {
  ui.materiais.replaceChildren()
  const th = (t) => el('th', { textContent: t })
  const corpo = el('tbody')
  for (const reg of estado.materiais) {
    const select = el('select')
    for (const [valor, rotulo] of [['pele', 'Pele'], ['cabelo', 'Cabelo'], ['outro', 'Outro']]) {
      select.append(el('option', { value: valor, textContent: rotulo }))
    }
    if (!reg.original.cor) reg.classe = 'outro'
    select.value = reg.classe
    select.disabled = !reg.original.cor
    select.addEventListener('change', () => {
      reg.classe = select.value
      desconfirmar()
    })
    reg.botao = el('button', { textContent: 'Isolar' })
    reg.botao.addEventListener('click', () => isolar(reg))
    corpo.append(
      el(
        'tr',
        {},
        el('td', { className: 'mono', textContent: reg.nome, title: reg.nome }),
        el('td', { textContent: `${reg.tipo.replace('Material', '')}, ${reg.textura}` }),
        el('td', { textContent: String(reg.malhas.size) }),
        el('td', {}, select),
        el('td', {}, reg.botao),
      ),
    )
  }
  ui.materiais.append(
    el('div', { className: 'mono', textContent: `${estado.materiais.length} materiais (contornos ignorados: ${estado.contornos.size}). A classe é só uma SUGESTÃO pelo nome.` }),
    el('table', {}, el('thead', {}, el('tr', {}, th('Material'), th('Tipo, textura'), th('Malhas'), th('Classe'), th(''))), corpo),
  )
  desconfirmar()
}

// -------------------------------------------------------------------- descarte
function liberarObjeto(raiz) {
  const c = colher(raiz)
  raiz.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose() })
  for (const g of c.geometrias) g.dispose()
  for (const m of c.materiais) m.dispose()
  for (const t of c.texturas) {
    t.dispose()
    if (t.image && typeof t.image.close === 'function') t.image.close() // libera o ImageBitmap
  }
}
async function desmontar(medirDepois) {
  cancelAnimationFrame(estado.quadro)
  estado.quadro = 0
  removerOuvintesDaCena()
  if (estado.vrm) {
    estado.scene.remove(estado.vrm.scene)
    liberarObjeto(estado.vrm.scene)
    estado.vrm = null
  }
  estado.materiais = []
  estado.contornos.clear()
  estado.isolado = null
  estado.confirmado = false
  ui.materiais.replaceChildren()
  ui.corPele.disabled = true
  ui.corCabelo.disabled = true
  ui.corPele.value = '#ffffff'
  ui.corCabelo.value = '#ffffff'
  ui.btnConfirmar.disabled = true
  ui.btnRestaurar.disabled = true
  ui.resumo.textContent = '—'
  ui.vivo.textContent = '—'
  if (estado.renderer) {
    if (medirDepois) {
      estado.renderer.render(estado.scene, estado.camera) // quadro vazio, para o renderer.info atualizar
      estado.snapshots.descartado = medir()
    }
    // por último: o renderer não pode ser medido depois de liberado
    estado.renderer.dispose()
    estado.renderer.forceContextLoss()
    estado.renderer.domElement.remove()
  }
  estado.renderer = null
  estado.scene = null
  estado.camera = null
}

// ------------------------------------------------------------ carregar/descartar
function atualizarBotoes() {
  const f = estado.fase
  ui.btnCarregar.disabled = f !== 'vazio'
  ui.btnDescartar.disabled = f !== 'carregado'
  ui.btnFrente.disabled = f !== 'carregado'
  ui.btnCostas.disabled = f !== 'carregado'
}
async function carregar() {
  if (estado.fase !== 'vazio') return
  estado.fase = 'carregando'
  estado.snapshots = { antes: null, carregado: null, descartado: null }
  atualizarBotoes()
  status('Preparando o renderizador…')
  criarCena()
  estado.renderer.render(estado.scene, estado.camera) // quadro vazio
  estado.snapshots.antes = medir()
  mostrarSnapshots()
  try {
    status('Baixando e lendo o tonho.vrm (somente leitura)…')
    const loader = new GLTFLoader()
    loader.register((parser) => new VRMLoaderPlugin(parser))
    const gltf = await loader.loadAsync(URL_VRM)
    const vrm = gltf.userData.vrm
    if (!vrm) throw new Error('O arquivo foi lido, mas não tem dados VRM.')
    vrm.scene.traverse((o) => { o.frustumCulled = false })
    estado.vrm = vrm
    estado.scene.add(vrm.scene)
    inventariarMateriais()
    montarTabelaMateriais()
    ui.info.textContent =
      `VRM versão ${vrm.meta?.metaVersion ?? '?'} — ${vrm.meta?.name ?? '(sem nome)'} — ` +
      `juntas de física: ${vrm.springBoneManager?.joints?.size ?? '?'}`
    estado.stats = { dt: [], cpu: [], upd: [], ultimaTela: 0 }
    estado.ultimo = performance.now()
    estado.quadro = requestAnimationFrame(ciclo)
    await aguardarQuadros(3)
    estado.snapshots.carregado = medir()
    mostrarSnapshots()
    estado.fase = 'carregado'
    status('Carregado. Confira os materiais antes de mudar cores.', 'ok')
  } catch (erro) {
    console.error(erro)
    await desmontar(false)
    estado.fase = 'vazio'
    status('Falha ao carregar: ' + erro.message, 'erro')
  }
  atualizarBotoes()
}
async function descartar() {
  if (estado.fase !== 'carregado') return
  estado.fase = 'descartando'
  atualizarBotoes()
  status('Descartando…')
  await desmontar(true)
  mostrarSnapshots()
  estado.fase = 'vazio'
  const n = estado.snapshots.descartado.numeros
  if (n.geo === 0 && n.tex === 0 && n.ouvintes === 0) {
    status('Descarte conferido: geometrias, texturas e ouvintes da cena estão em 0.', 'ok')
  } else {
    status(`ATENÇÃO: sobrou algo (geometrias ${n.geo}, texturas ${n.tex}, ouvintes ${n.ouvintes}). Veja a tabela.`, 'erro')
  }
  atualizarBotoes()
}

// ----------------------------------------------------------------------- painel
const CSS = `
#app{display:flex;height:100%}
#painel{width:clamp(320px,38vw,480px);flex:none;overflow:auto;box-sizing:border-box;padding:14px;background:#14161c;border-right:1px solid #2b2f3a;font-size:13px;line-height:1.45}
#area{flex:1;min-width:0;position:relative}
#area canvas{display:block;touch-action:none;cursor:grab}
@media (max-width:800px){#app{flex-direction:column-reverse}#painel{width:auto;height:55%;border-right:0;border-top:1px solid #2b2f3a}}
h1{font-size:16px;margin:0 0 4px}
h2{font-size:13px;margin:16px 0 6px;color:#9fb3ff}
button{background:#2d3550;color:#e8eaf0;border:1px solid #46517a;border-radius:6px;padding:6px 10px;margin:0 6px 6px 0;cursor:pointer}
button:disabled{opacity:.4;cursor:not-allowed}
table{border-collapse:collapse;width:100%}
td,th{border-bottom:1px solid #262a35;padding:3px 6px;text-align:left;vertical-align:top}
th{color:#9aa3b8;font-weight:600}
.grupo td{color:#9fb3ff;font-weight:600;padding-top:10px}
.mono{font-family:ui-monospace,Consolas,monospace;font-size:11px;word-break:break-all}
.aviso{background:#2a2433;border:1px solid #5a4a78;border-radius:6px;padding:6px 8px;margin:6px 0}
.aviso.ok{border-color:#3f7a3f;color:#8be28b}
.aviso.erro{border-color:#8a3f3f;color:#ff8f8f}
`

function montarPainel() {
  document.head.append(el('style', { textContent: CSS }))
  ui.painel = el('div', { id: 'painel' })
  ui.area = el('div', { id: 'area' })
  document.getElementById('raiz').append(el('div', { id: 'app' }, ui.painel, ui.area))

  ui.status = el('div', { className: 'aviso', textContent: 'Pronto. Nenhum arquivo foi lido ainda.' })
  ui.btnCarregar = el('button', { textContent: 'Carregar Tonho' })
  ui.btnDescartar = el('button', { textContent: 'Descartar', disabled: true })
  ui.btnFrente = el('button', { textContent: 'Frente', disabled: true })
  ui.btnCostas = el('button', { textContent: 'Costas', disabled: true })
  ui.btnHeap = el('button', { textContent: 'Ler heap agora' })
  ui.heap = el('div', { className: 'mono', textContent: '' })
  ui.vivo = el('div', { className: 'mono', textContent: '—' })
  ui.info = el('div', { className: 'mono', textContent: '' })
  ui.materiais = el('div')
  ui.resumo = el('div', { className: 'mono', textContent: '—' })
  ui.btnConfirmar = el('button', { textContent: 'Confirmar classificação', disabled: true })
  ui.corPele = el('input', { type: 'color', value: '#ffffff', disabled: true })
  ui.corCabelo = el('input', { type: 'color', value: '#ffffff', disabled: true })
  ui.btnRestaurar = el('button', { textContent: 'Restaurar cores originais', disabled: true })
  ui.tbody = el('tbody')

  const th = (t) => el('th', { textContent: t })
  ui.painel.append(
    el('h1', { textContent: 'Protótipo do criador (descartável)' }),
    el('div', { className: 'mono', textContent: 'O tonho.vrm é só lido. Nada é gravado. Arraste para girar, roda do mouse para zoom.' }),
    ui.status,
    ui.btnCarregar, ui.btnDescartar, ui.btnFrente, ui.btnCostas, ui.btnHeap,
    ui.heap,
    ui.info,
    el('h2', { textContent: 'Desempenho ao vivo' }),
    ui.vivo,
    el('h2', { textContent: '1) Identificação dos materiais (obrigatória antes de colorir)' }),
    ui.materiais,
    ui.resumo,
    ui.btnConfirmar,
    el('h2', { textContent: '2) Cores (tom multiplicado sobre a textura; branco = original)' }),
    el('div', {}, 'Pele: ', ui.corPele, '  Cabelo: ', ui.corCabelo),
    ui.btnRestaurar,
    el('h2', { textContent: '3) Contadores' }),
    el('table', {}, el('thead', {}, el('tr', {}, th('Contador'), th('Antes'), th('Depois de carregar'), th('Depois de descartar'))), ui.tbody),
    el('div', {
      className: 'mono',
      textContent:
        'Estimado = RGBA8 + 1/3 de mipmaps; a GPU real pode usar menos (compressão) ou mais (alinhamento). ' +
        'Heap JS só cai depois que o navegador coleta lixo. Os programas de shader só liberam ao fim, junto com o renderizador.',
    }),
  )

  ouvirPainel(ui.btnCarregar, 'click', carregar)
  ouvirPainel(ui.btnDescartar, 'click', descartar)
  ouvirPainel(ui.btnFrente, 'click', () => { estado.orbita.yaw = 0 })
  ouvirPainel(ui.btnCostas, 'click', () => { estado.orbita.yaw = Math.PI })
  ouvirPainel(ui.btnHeap, 'click', lerHeap)
  ouvirPainel(ui.btnConfirmar, 'click', confirmar)
  ouvirPainel(ui.btnRestaurar, 'click', restaurarCores)
  ouvirPainel(ui.corPele, 'input', aplicarCores)
  ouvirPainel(ui.corCabelo, 'input', aplicarCores)
}

montarPainel()