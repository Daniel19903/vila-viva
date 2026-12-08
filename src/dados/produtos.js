// Dados das lojas.
// Fonte principal: servidor Node (/api/lojas/:id), que é a autoridade.
// Reserva: os dados abaixo (mesmos produtos, preços e estoques de antes),
// usados só se o servidor estiver desligado. Preços em Moeda Vila (MV),
// valores demonstrativos, sem relação com dinheiro real.

const RESERVA = {
  'padaria-ana': {
    categoria: 'Padaria',
    selo: 'Produção Local',
    vendedor: 'Ana',
    avatar: '👩‍🍳',
    produtos: [
      { id: 'pao-frances', nome: 'Pão francês', descricao: 'Quentinho, saído do forno.', icone: '🥖', preco: 1, estoque: 40 },
      { id: 'bolo-chocolate', nome: 'Bolo de chocolate', descricao: 'Fatia generosa com cobertura.', icone: '🍰', preco: 18, estoque: 6 },
      { id: 'sonho-recheado', nome: 'Sonho recheado', descricao: 'Creme de baunilha.', icone: '🍩', preco: 5, estoque: 12 },
      { id: 'pao-queijo', nome: 'Pão de queijo', descricao: 'Porção com 6 unidades.', icone: '🧀', preco: 4, estoque: 0 },
    ],
  },
  'mercado-seu-ze': {
    categoria: 'Mercado',
    selo: 'Produtores Locais',
    vendedor: 'Seu Zé',
    avatar: '👨‍🌾',
    produtos: [
      { id: 'arroz', nome: 'Arroz 1 kg', descricao: 'Grãos selecionados.', icone: '🍚', preco: 6, estoque: 30 },
      { id: 'feijao', nome: 'Feijão 1 kg', descricao: 'Direto do produtor.', icone: '🫘', preco: 7, estoque: 25 },
      { id: 'leite', nome: 'Leite 1 L', descricao: 'Fresco, de fazenda da região.', icone: '🥛', preco: 5, estoque: 18 },
      { id: 'ovos', nome: 'Dúzia de ovos', descricao: 'Ovos caipiras.', icone: '🥚', preco: 9, estoque: 10 },
    ],
  },
}

function lojaEmBreve(loja) {
  return {
    id: loja.id,
    nome: loja.nome,
    categoria: 'Comércio local',
    selo: 'Em breve',
    vendedor: '',
    avatar: '🏪',
    produtos: [],
  }
}

function daReserva(loja) {
  const dados = RESERVA[loja.id]
  return dados ? { id: loja.id, nome: loja.nome, ...dados } : lojaEmBreve(loja)
}

// Devolve uma PROMESSA com os dados da loja.
// `loja` é o item do mapa.json (tem id e nome).
export async function obterLoja(loja) {
  if (!loja) return null
  try {
    const resposta = await fetch(`/api/lojas/${loja.id}`)
    if (resposta.ok) return await resposta.json()
    if (resposta.status === 404) return lojaEmBreve(loja) // loja sem catálogo
  } catch {
    // servidor desligado: cai na reserva
  }
  return daReserva(loja)
}

// Disponível = tem estoque.
export function estaDisponivel(produto) {
  return produto.estoque > 0
}