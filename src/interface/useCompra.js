import { useRef, useState } from 'react'
import { comprar, novaChaveDeCompra } from '../dados/jogador'

const formatar = (valor) => valor.toLocaleString('pt-BR') + ' MV'

// Traduz o código de erro do servidor para uma frase que o jogador entende.
function textoDoErro(erro) {
  switch (erro.codigo) {
    case 'SALDO_INSUFICIENTE':
      return Number.isSafeInteger(erro.detalhes?.saldo) && Number.isSafeInteger(erro.detalhes?.necessario)
        ? `Saldo insuficiente: você tem ${formatar(erro.detalhes.saldo)} e precisa de ${formatar(erro.detalhes.necessario)}.`
        : 'Saldo insuficiente.'
    case 'PRODUTO_ESGOTADO':
    case 'ESTOQUE_INSUFICIENTE':
      return 'O estoque mudou. Ajuste a cesta e tente de novo.'
    case 'SEM_CONEXAO':
      return 'Sem resposta do servidor. Toque em Comprar de novo: nada será cobrado em duplicidade.'
    default:
      return erro.mensagem
  }
}

// Finaliza a compra da cesta no servidor.
//   cesta     -> retorno do useCesta()
//   aoAtualizar -> chamado depois de qualquer resposta que possa ter mudado
//                  saldo ou estoque (o App recarrega saldo e loja)
// Devolve { finalizar(lojaId), enviando, aviso } onde
//   aviso = { lojaId, tipo: 'ok' | 'erro', texto } ou null
export function useCompra(cesta, aoAtualizar) {
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState(null)
  const ocupado = useRef(false) // trava duplo clique (o estado demora um quadro)
  const tentativa = useRef(null) // { assinatura, chave } da última tentativa SEM resposta

  async function finalizar(lojaId) {
    if (ocupado.current) return
    const itens = cesta.itens.filter((i) => i.lojaId === lojaId)
    if (itens.length === 0) return

    ocupado.current = true
    setEnviando(true)
    setAviso(null)

    // Se a tentativa anterior ficou sem resposta e a cesta é a MESMA, reenvia a
    // mesma chave: o servidor reconhece e não cobra duas vezes.
    const assinatura = JSON.stringify(itens.map((i) => [i.id, i.quantidade]).sort())
    const chave =
      tentativa.current?.assinatura === assinatura ? tentativa.current.chave : novaChaveDeCompra()

    const resposta = await comprar(
      lojaId,
      itens.map((i) => ({ produtoId: i.id, quantidade: i.quantidade })),
      chave,
    )

    if (resposta.ok) {
      tentativa.current = null
      cesta.limpar()
      setAviso({ lojaId, tipo: 'ok', texto: `Compra concluída: ${formatar(resposta.resultado.total)}.` })
    } else {
      // sem resposta clara: guarda a chave para reenviar; recusa definitiva: chave nova depois
      tentativa.current = resposta.incerta ? { assinatura, chave } : null
      setAviso({ lojaId, tipo: 'erro', texto: textoDoErro(resposta) })
    }

    await aoAtualizar?.() // saldo e estoque reais (mostra a verdade mesmo se algo falhou)
    ocupado.current = false
    setEnviando(false)
  }

  return { finalizar, enviando, aviso }
}