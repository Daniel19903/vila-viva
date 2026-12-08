// Moradores e comerciantes da VILA VIVA.
//
// Regras deste arquivo:
//  • Cada morador é ligado a uma loja pelo MESMO id do mapa.json (lojaId).
//  • Nenhuma coordenada do mundo é escrita aqui: a posição é calculada a partir
//    da posição REAL da loja no mapa (x, z, rot). Se a loja mudar de lugar, o
//    morador acompanha.
//  • As falas NÃO citam preços, saldos nem recompensas. Valores em MV vêm só do
//    servidor, para não existir uma segunda fonte de números.
//  • Só vale o VRM que o usuário realmente entregou. Sem o arquivo (ou com
//    `modelo: null`), o morador simplesmente não aparece (nada de corpo provisório).

// ---------------------------------------------------------------------------
// Estratégia de carregamento (nunca os 16 ao mesmo tempo)
// ---------------------------------------------------------------------------
export const RAIO_CARGA = 30 // metros: começa a carregar o VRM
export const RAIO_DESCARGA = 40 // metros: descarrega e libera memória (> RAIO_CARGA evita liga/desliga na borda)
export const MAX_NPCS_CARREGADOS = 4 // teto de moradores carregados ao mesmo tempo
export const RAIO_ATUALIZACAO = 20 // metros: só dentro dele rodam física dos cabelos/roupas e respiração

// ---------------------------------------------------------------------------
// Colisão dos moradores
// ---------------------------------------------------------------------------
// Cada morador carregado coloca aqui um círculo { tipo: 'circulo', x, z, r }
// (o Npc.jsx adiciona ao carregar e remove ao descarregar). O Jogador lê esta
// lista e usa o mesmo resolverColisoes() que já trata fonte, coreto e muro.
export const RAIO_COLISAO_NPC = 0.45 // metros
export const CIRCULOS_NPCS = []

// ---------------------------------------------------------------------------
// Passeio: o morador sorteia um ponto numa área retangular em frente à loja,
// anda até lá, descansa um pouco e repete. A área é medida a partir do ponto
// padrão do morador, no referencial da loja:
//   de / ate           = ao longo da fachada, em metros (negativo = esquerda)
//   frenteMin/frenteMax = em direção à rua, em metros (0 = o ponto do morador)
//   velocidade = m/s | pausaMin / pausaMax = descanso entre trechos, em segundos
// Os destinos e o caminho evitam os obstáculos do colisao.js e outros moradores.
// Para um morador específico: `ronda: { ate: 1 }` muda só isso; `ronda: false` o
// deixa parado. Se esbarrar em algo, diminua a área.
// ---------------------------------------------------------------------------
export const RONDA_PADRAO = {
  de: -5,
  ate: 5,
  frenteMin: -0.5,
  frenteMax: 5.5,
  velocidade: 0.9,
  pausaMin: 4,
  pausaMax: 9,
}

// Conversa: o jogador a menos de RAIO_CONVERSA metros faz o morador parar e
// olhar para ele; só volta a andar quando o jogador passa de RAIO_CONVERSA_SAIDA.
export const RAIO_CONVERSA = 3
export const RAIO_CONVERSA_SAIDA = 4

// Ponto onde o morador fica, medido no referencial da LOJA (em metros):
//   frente = distância à frente da fachada, a partir do centro da loja
//            (a loja ocupa até ~3,75 m; 5,0 deixa o morador na calçada, fora da
//            área de colisão e debaixo da ponta do toldo)
//   lado   = deslocamento ao longo da fachada; positivo = direita de quem olha
//            a loja da rua (a porta fica em +2,7 e a vitrine em -1,3)
// Se na tela algum morador ficar mal posicionado, ajuste só estes dois números
// (ou use `ponto: { lado, frente }` no morador específico).
export const PONTO_PADRAO = { lado: 1.0, frente: 5.0 }

// Cada morador usa por padrão o VRM da pasta com o seu id:
//   /assets/npcs/<id>/<id>.vrm  (public\assets\npcs\<id>\<id>.vrm)
// Se o arquivo não existir, o jogo só avisa no console e o morador não aparece.
// Para trocar o arquivo, ponha `modelo: '/caminho.vrm'` no morador; para
// desligar um, `modelo: null`. `escala` ajusta a altura (1 = tamanho do arquivo).
const caminhoDoModelo = (id) => `/assets/npcs/${id}/${id}.vrm`
const BASE = { escala: 1 }

// Cada morador tem 3 falas, mostradas em sequência quando o jogador conversa:
//   1) apresentação  2) vida no bairro  3) gancho para o jogador
const MORADORES = [
  {
    id: 'tonho',
    nome: 'Tonho',
    profissao: 'Barbeiro',
    lojaId: 'barbearia-tonho',
    modelo: '/assets/npcs/tonho/tonho.vrm',
    falas: [
      'E aí, vizinho! Eu sou o Tonho. Aqui na barbearia se corta cabelo e se resolve o mundo.',
      'Cadeira cheia é sinal de bairro vivo. Quem vem cortar o cabelo sempre conta uma novidade.',
      'Passa de vez em quando. Já ouvi muita ideia boa de negócio sentado nessa cadeira.',
    ],
  },
  {
    id: 'lia',
    nome: 'Lia',
    profissao: 'Papeleira',
    lojaId: 'papelaria-lia',
    falas: [
      'Oi! Eu sou a Lia, da Papelaria. Caderno, caneta, cola e muita ideia saindo do papel.',
      'Muita gente do bairro começou um negócio num caderninho. Anotar é o primeiro passo.',
      'Se um dia você quiser planejar o seu empreendimento, uma folha em branco já ajuda.',
    ],
  },
  {
    id: 'rosa',
    nome: 'Rosa',
    profissao: 'Floricultora',
    lojaId: 'floricultura-rosa',
    falas: [
      'Bom dia, flor do dia! Eu sou a Rosa. Cuido das flores e de quem passa por aqui.',
      'Trabalho com outras mulheres do bairro: cada uma cuida de uma parte, e todas dividem o resultado.',
      'Sozinha a gente vai longe, mas junto a gente floresce. Foi assim que a floricultura nasceu.',
    ],
  },
  {
    id: 'lu',
    nome: 'Lu',
    profissao: 'Sorveteira',
    lojaId: 'sorveteria-lu',
    falas: [
      'Oi, oi! Eu sou a Lu. Aqui o dia esquenta e o sorvete resolve.',
      'No verão a fila dobra a esquina, e eu chamo uns jovens do bairro para ajudar. Primeiro emprego é coisa séria.',
      'Quem ensina um jovem a trabalhar faz a vila crescer. Pensa nisso enquanto passeia.',
    ],
  },
  {
    id: 'maria',
    nome: 'Dona Maria',
    profissao: 'Feirante e hortifrutigranjeira',
    lojaId: 'hortifruti-maria',
    falas: [
      'Bom dia! Eu sou a Dona Maria. Fruta fresquinha, vinda de gente que eu conheço pelo nome.',
      'Compro direto de pequenos produtores da região, e eles recebem um preço justo pelo que plantam.',
      'Comida boa e produtor bem pago: assim o bairro se sustenta. Dá uma olhada nas frutas da estação.',
    ],
  },
  {
    id: 'bia',
    nome: 'Bia',
    profissao: 'Estilista',
    lojaId: 'boutique-bia',
    falas: [
      'Oi, querido! Eu sou a Bia. A minha boutique é feita de roupa bonita e de histórias.',
      'Muita peça aqui é reaproveitada e ganha vida nova. Moda também pode cuidar do bairro.',
      'Quando você achar o seu estilo, volta aqui. Vestir bem também dá confiança para empreender.',
    ],
  },
  {
    id: 'edu',
    nome: 'Edu',
    profissao: 'Livreiro',
    lojaId: 'livraria-edu',
    falas: [
      'Olá! Eu sou o Edu, o livreiro. Aqui o silêncio é bom, mas a conversa também é bem-vinda.',
      'Tenho uns livros sobre como o dinheiro circula num bairro. Moeda que fica por aqui ajuda todo mundo.',
      'Quem entende como a economia local funciona toma decisões melhores. Leitura é investimento.',
    ],
  },
  {
    id: 'nino',
    nome: 'Nino',
    profissao: 'Pizzaiolo',
    lojaId: 'pizzaria-nino',
    falas: [
      'Ciao, vizinho! Eu sou o Nino. A massa é da família, o tomate é daqui de perto.',
      'Pizzaria boa vira ponto de encontro: aniversário, jogo, conversa de domingo.',
      'Uma mesa cheia dá trabalho para muita gente por trás: massa, entrega, cozinha. É o bairro girando.',
    ],
  },
  {
    id: 'helena',
    nome: 'Dra. Helena',
    profissao: 'Farmacêutica',
    lojaId: 'farmacia-bem-estar',
    falas: [
      'Boa tarde! Eu sou a Dra. Helena, da Farmácia Bem-Estar. Cuidar de quem mora aqui é a minha missão.',
      'Um bairro saudável trabalha melhor e cresce mais. Saúde também é desenvolvimento.',
      'Se precisar de uma orientação, é só chegar. E lembre de se cuidar enquanto cuida dos seus negócios.',
    ],
  },
  {
    id: 'ana',
    nome: 'Dona Ana',
    profissao: 'Padeira',
    lojaId: 'padaria-ana',
    falas: [
      'Bom dia! Eu sou a Dona Ana. O pão sai quentinho todo dia de manhã, e a vizinhança já sabe o horário.',
      'Esta padaria começou pequena e hoje dá trabalho a gente do bairro. A cada vez que cresce, mais gente cresce junto.',
      'Às vezes preciso levar encomendas para outros comércios. Se você puder dar uma mãozinha, o bairro agradece.',
    ],
  },
  {
    id: 'ze',
    nome: 'Seu Zé',
    profissao: 'Dono de mercado',
    lojaId: 'mercado-seu-ze',
    falas: [
      'Olá, freguês! Eu sou o Seu Zé. Aqui tem de tudo um pouco, e a conta é sempre na confiança.',
      'Os pães da Dona Ana chegam aqui toda manhã. Um comércio sustenta o outro, é assim que o bairro funciona.',
      'Prefiro comprar de fornecedor do bairro, mesmo que dê mais trabalho. O dinheiro fica por aqui.',
    ],
  },
  {
    id: 'julia',
    nome: 'Júlia',
    profissao: 'Costureira e estilista',
    lojaId: 'atelie-julia',
    falas: [
      'Oi! Eu sou a Júlia, do Ateliê. Aqui cada peça é feita sob medida, com calma e carinho.',
      'Dou aula de costura nos fins de semana. Quem aprende um ofício ganha independência.',
      'Se algum dia você quiser aprender, a agulha está aí. Todo mundo começa com um ponto só.',
    ],
  },
  {
    id: 'luna',
    nome: 'Luna',
    profissao: 'Artesã',
    lojaId: 'artesanato-luna',
    falas: [
      'Oi, tudo bem? Eu sou a Luna. Cada peça daqui nasceu de uma ideia e de um par de mãos.',
      'Trabalho com artesãos do bairro. Arte e cultura também sustentam famílias.',
      'Quando comprar algo feito à mão, repara no cuidado. Atrás de cada peça tem uma história.',
    ],
  },
  {
    id: 'joao',
    nome: 'João',
    profissao: 'Cafeicultor e dono de café',
    lojaId: 'cafe-joao',
    falas: [
      'Bom dia, vizinho! Eu sou o João. Café coado na hora e um cantinho para a prosa.',
      'Muito negócio do bairro nasceu numa conversa aqui no balcão. Café com ideia rende bem.',
      'Quando tiver um tempinho, senta e escuta. Todo dia alguém aparece com um plano novo.',
    ],
  },
  {
    id: 'rafa',
    nome: 'Rafa',
    profissao: 'Técnico de informática',
    lojaId: 'oficina-tech-rafa',
    falas: [
      'E aí! Eu sou o Rafa, da Oficina Tech. Se quebrou, a gente tenta consertar antes de jogar fora.',
      'Também ajudo o pessoal do bairro a aprender o básico do computador. Quem se conecta, avança.',
      'Conserto dá mais trabalho que comprar novo, mas faz sobrar recurso e ajuda o bairro. Pensa nisso.',
    ],
  },
  {
    id: 'cida',
    nome: 'Dona Cida',
    profissao: 'Orientadora do Centro de Oportunidades',
    lojaId: 'centro-oportunidades',
    falas: [
      'Seja bem-vindo ao Centro de Oportunidades! Eu sou a Dona Cida. Aqui a gente ajuda ideia a virar negócio.',
      'Recebo gente do bairro todos os dias: quem quer abrir um comércio, aprender um ofício ou trabalhar em grupo.',
      'A vila cresce quando cada morador cresce. Volte quando quiser conversar sobre o seu caminho.',
    ],
  },
]

export const NPCS = MORADORES.map((morador) => ({
  ...BASE,
  modelo: caminhoDoModelo(morador.id),
  ...morador,
}))

// Posição final do morador no mundo, a partir da loja real do mapa.json.
//   loja = { x, z, rot } (um item de mapa.casas com tipo 'loja')
// Usa a mesma rotação do three.js (rotação em Y): o ponto é medido no
// referencial da loja e girado junto com ela. O morador olha na mesma direção
// da fachada (para a rua).
export function posicaoDoNpc(npc, loja) {
  const { lado, frente } = { ...PONTO_PADRAO, ...npc.ponto }
  const seno = Math.sin(loja.rot)
  const cosseno = Math.cos(loja.rot)
  return {
    x: loja.x + lado * cosseno + frente * seno,
    z: loja.z - lado * seno + frente * cosseno,
    rot: loja.rot,
  }
}