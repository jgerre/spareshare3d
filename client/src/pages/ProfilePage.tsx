import { ArrowRight, LoaderCircle, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiErrorMessage } from '../api/errors'
import { useCurrentUser, useMyModels } from '../api/queries'
import { ModelGrid, ModelGridSkeleton } from '../components/ModelGrid'

export function ProfilePage() {
  const { data: user, isLoading: authLoading } = useCurrentUser()
  const models = useMyModels()

  if (authLoading) return <div className="page-content loading-view"><LoaderCircle className="spin" /> Loading workbench…</div>
  if (!user) return <div className="page-content"><section className="access-panel"><UserRound size={22} /><div><h2>Your workshop is private</h2><p>Sign in to view your profile and uploads.</p></div><Link className="primary-button" to="/login">Sign in <ArrowRight size={15} /></Link></section></div>

  if (models.isError) return <div className="page-content"><p className="form-error">{apiErrorMessage(models.error)}</p></div>

  return <ProfileContent name={user.name} modelCount={models.data?.meta.total ?? 0} models={models.data?.data ?? []} modelsLoading={models.isLoading} />
}

function ProfileContent({ name, modelCount, models, modelsLoading }: { name: string; modelCount: number; models: import('../api/types').SharedModel[]; modelsLoading: boolean }) {
  return (
    <div className="page-content page-enter profile-page">
      <section className="page-heading compact-heading"><div><p className="eyebrow"><UserRound size={14} /> MAKER WORKBENCH</p><h1>Your workbench<span className="heading-stop">.</span></h1><p className="heading-support">Manage the models you have shared.</p></div><div className="profile-avatar">{name.slice(0, 1).toUpperCase()}</div></section>
      <div className="profile-overview"><strong>{modelCount}</strong><span>MODELS SHARED</span><Link className="text-link" to="/upload">Add another model <ArrowRight size={15} /></Link></div>
      <section className="models-section profile-models"><div className="section-heading-row"><div><p className="section-kicker"><span>01</span> YOUR CONTRIBUTIONS</p><h2>My models</h2></div></div>{modelsLoading ? <ModelGridSkeleton /> : models.length ? <ModelGrid models={models} /> : <div className="empty-search"><UserRound size={21} /><div><h3>No uploads yet</h3><p>Your models will appear here.</p></div><Link className="text-link" to="/upload">Start an upload <ArrowRight size={15} /></Link></div>}</section>
    </div>
  )
}