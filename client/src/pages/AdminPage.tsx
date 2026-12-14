import { Check, LoaderCircle, Pencil, Plus, Search, ShieldCheck, Trash2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiErrorMessage } from '../api/errors'
import { useAdminModels, useCategories, useCreateCategory, useCurrentUser, useDeleteCategory, useDeleteModel, useUpdateCategory } from '../api/queries'
import type { Category, SharedModel } from '../api/types'

export function AdminPage() {
  const { data: user, isLoading: authLoading } = useCurrentUser()
  const [section, setSection] = useState<'models' | 'categories'>('models')

  if (authLoading) return <div className="page-content loading-view"><LoaderCircle className="spin" /> Checking permissions…</div>
  if (!user?.is_admin) {
    return (
      <div className="page-content">
        <section className="access-panel">
          <ShieldCheck size={22} />
          <div>
            <h2>Administrator access required</h2>
            <p>This workspace is available to administrators only.</p>
          </div>
          <Link className="text-link" to="/">Back to Discover</Link>
        </section>
      </div>
    )
  }

  return (
    <div className="page-content page-enter admin-page">
      <section className="page-heading compact-heading">
        <div>
          <p className="eyebrow"><ShieldCheck size={14} /> WORKSHOP ADMIN</p>
          <h1>Administration<span className="heading-stop">.</span></h1>
          <p className="heading-support">Moderate models and organize categories.</p>
        </div>
      </section>

      <div className="admin-tabs" role="tablist" aria-label="Admin tools">
        <button
          className={section === 'models' ? 'admin-tab active' : 'admin-tab'}
          role="tab"
          aria-selected={section === 'models'}
          type="button"
          onClick={() => setSection('models')}
        >
          Models
        </button>
        <button
          className={section === 'categories' ? 'admin-tab active' : 'admin-tab'}
          role="tab"
          aria-selected={section === 'categories'}
          type="button"
          onClick={() => setSection('categories')}
        >
          Categories
        </button>
      </div>

      {section === 'models' && <ModelManagement />}
      {section === 'categories' && <CategoryManager />}
    </div>
  )
}

function ModelManagement() {
  const [search, setSearch] = useState('')
  const query = useAdminModels()
  const remove = useDeleteModel()

  const allModels = query.data?.data ?? []
  const filteredModels = search.trim()
    ? allModels.filter(
        (m) =>
          m.title.toLowerCase().includes(search.toLowerCase()) ||
          m.description.toLowerCase().includes(search.toLowerCase()) ||
          m.user.name.toLowerCase().includes(search.toLowerCase()) ||
          m.category.name.toLowerCase().includes(search.toLowerCase())
      )
    : allModels

  return (
    <section className="admin-section">
      <div className="admin-section-heading">
        <div>
          <p className="section-kicker"><span>01</span> MODEL MODERATION</p>
          <h2>All Models &amp; Submissions</h2>
        </div>
        <span className="admin-count">{filteredModels.length} of {allModels.length} models</span>
      </div>

      <div className="admin-search-bar">
        <Search size={16} />
        <input
          type="text"
          placeholder="Filter models by title, creator, or description to moderate…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <button type="button" className="icon-button" onClick={() => setSearch('')}>
            <X size={14} />
          </button>
        )}
      </div>

      {query.isLoading ? (
        <div className="loading-view"><LoaderCircle className="spin" /> Loading models…</div>
      ) : query.isError ? (
        <p className="form-error">{apiErrorMessage(query.error)}</p>
      ) : filteredModels.length ? (
        <div className="admin-model-list">
          {filteredModels.map((model) => (
            <AdminModelRow
              key={model.id}
              model={model}
              onDelete={() =>
                remove.mutate(model.id, {
                  onSuccess: () => {
                    query.refetch()
                  },
                })
              }
              busy={remove.isPending}
            />
          ))}
        </div>
      ) : (
        <div className="empty-search">
          <ShieldCheck size={20} />
          <div>
            <h3>{search ? 'No matching models found' : 'No models yet'}</h3>
            <p>{search ? 'Try adjusting your search criteria.' : 'Uploaded models will appear here.'}</p>
          </div>
        </div>
      )}

      {remove.isError && <p className="form-error">{apiErrorMessage(remove.error)}</p>}
    </section>
  )
}

function AdminModelRow({ model, onDelete, busy }: { model: SharedModel; onDelete: () => void; busy: boolean }) {
  const partsCount = model.parts_count ?? model.parts?.length ?? 1

  return (
    <article className="admin-model-row">
      <Link className="admin-model-preview" to={`/models/${model.id}`}>
        {model.preview_url ? (
          <img src={model.preview_url} alt={`${model.title} preview`} />
        ) : (
          <div className="preview-placeholder">
            <ShieldCheck size={23} />
            <span>{model.file_type?.toUpperCase() ?? 'MODEL'}</span>
          </div>
        )}
      </Link>
      <div className="admin-model-copy">
        <p className="eyebrow">
          {model.status.replace('_', ' ').toUpperCase()} / {model.file_type?.toUpperCase() ?? '3D'} · {partsCount} {partsCount === 1 ? 'PART' : 'PARTS'}
        </p>
        <h3><Link to={`/models/${model.id}`}>{model.title}</Link></h3>
        <p>{model.category.name} <span>/</span> by {model.user.name}</p>
        <p className="admin-model-description">{model.description}</p>
      </div>
      <div className="admin-model-actions">
        <button
          className="danger-button"
          type="button"
          disabled={busy}
          title="Delete model from platform"
          aria-label={`Delete ${model.title}`}
          onClick={() => {
            if (window.confirm(`Are you sure you want to delete "${model.title}" and remove all of its files from the platform?`)) {
              onDelete()
            }
          }}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </article>
  )
}

function CategoryManager() {
  const { data: categories = [], isLoading, refetch } = useCategories()
  const create = useCreateCategory()
  const update = useUpdateCategory()
  const remove = useDeleteCategory()
  const [editing, setEditing] = useState<Category | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [sortOrder, setSortOrder] = useState('0')
  const pending = create.isPending || update.isPending

  function startEdit(category: Category) {
    setEditing(category)
    setName(category.name)
    setDescription(category.description ?? '')
    setSortOrder(String(category.sort_order ?? 0))
  }

  function reset() {
    setEditing(null)
    setName('')
    setDescription('')
    setSortOrder('0')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = { name, description, sort_order: Number(sortOrder) }
    if (editing) await update.mutateAsync({ id: editing.id, ...data })
    else await create.mutateAsync(data)
    reset()
    refetch()
  }

  async function deleteCategory(category: Category) {
    if (!window.confirm(`Delete category "${category.name}"?`)) return
    await remove.mutateAsync(category.id)
    refetch()
  }

  return (
    <section className="admin-section category-admin">
      <div className="admin-section-heading">
        <div>
          <p className="section-kicker"><span>02</span> COLLECTIONS</p>
          <h2>Categories</h2>
        </div>
        <span className="admin-count">{categories.length} total</span>
      </div>
      <form className="category-editor" onSubmit={(event) => void submit(event)}>
        <div className="category-editor-heading">
          <h3>{editing ? 'Edit category' : 'Add category'}</h3>
          {editing && (
            <button className="icon-button" type="button" title="Cancel edit" aria-label="Cancel edit" onClick={reset}>
              <X size={15} />
            </button>
          )}
        </div>
        <label>
          Name
          <input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Description
          <textarea maxLength={2000} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <label>
          Sort order
          <input type="number" min="0" max="65535" required value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} />
        </label>
        {(create.isError || update.isError) && <p className="form-error">{apiErrorMessage(create.error ?? update.error)}</p>}
        <button className="primary-button" type="submit" disabled={pending}>
          {pending ? <LoaderCircle className="spin" size={15} /> : editing ? <Check size={15} /> : <Plus size={15} />}
          {editing ? 'Save category' : 'Add category'}
        </button>
      </form>
      {remove.isError && <p className="form-error">{apiErrorMessage(remove.error)}</p>}
      <div className="admin-category-list">
        {isLoading ? (
          <div className="loading-view"><LoaderCircle className="spin" /> Loading categories…</div>
        ) : (
          categories.map((category) => (
            <div className="admin-category-row" key={category.id}>
              <div>
                <strong>{category.name}</strong>
                <p>{category.description || 'No description'} <span>· {category.models_count ?? 0} models</span></p>
              </div>
              <div className="admin-category-actions">
                <button
                  className="icon-button"
                  type="button"
                  title={`Edit ${category.name}`}
                  aria-label={`Edit ${category.name}`}
                  onClick={() => startEdit(category)}
                >
                  <Pencil size={15} />
                </button>
                <button
                  className="icon-button danger-icon"
                  type="button"
                  title={`Delete ${category.name}`}
                  aria-label={`Delete ${category.name}`}
                  onClick={() => void deleteCategory(category)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  )
}
