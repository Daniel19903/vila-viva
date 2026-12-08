import { useState } from 'react'

// Cesta de compras (demonstrativa).
// Guarda os itens como lista: { id, nome, icone, preco, quantidade, estoque, lojaId }
// Regra: a cesta é de UMA loja por vez. Se o jogador adiciona um produto de
// outra loja, a cesta anterior é esvaziada (simples e fácil de entender).
//
// Este hook é só a lógica local. A compra de verdade (saldo, histórico)
// será validada no Node, na etapa do Banco Comunitário.
export function useCesta() {
  const [itens, setItens] = useState([])

  function adicionar(produto, lojaId) {
    setItens((atual) => {
      // outra loja: começa uma cesta nova
      const base = atual.length > 0 && atual[0].lojaId !== lojaId ? [] : atual
      const existente = base.find((i) => i.id === produto.id)

      if (existente) {
        // não passa do estoque
        if (existente.quantidade >= produto.estoque) return base
        return base.map((i) =>
          i.id === produto.id ? { ...i, quantidade: i.quantidade + 1 } : i,
        )
      }
      if (produto.estoque <= 0) return base
      return [
        ...base,
        {
          id: produto.id,
          nome: produto.nome,
          icone: produto.icone,
          preco: produto.preco,
          estoque: produto.estoque,
          lojaId,
          quantidade: 1,
        },
      ]
    })
  }

  function remover(produtoId) {
    setItens((atual) =>
      atual
        .map((i) => (i.id === produtoId ? { ...i, quantidade: i.quantidade - 1 } : i))
        .filter((i) => i.quantidade > 0),
    )
  }

  function limpar() {
    setItens([])
  }

  const quantidadeTotal = itens.reduce((soma, i) => soma + i.quantidade, 0)
  const total = itens.reduce((soma, i) => soma + i.preco * i.quantidade, 0)

  return { itens, adicionar, remover, limpar, quantidadeTotal, total }
}