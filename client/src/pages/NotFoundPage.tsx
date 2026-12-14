import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return <section className="not-found"><p className="eyebrow">404 / OFF THE MAP</p><h1>Not in the index<span className="heading-stop">.</span></h1><Link className="text-link" to="/"><ArrowLeft size={15} /> Return to discovery</Link></section>
}