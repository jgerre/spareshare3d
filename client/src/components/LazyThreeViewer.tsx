import { Suspense, lazy } from 'react'
import { LoaderCircle } from 'lucide-react'

const ThreeViewer = lazy(() => import('./ThreeViewer').then((module) => ({ default: module.ThreeViewer })))

export function LazyThreeViewer(props: { fileUrl?: string | null; fileType?: 'stl' | 'obj' | 'gltf' | 'glb' | null; demo?: boolean; label?: string; modelColor?: string }) {
  return <Suspense fallback={<div className="viewer-shell viewer-loading"><LoaderCircle className="spin" size={22} /></div>}><ThreeViewer {...props} /></Suspense>
}
