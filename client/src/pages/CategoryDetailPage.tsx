import { ArrowLeft, Layers3 } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useCategories, useCategoryModels } from '../api/queries'
import { ModelGrid, ModelGridSkeleton } from '../components/ModelGrid'

export function CategoryDetailPage() {
  const categoryId = Number(useParams().categoryId)
  const { data: categories = [] } = useCategories()
  const { data, isLoading } = useCategoryModels(categoryId)
  const category = categories.find((item) => item.id === categoryId)

  return (
    <div className="page-content page-enter">
      <Link className="back-link" to="/categories"><ArrowLeft size={15} /> ALL CATEGORIES</Link>
      <section className="page-heading compact-heading">
        <div><p className="eyebrow"><Layers3 size={14} /> CATEGORY / {String(categoryId).padStart(2, '0')}</p><h1>{category?.name ?? 'Collection'}<span className="heading-stop">.</span></h1><p className="heading-support">{category?.description ?? 'Models in this collection.'} Published models appear here immediately.</p></div>
        <div className="heading-aside-number">{String(data?.meta.total ?? 0).padStart(2, '0')}<span>READY MODELS</span></div>
      </section>
      {isLoading ? <ModelGridSkeleton /> : data?.data.length ? <ModelGrid models={data.data} /> : <div className="empty-search"><Layers3 size={22} /><div><h3>No models in this collection</h3><p>Publish a model to add it here.</p></div></div>}
    </div>
  )
}