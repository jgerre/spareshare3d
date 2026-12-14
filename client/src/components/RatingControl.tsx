import { Star } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiErrorMessage } from '../api/errors'
import { useCurrentUser, useRateModel } from '../api/queries'

export function RatingControl({ modelId, ownerId, average, count }: { modelId: number; ownerId: number; average: number | null; count: number }) {
  const { data: user } = useCurrentUser()
  const rate = useRateModel(modelId)
  const [selected, setSelected] = useState(0)

  async function sendRating(value: number) {
    setSelected(value)
    try {
      await rate.mutateAsync(value)
    } catch {
      return
    }
  }

  return (
    <section className="rating-panel" aria-label="Model rating">
      <div><span className="rating-score">{average?.toFixed(1) ?? '—'}</span><span className="rating-count">/ {count} ratings</span></div>
      {user?.id === ownerId ? <span className="rating-count">Owners cannot rate their own models.</span> : user ? (
        <div className="star-picker" aria-label="Rate from one to five stars">
          {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" aria-label={`Rate ${value} out of 5`} title={`${value} stars`} onClick={() => void sendRating(value)} disabled={rate.isPending}><Star size={20} fill={value <= selected ? 'currentColor' : 'none'} /></button>)}
        </div>
      ) : <Link className="text-link" to="/login">Sign in to rate</Link>}
      {rate.isError && <p className="form-error">{apiErrorMessage(rate.error)}</p>}
      {rate.isSuccess && <p className="form-success">Your rating is saved.</p>}
    </section>
  )
}