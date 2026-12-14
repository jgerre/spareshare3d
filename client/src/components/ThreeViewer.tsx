import { AlertTriangle, Box, LoaderCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { getModelViewerColor } from '../three/modelColor'

export interface ThreeViewerProps {
  fileUrl?: string | null
  fileType?: 'stl' | 'obj' | 'gltf' | 'glb' | null
  demo?: boolean
  label?: string
  modelColor?: string
}

export function ThreeViewer({ fileUrl, fileType = 'stl', demo = false, label = 'Interactive 3D model viewer', modelColor }: ThreeViewerProps) {
  const mountRef = useRef<HTMLDivElement>(null)
  const [loadState, setLoadState] = useState<{ url: string | null; loading: boolean; error: string | null }>({ url: null, loading: false, error: null })
  const loading = Boolean(fileUrl) && (loadState.url !== fileUrl || loadState.loading)
  const error = loadState.url === fileUrl ? loadState.error : null

  // If a specific modelColor is passed use that, otherwise read the global admin configured color
  const activeColor = modelColor ?? getModelViewerColor()

  useEffect(() => {
    const host = mountRef.current
    if (!host) return

    let active = true
    let animationFrame = 0
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#e9eee4')

    const width = host.clientWidth || 800
    const height = host.clientHeight || 520
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.01, 1000)
    camera.up.set(0, 0, 1)
    camera.position.set(4.4, -6.2, 4.8)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.1
    host.replaceChildren(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.06
    controls.target.set(0, 0, 0)
    controls.minDistance = 2
    controls.maxDistance = 12

    const grid = new THREE.GridHelper(5, 20, '#8b9b82', '#c7d0c2')
    grid.rotation.x = Math.PI / 2
    grid.position.z = -1.28
    scene.add(grid)
    scene.add(new THREE.HemisphereLight('#f7ffed', '#52625a', 2.0))

    const keyLight = new THREE.DirectionalLight('#ffffff', 3.3)
    keyLight.position.set(4, -5, 8)
    scene.add(keyLight)
    const fillLight = new THREE.DirectionalLight('#90ded5', 1.7)
    fillLight.position.set(-5, 3, 2)
    scene.add(fillLight)

    const material = new THREE.MeshStandardMaterial({ color: activeColor, roughness: 0.38, metalness: 0.16 })
    const loadedGeometries = new Set<THREE.BufferGeometry>()
    const loadedMaterials = new Set<THREE.Material>()
    let modelMesh: THREE.Mesh | undefined

    function addGeometry(geometry: THREE.BufferGeometry) {
      if (!active) {
        geometry.dispose()
        return
      }

      geometry.computeBoundingBox()
      const bounds = geometry.boundingBox
      if (bounds) {
        const size = new THREE.Vector3()
        bounds.getSize(size)
        const largestDimension = Math.max(size.x, size.y, size.z)
        if (largestDimension > 0) geometry.scale(2.4 / largestDimension, 2.4 / largestDimension, 2.4 / largestDimension)
        geometry.center()
      }
      geometry.computeVertexNormals()
      loadedGeometries.add(geometry)
      modelMesh = new THREE.Mesh(geometry, material)
      scene.add(modelMesh)
    }

    function addObject(object: THREE.Object3D) {
      if (!active) return
      const bounds = new THREE.Box3().setFromObject(object)
      const size = bounds.getSize(new THREE.Vector3())
      const largestDimension = Math.max(size.x, size.y, size.z)
      if (!Number.isFinite(largestDimension) || largestDimension <= 0) return

      const scale = 2.4 / largestDimension
      object.scale.multiplyScalar(scale)
      object.position.sub(bounds.getCenter(new THREE.Vector3()).multiplyScalar(scale))
      object.traverse((child) => {
        if (!('isMesh' in child) || !child.isMesh) return
        const mesh = child as THREE.Mesh
        loadedGeometries.add(mesh.geometry)
        if (Array.isArray(mesh.material)) mesh.material.forEach((existing) => loadedMaterials.add(existing))
        else loadedMaterials.add(mesh.material)
        mesh.material = material
      })
      scene.add(object)
    }

    if (fileUrl) {
      const onError = () => {
        if (active) setLoadState({ url: fileUrl, loading: false, error: 'Could not load this 3D model.' })
      }
      const onSuccess = () => {
        if (active) setLoadState({ url: fileUrl, loading: false, error: null })
      }

      if (fileType === 'obj') {
        const loader = new OBJLoader()
        loader.load(fileUrl, (object) => { addObject(object); onSuccess() }, undefined, onError)
      } else if (fileType === 'gltf' || fileType === 'glb') {
        const loader = new GLTFLoader()
        loader.load(fileUrl, (gltf) => { addObject(gltf.scene); onSuccess() }, undefined, onError)
      } else {
        const loader = new STLLoader()
        loader.load(fileUrl, (geometry) => { addGeometry(geometry); onSuccess() }, undefined, onError)
      }
    } else if (demo) {
      const demoGeometry = new THREE.TorusKnotGeometry(0.82, 0.24, 150, 28)
      demoGeometry.rotateX(Math.PI / 2)
      addGeometry(demoGeometry)
      if (modelMesh && modelMesh.material instanceof THREE.MeshStandardMaterial) modelMesh.material.color.set(activeColor)
    }

    const resizeObserver = new ResizeObserver(() => {
      if (!host.clientWidth || !host.clientHeight) return
      camera.aspect = host.clientWidth / host.clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(host.clientWidth, host.clientHeight)
    })
    resizeObserver.observe(host)

    function renderFrame() {
      animationFrame = requestAnimationFrame(renderFrame)
      if (demo && modelMesh) modelMesh.rotation.z += 0.0025
      controls.update()
      renderer.render(scene, camera)
    }

    renderFrame()

    return () => {
      active = false
      cancelAnimationFrame(animationFrame)
      resizeObserver.disconnect()
      controls.dispose()
      loadedGeometries.forEach((geometry) => geometry.dispose())
      loadedMaterials.forEach((loadedMaterial) => loadedMaterial.dispose())
      material.dispose()
      renderer.dispose()
      host.replaceChildren()
    }
  }, [activeColor, demo, fileType, fileUrl])

  return (
    <div className="viewer-shell" aria-label={label}>
      <div className="viewer-canvas" ref={mountRef} />
      {loading && <div className="viewer-overlay"><LoaderCircle className="spin" size={22} /><span>Loading 3D model</span></div>}
      {error && <div className="viewer-error"><AlertTriangle size={19} /><span>{error}</span></div>}
      {demo && <div className="viewer-caption"><Box size={14} /> PREVIEW BENCH</div>}
    </div>
  )
}
