import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import Casa from './mundo/Casa'
import Vila from './mundo/Vila'
import GerenciadorNpcs from './mundo/GerenciadorNpcs'
import MedidorDesempenho from './mundo/MedidorDesempenho'
import Jogador from './jogador/Jogador'
import CameraTerceiraPessoa from './jogador/CameraTerceiraPessoa'
import JoystickToque from './jogador/JoystickToque'
import { useEntrada } from './jogador/useEntrada'
import { useProximidade } from './jogador/useProximidade'
import Vitrine from './interface/Vitrine'
import Hud from './interface/Hud'
import Dialogo from './interface/Dialogo'
import { useCesta } from './interface/useCesta'
import { useSaldo } from './interface/useSaldo'
import { useCompra } from './interface/useCompra'
import { obterLoja } from './dados/produtos'

// Dentro do Canvas (useFrame só funciona lá): avisa o App quando a loja próxima muda.
function Proximidade({ grupoRef, mapa, aoMudar }) {
  useProximidade(grupoRef, mapa, aoMudar)
  return null
}

export default function App() {
  const [mapa, setMapa] = useState(null)
  const [lojaProxima, setLojaProxima] = useState(null)
  const [dadosLoja, setDadosLoja] = useState(null) // catálogo vindo do servidor
  const [fechada, setFechada] = useState(false) // jogador clicou no X
  const [versaoLoja, setVersaoLoja] = useState(0) // sobe a cada compra para recarregar o estoque
  const [npcConversavel, setNpcConversavel] = useState(null) // morador ao alcance de conversa
  const [dialogoAberto, setDialogoAberto] = useState(false)
  const [lojaForcada, setLojaForcada] = useState(null) // loja aberta pelo "Catálogo" do morador
  const entrada = useEntrada()
  const cesta = useCesta()
  const { saldo, atualizar: atualizarSaldo } = useSaldo()
  // depois de comprar (ou falhar), busca o saldo e o estoque reais no servidor
  const compra = useCompra(cesta, async () => {
    await atualizarSaldo()
    setVersaoLoja((v) => v + 1)
  })
  const grupoJogador = useRef()
  const anguloCamera = useRef(Math.PI)

  useEffect(() => {
    fetch('/mundo/mapa.json')
      .then((resposta) => resposta.json())
      .then(setMapa)
  }, [])

  // chamado só quando a loja próxima muda (não a cada quadro)
  const aoMudarLoja = useCallback((loja) => {
    setLojaProxima(loja)
    setFechada(false)
  }, [])

  // quem sai do alcance de conversa fecha o painel e a loja aberta pelo morador
  useEffect(() => {
    if (!npcConversavel) {
      setDialogoAberto(false)
      setLojaForcada(null)
    }
  }, [npcConversavel])

  // "Catálogo" do morador: abre a loja dele mesmo se o jogador estiver a mais de 6 m dela
  const abrirCatalogoDoMorador = useCallback(
    (npc) => {
      const loja = mapa?.casas.find((lugar) => lugar.tipo === 'loja' && lugar.id === npc.lojaId)
      if (!loja) return
      setLojaForcada(loja)
      setFechada(false)
      setDialogoAberto(false)
    },
    [mapa],
  )

  const lojaAtiva = lojaForcada ?? lojaProxima

  // busca o catálogo quando a loja muda ou depois de uma compra
  useEffect(() => {
    if (!lojaAtiva) {
      setDadosLoja(null)
      return
    }
    let valido = true // vira false se o jogador sair antes da resposta chegar
    obterLoja(lojaAtiva).then((dados) => {
      if (valido) setDadosLoja(dados)
    })
    return () => {
      valido = false
    }
  }, [lojaAtiva, versaoLoja])

  // com o painel de conversa aberto, a vitrine espera
  const lojaDaVitrine = lojaAtiva && !fechada && !dialogoAberto ? dadosLoja : null

  return (
    <>
      <Canvas shadows camera={{ position: [0, 5, 20], fov: 55, far: 600 }}>
        <color attach="background" args={['#bfe3ff']} />
        <ambientLight intensity={0.6} />
        <directionalLight
          position={[40, 60, 30]}
          intensity={1.3}
          castShadow
          shadow-mapSize={[4096, 4096]}
          shadow-camera-left={-95}
          shadow-camera-right={95}
          shadow-camera-top={95}
          shadow-camera-bottom={-95}
          shadow-camera-near={1}
          shadow-camera-far={300}
          shadow-bias={-0.0005}
          shadow-normalBias={0.05}
        />

        <Suspense fallback={null}>
          <Vila />
          {mapa &&
            mapa.casas.map((lugar) => (
              <Casa
                key={lugar.id}
                modelo={lugar.modelo}
                position={[lugar.x, 0.3, lugar.z]}
                rotation={[0, lugar.rot, 0]}
              />
            ))}
        </Suspense>

        <Jogador
          entrada={entrada}
          mapa={mapa}
          grupoRef={grupoJogador}
          anguloCamera={anguloCamera}
        />
        <CameraTerceiraPessoa alvoRef={grupoJogador} anguloCamera={anguloCamera} />
        <Proximidade grupoRef={grupoJogador} mapa={mapa} aoMudar={aoMudarLoja} />
        <GerenciadorNpcs
          grupoRef={grupoJogador}
          mapa={mapa}
          aoMudarConversavel={setNpcConversavel}
        />
        <MedidorDesempenho />
      </Canvas>

      <JoystickToque entrada={entrada.joystick} />
      <Hud saldo={saldo} />
      <Vitrine
        loja={lojaDaVitrine}
        cesta={cesta}
        compra={compra}
        aoFechar={() => {
          setFechada(true)
          setLojaForcada(null)
        }}
      />
      <Dialogo
        npc={npcConversavel}
        aberto={dialogoAberto}
        aoAbrir={() => setDialogoAberto(true)}
        aoFechar={() => setDialogoAberto(false)}
        aoCatalogo={abrirCatalogoDoMorador}
      />
    </>
  )
}