import { ArrowUpRight, Box, Download, Layers, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { SharedModel } from '../api/types'

function formatCount(count: number): string {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(count)
}

export function ModelCard({ model, index = 0 }: { model: SharedModel; index?: number }) {
  const partsCount = model.parts_count ?? model.parts?.length ?? 1

  return (
    <article className="model-card" style={{ animationDelay: `${index * 45}ms` }}>
      <Link className="model-card-link" to={`/models/${model.id}`} aria-label={`Open ${model.title}`}>
        <div className="model-card-image">
          {model.preview_url ? (
            <img src={model.preview_url} alt={`${model.title} preview`} loading="lazy" />
          ) : (
            <div className="preview-placeholder">
              <Box size={35} strokeWidth={1.2} />
              <span>OPEN REPLACEMENT PART</span>
            </div>
          )}
          <span className="model-number">PS / {String(model.id).padStart(4, '0')}</span>
          <span className="model-parts-tag">
            <Layers size={11} /> {partsCount} {partsCount === 1 ? 'part' : 'parts'}
          </span>
          {model.status !== 'ready' && (
            <span className={`model-status status-${model.status}`}>{model.status.replace('_', ' ')}</span>
          )}
          <span className="card-open"><ArrowUpRight size={17} /></span>
        </div>
        <div className="model-card-copy">
          <div className="model-card-title-row">
            <h3>{model.title}</h3>
            <span className="model-rating"><Star size={13} fill="currentColor" /> {model.average_rating?.toFixed(1) ?? '—'}</span>
          </div>
          <p>{model.category?.name ?? 'Uncategorized'} <span className="meta-separator">/</span> by {model.user?.name ?? 'Maker'}</p>
          <div className="model-card-meta">
            <span><Download size={13} /> {formatCount(model.download_count)}</span>
            <span>{model.ratings_count ?? 0} ratings</span>
          </div>
        </div>
      </Link>
    </article>
  )
}