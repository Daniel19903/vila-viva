// Dados do jogador vindos do servidor (única autoridade sobre o saldo).

// Devolve o saldo em MV (inteiro) ou null se o servidor não respondeu.
// Nunca inventa um valor: quem chama decide o que mostrar quando é null.
export async function obterSaldo() {
  const controle = new AbortController()
  const limite = setTimeout(() => controle.abort(), 4000) // não fica esperando para sempre
  try {
    const resposta = await fetch('/api/jogador/saldo', { signal: controle.signal })
    if (!resposta.ok) return null
    const dados = await resposta.json()
    return Number.isSafeInteger(dados.saldo) ? dados.saldo : null
  } catch {
    return null // servidor desligado, sem rede ou demorou demais
  } finally {
    clearTimeout(limite)
  }
}

// Chave que identifica UMA tentativa de compra. Se a resposta se perder e o
// jogador tentar de novo, a MESMA chave deve ser reenviada: o servidor reconhece
// e não cobra duas vezes. Cada nova compra usa uma chave nova.
export function novaChaveDeCompra() {
  const aleatorio =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
  return `compra-${aleatorio}`
}

// Pede ao servidor para comprar. O cliente manda só O QUE e QUANTO:
// preço, total e saldo são sempre decididos pelo servidor.
// Nunca lança erro. Devolve:
//   { ok: true,  resultado }                          compra feita (ou a mesma, repetida)
//   { ok: false, codigo, mensagem, detalhes, incerta } recusada ou sem resposta
// `incerta: true` = não sei se o servidor concluiu; reenvie com a MESMA chave.
export async function comprar(lojaId, itens, chaveUnica) {
  const controle = new AbortController()
  const limite = setTimeout(() => controle.abort(), 8000)
  try {
    const resposta = await fetch(`/api/lojas/${encodeURIComponent(lojaId)}/comprar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chaveUnica,
        itens: itens.map(({ produtoId, quantidade }) => ({ produtoId, quantidade })),
      }),
      signal: controle.signal,
    })

    let corpo = null
    try {
      corpo = await resposta.json()
    } catch {
      // resposta sem JSON válido
    }

    if (resposta.ok && corpo) return { ok: true, resultado: corpo }

    return {
      ok: false,
      codigo: corpo?.codigo ?? 'ERRO_DO_SERVIDOR',
      mensagem: corpo?.erro ?? 'Não foi possível concluir a compra.',
      detalhes: corpo?.detalhes ?? {},
      incerta: resposta.status >= 500, // erro interno: pode ou não ter gravado
    }
  } catch {
    return {
      ok: false,
      codigo: 'SEM_CONEXAO',
      mensagem: 'Sem resposta do servidor. Tente de novo.',
      detalhes: {},
      incerta: true,
    }
  } finally {
    clearTimeout(limite)
  }
}