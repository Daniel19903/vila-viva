import { useEffect, useState } from 'react'
import { estaDisponivel } from '../dados/produtos'
import './vitrine.css'

const DURACAO_SAIDA = 250 // ms, igual ao tempo da animação no CSS

function formatar(valor) {
  return valor.toLocaleString('pt-BR') + ' MV'
}

// Painel da loja próxima, no canto inferior direito.
// Props:
//   loja    -> resultado de obterLoja() (ou null quando não há loja perto)
//   cesta   -> retorno do useCesta()
//   compra  -> retorno do useCompra() (finalizar, enviando, aviso)
//   aoFechar-> chamado ao clicar no X
export default function Vitrine({ loja, cesta, compra, aoFechar }) {
  // guarda a última loja para o painel poder "sair suavemente"
  const [exibida, setExibida] = useState(loja)
  const [visivel, setVisivel] = useState(false)

  useEffect(() => {
    if (loja) {
      setExibida(loja)
      // espera um quadro para a animação de entrada acontecer
      const t = requestAnimationFrame(() => setVisivel(true))
      return () => cancelAnimationFrame(t)
    }
    setVisivel(false)
    const t = setTimeout(() => setExibida(null), DURACAO_SAIDA)
    return () => clearTimeout(t)
  }, [loja])

  if (!exibida) return null

  const itensDaLoja = cesta.itens.filter((i) => i.lojaId === exibida.id)
  const qtdNaLoja = itensDaLoja.reduce((s, i) => s + i.quantidade, 0)
  // Total só para mostrar: o servidor recalcula tudo com os preços do banco.
  const totalNaLoja = itensDaLoja.reduce((s, i) => s + i.preco * i.quantidade, 0)
  const aviso = compra.aviso?.lojaId === exibida.id ? compra.aviso : null

  return (
    <aside className={`vitrine ${visivel ? 'vitrine--aberta' : ''}`}>
      <header className="vitrine__topo">
        <div className="vitrine__avatar">{exibida.avatar}</div>
        <div className="vitrine__titulo">
          <h2>{exibida.nome}</h2>
          <p>
            {exibida.categoria} • {exibida.selo}
          </p>
          <span className="vitrine__proximo">✔ Estabelecimento próximo</span>
        </div>
        <button className="vitrine__fechar" onClick={aoFechar} aria-label="Fechar">
          ✕
        </button>
      </header>

      <h3 className="vitrine__subtitulo">Produtos disponíveis</h3>

      {exibida.produtos.length === 0 ? (
        <p className="vitrine__vazio">Esta loja abrirá o catálogo em breve.</p>
      ) : (
        <ul className="vitrine__lista">
          {exibida.produtos.map((p) => {
            const disponivel = estaDisponivel(p)
            const naCesta = itensDaLoja.find((i) => i.id === p.id)
            const noLimite = naCesta && naCesta.quantidade >= p.estoque
            return (
              <li key={p.id} className="vitrine__produto">
                <span className="vitrine__icone">{p.icone}</span>
                <div className="vitrine__info">
                  <strong>{p.nome}</strong>
                  <small>{formatar(p.preco)}</small>
                </div>
                <span
                  className={`vitrine__estado ${disponivel ? '' : 'vitrine__estado--esgotado'}`}
                >
                  {disponivel ? 'Disponível' : 'Esgotado'}
                </span>
                <button
                  className="vitrine__mais"
                  disabled={!disponivel || noLimite || compra.enviando}
                  onClick={() => cesta.adicionar(p, exibida.id)}
                  aria-label={`Adicionar ${p.nome}`}
                >
                  +
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <section className="vitrine__cesta">
        <div className="vitrine__cesta-topo">
          <span>🛒 Minha cesta</span>
          <span className="vitrine__contador">
            {qtdNaLoja} {qtdNaLoja === 1 ? 'produto' : 'produtos'}
          </span>
        </div>

        {itensDaLoja.map((i) => (
          <div key={i.id} className="vitrine__item">
            <span>
              {i.icone} {i.nome} × {i.quantidade}
            </span>
            <span>{formatar(i.preco * i.quantidade)}</span>
            <button
              onClick={() => cesta.remover(i.id)}
              disabled={compra.enviando}
              aria-label={`Remover ${i.nome}`}
            >
              −
            </button>
          </div>
        ))}

        <div className="vitrine__total">
          <span>Total</span>
          <strong>{formatar(totalNaLoja)}</strong>
        </div>

        {aviso && (
          <p
            className={`vitrine__aviso vitrine__aviso--${aviso.tipo}`}
            role={aviso.tipo === 'erro' ? 'alert' : 'status'}
          >
            {aviso.texto}
          </p>
        )}

        <button
          className="vitrine__comprar"
          disabled={qtdNaLoja === 0 || compra.enviando}
          onClick={() => compra.finalizar(exibida.id)}
        >
          {compra.enviando ? 'Comprando…' : 'Comprar'}
        </button>
      </section>
    </aside>
  )
}