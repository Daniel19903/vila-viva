import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'

export default function Vila() {
  const { scene } = useGLTF('/mundo/vila.glb')

  const modelo = useMemo(() => {
    const copia = scene.clone(true)
    copia.traverse((objeto) => {
      if (objeto.isMesh) {
        objeto.castShadow = true
        objeto.receiveShadow = true
        objeto.material = objeto.material.clone()
        objeto.material.metalness = 0
        objeto.material.roughness = 0.95
      }
    })
    return copia
  }, [scene])

  return <primitive object={modelo} />
}

useGLTF.preload('/mundo/vila.glb')