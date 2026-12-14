import { ModelCard } from './ModelCard'
import type { SharedModel } from '../api/types'

export function ModelGrid({ models }: { models: SharedModel[] }) {
  return <div className="model-grid">{models.map((model, index) => <ModelCard key={model.id} model={model} index={index} />)}</div>
}

export function ModelGridSkeleton() {
  return <div className="model-grid" aria-label="Loading models">{[0, 1, 2, 3].map((item) => <div className="model-skeleton" key={item}><div className="skeleton-image" /><div className="skeleton-line" /><div className="skeleton-line short" /></div>)}</div>
}