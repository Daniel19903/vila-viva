import { useState } from 'react'
import './hud.css'

// HUD da Moeda Vila.
// Só exibe o saldo recebido. Não calcula nem altera nada:
// o saldo oficial vem do servidor (única autoridade).
// saldo = null significa "o servidor ainda não confirmou": mostra "—".
export default function Hud({ saldo = null }) {
  const [semIcone, setSemIcone] = useState(false)
  const disponivel = Number.isSafeInteger(saldo)
  const texto = disponivel ? saldo.toLocaleString('pt-BR') : '—'

  return (
    <div
      className="hud"
      role="status"
      aria-label={disponivel ? `Saldo: ${texto} Moeda Vila` : 'Saldo indisponível'}
    >
      {!semIcone && (
        <img
          className="hud-icone"
          src="/ui/moeda_vila_icone.png"
          alt=""
          width="32"
          height="32"
          draggable="false"
          onError={() => setSemIcone(true)}
        />
      )}
      <span className="hud-valor">{texto}</span>
      <span className="hud-sigla">MV</span>
    </div>
  )
}