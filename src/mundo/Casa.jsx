import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'

export default function Casa({ modelo = 'casa_creme', position = [0, 0, 0], rotation = [0, 0, 0] }) {
  const { scene } = useGLTF(`/mundo/${modelo}.glb`)

  const copia3d = useMemo(() => {
    const copia = scene.clone(true)
    copia.traverse((objeto) => {
      if (objeto.isMesh) {
        objeto.castShadow = true
        objeto.receiveShadow = true
        objeto.material = objeto.material.clone()
        objeto.material.metalness = 0
        objeto.material.roughness = 0.9
        objeto.material.side = 0
      }
    })
    return copia
  }, [scene])

  return <primitive object={copia3d} position={position} rotation={rotation} />
}