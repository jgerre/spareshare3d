import { ArrowUpRight, Layers3 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCategories } from '../api/queries'

export function CategoriesPage() {
  const { data: categories = [], isLoading } = useCategories()

  return (
    <div className="page-content page-enter">
      <section className="page-heading compact-heading">
        <div><p className="eyebrow"><Layers3 size={14} /> INDEX / 02</p><h1>Browse the<br />catalog<span className="heading-stop">.</span></h1><p className="heading-support">A practical taxonomy for parts, play, repair, and everything between.</p></div>
        <div className="heading-aside-number">{String(categories.length).padStart(2, '0')}<span>COLLECTIONS</span></div>
      </section>
      {isLoading ? <p className="loading-line">Loading categories…</p> : <div className="category-grid">
        {categories.map((category, index) => (
          <Link key={category.id} className={`category-tile category-tile-${index % 5}`} to={`/categories/${category.id}`}>
            <span className="tile-index">CAT / {String(index + 1).padStart(2, '0')}</span>
            <span className="tile-glyph"><Layers3 size={26} strokeWidth={1.4} /></span>
            <div><h2>{category.name}</h2><p>{category.description}</p></div>
            <div className="tile-footer"><span>{category.models_count ?? 0} MODELS</span><ArrowUpRight size={19} /></div>
          </Link>
        ))}
      </div>}
    </div>
  )
}