import { ArrowDownRight, ArrowRight, CirclePlus, Compass, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useCategories, useModels, useRandomModels, useTrendingModels } from '../api/queries'
import { ModelGrid, ModelGridSkeleton } from '../components/ModelGrid'
import { LazyThreeViewer } from '../components/LazyThreeViewer'

export function HomePage() {
  const [searchParams] = useSearchParams()
  const search = searchParams.get('search')?.trim() ?? ''
  const sort = searchParams.get('sort')
  const isTrending = sort === 'trending' && !search
  const random = useRandomModels(12, !search && !isTrending)
  const trending = useTrendingModels(12, isTrending)
  const searched = useModels({ search: search || undefined, per_page: 12 }, Boolean(search))
  const { data: categories = [] } = useCategories()
  const models = search ? searched.data?.data ?? [] : isTrending ? trending.data ?? [] : random.data ?? []
  const isLoading = search ? searched.isLoading : isTrending ? trending.isLoading : random.isLoading

  return (
    <div className="page-content page-enter">
      <section className="page-heading discovery-heading">
        <div>
          <p className="eyebrow"><Compass size={14} /> COMMUNITY MODEL INDEX <span> / 01</span></p>
          <h1>{search ? <>Search results<span className="heading-stop">.</span></> : isTrending ? <>On the rise<span className="heading-stop">.</span></> : <>Find your next<br />build<span className="heading-stop">.</span></>}</h1>
          <p className="heading-support">Open-source geometry, shared by the people who make things.</p>
        </div>
        <div className="heading-stamp"><span className="stamp-circle">MS</span><span>3D FILE LIBRARY<br />EST. 2026</span><ArrowDownRight size={17} /></div>
      </section>

      <section className="category-strip" aria-label="Browse categories">
        <div className="section-kicker"><span>01</span> BROWSE BY MATERIAL / USE</div>
        <div className="category-chips">
          {categories.slice(0, 7).map((category, index) => <Link key={category.id} className={`category-chip chip-${index % 5}`} to={`/categories/${category.id}`}>{category.name}<span>{String(category.models_count ?? 0).padStart(2, '0')}</span></Link>)}
          <Link className="category-chip all-categories" to="/categories">All categories <ArrowRight size={14} /></Link>
        </div>
      </section>

      <section className="models-section">
        <div className="section-heading-row">
          <div><p className="section-kicker"><span>02</span> {search ? 'MATCHING OBJECTS' : isTrending ? 'RATINGS + DOWNLOADS' : 'FROM THE COMMUNITY'}</p><h2>{search ? `“${search}”` : isTrending ? 'Trending models' : 'Random picks'}</h2></div>
          <Link className="quiet-link" to="/categories">Browse index <ArrowRight size={15} /></Link>
        </div>
        {isLoading ? <ModelGridSkeleton /> : models.length > 0 ? <ModelGrid models={models} /> : search ? (
          <div className="empty-search"><Search size={23} /><div><h3>No matches yet</h3><p>Try a broader term, or browse categories.</p></div><Link className="text-link" to="/categories">Open categories <ArrowRight size={15} /></Link></div>
        ) : (
          <div className="empty-library">
            <div className="empty-copy"><p className="eyebrow">THE FIRST BUILD STARTS HERE</p><h2>Nothing on the shelf.<br /><span>Yet.</span></h2><p>Share a useful part, a clever fix, or something worth printing. The community index is ready for its first model.</p><Link className="primary-button" to="/upload"><CirclePlus size={17} /> Upload a model</Link></div>
            <div className="empty-stage"><LazyThreeViewer fileUrl={null} demo label="3D preview stage" /></div>
          </div>
        )}
      </section>

      <footer className="page-foot"><span>MODEL SHARE / OPEN GEOMETRY</span><span>{categories.length} CATEGORIES INDEXED</span></footer>
    </div>
  )
}