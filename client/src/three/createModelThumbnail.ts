import type * as Three from 'three'

// Square thumbnails so every card / preview is uniformly sized
const thumbnailWidth = 960
const thumbnailHeight = 960

export async function createModelThumbnail(file: File): Promise<Blob> {
  const [three, { STLLoader }, { OBJLoader }, { GLTFLoader }] = await Promise.all([
    import('three'),
    import('three/addons/loaders/STLLoader.js'),
    import('three/addons/loaders/OBJLoader.js'),
    import('three/addons/loaders/GLTFLoader.js'),
  ])

  let object: Three.Object3D
  const extension = file.name.split('.').pop()?.toLowerCase()

  if (extension === 'stl') {
    const geometry = new STLLoader().parse(await file.arrayBuffer())
    object = new three.Mesh(geometry, new three.MeshStandardMaterial())
  } else if (extension === 'obj') {
    object = new OBJLoader().parse(await file.text())
  } else if (extension === 'gltf' || extension === 'glb') {
    const buffer = await file.arrayBuffer()
    const gltf = await new Promise<{ scene: Three.Group }>((resolve, reject) => {
      new GLTFLoader().parse(buffer, '', resolve, reject)
    })
    object = gltf.scene
  } else {
    throw new Error('Choose an STL, OBJ, GLTF, or GLB model.')
  }

  const bounds = new three.Box3().setFromObject(object)
  const size = bounds.getSize(new three.Vector3())
  const largestDimension = Math.max(size.x, size.y, size.z)
  if (!Number.isFinite(largestDimension) || largestDimension <= 0) {
    object.traverse((child) => {
      if ('geometry' in child && child.geometry instanceof three.BufferGeometry) child.geometry.dispose()
    })
    throw new Error('The model has no measurable geometry.')
  }

  object.scale.multiplyScalar(2.4 / largestDimension)
  const center = bounds.getCenter(new three.Vector3()).multiplyScalar(2.4 / largestDimension)
  object.position.sub(center)
  const geometries = new Set<Three.BufferGeometry>()
  object.traverse((child) => {
    if (!('isMesh' in child) || !child.isMesh) return
    const mesh = child as Three.Mesh
    geometries.add(mesh.geometry)
    mesh.material = new three.MeshStandardMaterial({ color: '#64748b', roughness: 0.38, metalness: 0.16 })
  })

  const scene = new three.Scene()
  scene.background = new three.Color('#e9eee4')
  scene.add(object)
  scene.add(new three.HemisphereLight('#f7ffed', '#52625a', 2))

  const keyLight = new three.DirectionalLight('#ffffff', 3.3)
  keyLight.position.set(4, -5, 8)
  scene.add(keyLight)
  const fillLight = new three.DirectionalLight('#90ded5', 1.7)
  fillLight.position.set(-5, 3, 2)
  scene.add(fillLight)

  const camera = new three.PerspectiveCamera(38, thumbnailWidth / thumbnailHeight, 0.01, 1000)
  camera.up.set(0, 0, 1)
  camera.position.set(4.4, -6.2, 4.8)
  camera.lookAt(0, 0, 0)

  const renderer = new three.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(thumbnailWidth, thumbnailHeight)
  renderer.outputColorSpace = three.SRGBColorSpace
  renderer.toneMapping = three.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1

  try {
    renderer.render(scene, camera)
    return await new Promise<Blob>((resolve, reject) => {
      renderer.domElement.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('The browser could not export a model thumbnail.'))
      }, 'image/png')
    })
  } finally {
    object.traverse((child) => {
      if (!('isMesh' in child) || !child.isMesh) return
      const mesh = child as Three.Mesh
      if (Array.isArray(mesh.material)) mesh.material.forEach((material) => material.dispose())
      else mesh.material.dispose()
    })
    geometries.forEach((geometry) => geometry.dispose())
    renderer.dispose()
  }
}

