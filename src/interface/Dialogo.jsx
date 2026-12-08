import { useEffect, useState } from 'react'
import './dialogo.css'

// Conversa com um morador.
// Props:
//   npc         -> morador ao alcance da conversa (item de NPCS) ou null
//   aberto      -> o painel de conversa está aberto?
//   aoAbrir     -> abre o painel (botão "Conversar" ou tecla E)
//   aoFechar    -> fecha o painel (Até logo ou tecla Esc)
//   aoCatalogo  -> jogador escolheu "Catálogo"
//   aoMissoes   -> jogador escolheu "Missões" (opcional: sem ele, mostra um aviso)
// As falas vêm de config/npcs.js e não citam valores em MV. Qualquer número de
// recompensa ou preço virá do servidor, nunca daqui.
const AVISO_MISSOES = 'Ainda estou organizando uns trabalhos por aqui. Passe de novo em breve!'

export default function Dialogo({ npc, aberto, aoAbrir, aoFechar, aoCatalogo, aoMissoes }) {
  const [indice, setIndice] = useState(0)
  const [aviso, setAviso] = useState(null)

  // Cada vez que a conversa abre, recomeça da primeira fala.
  useEffect(() => {
    if (aberto) {
      setIndice(0)
      setAviso(null)
    }
  }, [aberto, npc?.id])

  // Atalhos de teclado: E abre, Esc fecha (só existe enquanto há um morador ao alcance).
  useEffect(() => {
    if (!npc) return undefined
    function aoTecla(evento) {
      if (evento.repeat) return
      if (evento.key === 'Escape' && aberto) {
        aoFechar()
      } else if ((evento.key === 'e' || evento.key === 'E') && !aberto) {
        aoAbrir()
      }
    }
    window.addEventListener('keydown', aoTecla)
    return () => window.removeEventListener('keydown', aoTecla)
  }, [npc, aberto, aoAbrir, aoFechar])

  if (!npc) return null

  if (!aberto) {
    return (
      <button type="button" className="dialogo__conversar" onClick={aoAbrir}>
        Conversar com {npc.nome}
        <span className="dialogo__tecla" aria-hidden="true">
          E
        </span>
      </button>
    )
  }

  const ultimaFala = indice >= npc.falas.length - 1
  const texto = aviso ?? npc.falas[indice]

  function escolherMissoes() {
    if (aoMissoes) aoMissoes(npc)
    else setAviso(AVISO_MISSOES)
  }

  return (
    <div className="dialogo" role="dialog" aria-label={`Conversa com ${npc.nome}`}>
      <div className="dialogo__cabecalho">
        <strong className="dialogo__nome">{npc.nome}</strong>
        <span className="dialogo__profissao">{npc.profissao}</span>
      </div>

      <p className="dialogo__fala">{texto}</p>

      <div className="dialogo__acoes">
        {aviso ? (
          <>
            <button type="button" className="dialogo__botao" onClick={() => setAviso(null)}>
              Voltar
            </button>
            <button type="button" className="dialogo__botao" onClick={aoFechar}>
              Até logo
            </button>
          </>
        ) : ultimaFala ? (
          <>
            <button
              type="button"
              className="dialogo__botao dialogo__botao--principal"
              onClick={() => aoCatalogo(npc)}
            >
              Catálogo
            </button>
            <button type="button" className="dialogo__botao" onClick={escolherMissoes}>
              Missões
            </button>
            <button type="button" className="dialogo__botao" onClick={aoFechar}>
              Até logo
            </button>
          </>
        ) : (
          <button
            type="button"
            className="dialogo__botao dialogo__botao--principal"
            onClick={() => setIndice((atual) => atual + 1)}
          >
            Continuar
          </button>
        )}
      </div>
    </div>
  )
}