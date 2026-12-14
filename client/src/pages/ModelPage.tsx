import { ArrowLeft, Box, Camera, Check, ChevronLeft, ChevronRight, Download, FileUp, Image, Layers, LoaderCircle, PackageCheck, Pencil, Save, Trash2, X } from 'lucide-react'
import { useRef, useState, useEffect, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { apiErrorMessage } from '../api/errors'
import { useAddModelPart, useCategories, useCurrentUser, useDeleteModel, useDeletePart, useModel, useUpdateModel, useUploadModelPreview } from '../api/queries'
import type { Category, ModelPart, SharedModel } from '../api/types'
import { LazyThreeViewer } from '../components/LazyThreeViewer'
import { RatingControl } from '../components/RatingControl'
import { downsizeAndCropImage, formatFileSize } from '../utils/imageProcess'

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return '—'
  return `${(bytes / 1_048_576).toFixed(1)} MB`
}

function cleanPartName(filename: string): string {
  return filename
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function bustCache(url: string | null | undefined, v: number): string | null {
  if (!url) return null
  const sep = url.includes('?') ? '&' : '?'
  return `${url}${sep}_t=${v}`
}

export function ModelPage() {
  const navigate = useNavigate()
  const modelId = Number(useParams().modelId)
  const query = useModel(modelId)
  const { data: user } = useCurrentUser()
  const { data: categories = [] } = useCategories()
  const deletePartMutation = useDeletePart()

  // Cache buster for freshly uploaded images
  const [imageVersion, setImageVersion] = useState<number>(() => Date.now())

  // Single-part view state – start on preview
  const [singleViewMode, setSingleViewMode] = useState<'preview' | '3d'>('preview')

  // Multi-part: which part is selected; what sub-mode
  const [selectedPartId, setSelectedPartId] = useState<number | null>(null)
  // For multi-part: default to showing part preview when available, otherwise 3D
  const [subPartViewMode, setSubPartViewMode] = useState<'preview' | '3d'>('preview')

  const model = query.data
  const parts = model?.parts ?? []
  const isMultiPart = parts.length > 1

  const activePart = isMultiPart && selectedPartId !== null
    ? parts.find((p) => p.id === selectedPartId) ?? null
    : null

  if (query.isLoading) {
    return (
      <div className="page-content loading-view">
        <LoaderCircle className="spin" /> Loading replacement part…
      </div>
    )
  }

  if (!model) {
    return (
      <div className="page-content page-enter">
        <Link className="back-link" to="/"><ArrowLeft size={15} /> DISCOVER</Link>
        <div className="empty-search">
          <PackageCheck size={22} />
          <div>
            <h3>Replacement part unavailable</h3>
            <p>{query.error ? apiErrorMessage(query.error) : 'This replacement part may have been removed or is still private.'}</p>
          </div>
        </div>
      </div>
    )
  }

  const isOwnerOrAdmin = Boolean(user && (user.id === model.user.id || user.is_admin))
  const totalBytes = model.file_size || parts.reduce((sum, p) => sum + (p.file_size || 0), 0)

  async function handleDeletePart(partId: number) {
    const part = parts.find((p) => p.id === partId)
    if (!window.confirm(`Delete part "${part?.name || 'Part'}"?`)) return
    await deletePartMutation.mutateAsync({ modelId: model!.id, partId })
    if (selectedPartId === partId) setSelectedPartId(null)
    query.refetch()
  }

  return (
    <div className="page-content page-enter model-detail-page">
      <Link className="back-link" to="/"><ArrowLeft size={15} /> BACK TO DISCOVER</Link>
      <div className="model-detail-grid">
        <section className="viewer-column">

          {/* ── Tab bar ──────────────────────────────────────────────── */}
          <div className="preview-tabs" role="tablist" aria-label="Viewer display mode">
            {isMultiPart ? (
              /* Multi-part tabs */
              <>
                <button
                  className={activePart === null ? 'preview-tab active' : 'preview-tab'}
                  type="button"
                  role="tab"
                  aria-selected={activePart === null}
                  onClick={() => setSelectedPartId(null)}
                >
                  <Image size={15} /> Complete image
                </button>
                {activePart && (
                  <>
                    {activePart.preview_url && (
                      <button
                        className={subPartViewMode === 'preview' ? 'preview-tab active' : 'preview-tab'}
                        type="button"
                        role="tab"
                        aria-selected={subPartViewMode === 'preview'}
                        onClick={() => setSubPartViewMode('preview')}
                      >
                        <Image size={15} /> Part preview
                      </button>
                    )}
                    <button
                      className={subPartViewMode === '3d' ? 'preview-tab active' : 'preview-tab'}
                      type="button"
                      role="tab"
                      aria-selected={subPartViewMode === '3d'}
                      onClick={() => setSubPartViewMode('3d')}
                    >
                      <Box size={15} /> 3D viewer ({activePart.name})
                    </button>
                  </>
                )}
              </>
            ) : (
              /* Single-part (0 or 1 part): Part preview first, then 3D viewer */
              <>
                <button
                  className={singleViewMode === 'preview' ? 'preview-tab active' : 'preview-tab'}
                  type="button"
                  role="tab"
                  aria-selected={singleViewMode === 'preview'}
                  onClick={() => setSingleViewMode('preview')}
                >
                  <Image size={15} /> Part preview
                </button>
                <button
                  className={singleViewMode === '3d' ? 'preview-tab active' : 'preview-tab'}
                  type="button"
                  role="tab"
                  aria-selected={singleViewMode === '3d'}
                  onClick={() => setSingleViewMode('3d')}
                >
                  <Box size={15} /> 3D viewer
                </button>
              </>
            )}
          </div>

          {/* ── Main visual ──────────────────────────────────────────── */}
          {isMultiPart ? (
            activePart === null ? (
              /* No part selected: show assembly photo */
              model.preview_url ? (
                <figure className="preview-image active-preview whole-item-preview">
                  <img src={bustCache(model.preview_url, imageVersion)!} alt={`${model.title} complete item`} />
                </figure>
              ) : (
                <div className="preview-empty">
                  <Image size={24} />
                  <strong>Picture not available</strong>
                  <span>Select a part below to inspect it in the 3D viewer.</span>
                </div>
              )
            ) : subPartViewMode === 'preview' && activePart.preview_url ? (
              <figure className="preview-image active-preview part-preview-image">
                <img src={bustCache(activePart.preview_url, imageVersion)!} alt={`${activePart.name} preview`} />
              </figure>
            ) : (
              <LazyThreeViewer
                fileUrl={activePart.viewer_url}
                fileType={activePart.file_type}
                label={`${activePart.name} 3D viewer`}
              />
            )
          ) : (
            singleViewMode === 'preview' ? (
              model.preview_url ? (
                <figure className="preview-image active-preview">
                  <img src={bustCache(model.preview_url, imageVersion)!} alt={`${model.title} preview`} />
                </figure>
              ) : (
                <div className="preview-empty">
                  <Image size={24} />
                  <strong>Preview not available</strong>
                  <span>A preview can be added after model review.</span>
                </div>
              )
            ) : (
              <LazyThreeViewer
                fileUrl={model.viewer_url || parts[0]?.viewer_url}
                fileType={model.file_type || parts[0]?.file_type}
                label={`${model.title} 3D viewer`}
              />
            )
          )}

          {/* ── Footnote ─────────────────────────────────────────────── */}
          <div className="viewer-footnote">
            <span>PART SHARE / {String(model.id).padStart(5, '0')}</span>
          </div>

          {/* ── Parts scroll tray ───────────────────────────────────── */}
          {isMultiPart && (
            <PartsScrollTray
              parts={parts}
              selectedPartId={selectedPartId}
              onSelectCompleteImage={() => setSelectedPartId(null)}
              onSelectPart={(part) => {
                setSelectedPartId(part.id)
                // default to part preview if available, else 3D
                setSubPartViewMode(part.preview_url ? 'preview' : '3d')
              }}
              completeImageUrl={bustCache(model.preview_url, imageVersion)}
              imageVersion={imageVersion}
              canManage={isOwnerOrAdmin}
              onDeletePart={handleDeletePart}
            />
          )}
        </section>

        {/* ── Sidebar ──────────────────────────────────────────────────── */}
        <aside className="model-info">
          <p className="eyebrow">
            REPLACEMENT PART / {String(model.id).padStart(5, '0')} <span>· {model.status.toUpperCase()}</span>
          </p>
          <h1>{model.title}<span className="heading-stop">.</span></h1>
          <p className="model-owner">
            Filed under <Link to={`/categories/${model.category.id}`}>{model.category.name}</Link> <span>/</span> by {model.user.name}
          </p>

          {isOwnerOrAdmin && (
            <ModelOwnerActions
              model={model}
              categories={categories}
              onDeleted={() => navigate('/profile')}
              onRefresh={() => {
                setImageVersion(Date.now())
                void query.refetch()
              }}
            />
          )}

          <div className="parts-count-banner">
            <Layers size={16} />
            <span>
              This replacement part contains <strong>{parts.length || 1} {parts.length === 1 ? 'part' : 'parts'}</strong>.
            </span>
          </div>

          <p className="model-description">{model.description}</p>
          <RatingControl
            modelId={model.id}
            ownerId={model.user.id}
            average={model.average_rating}
            count={model.ratings_count ?? 0}
          />

          <div className="spec-table">
            <div>
              <span>TOTAL SIZE</span>
              <strong>{formatBytes(totalBytes)}</strong>
            </div>
            <div>
              <span>DOWNLOADS</span>
              <strong>{model.download_count.toLocaleString()}</strong>
            </div>
            <div>
              <span>ADDED</span>
              <strong>{new Date(model.created_at).toLocaleDateString()}</strong>
            </div>
          </div>

          <div className="download-actions-stack">
            {model.download_url && (
              <a className="download-button" href={model.download_url}>
                <Download size={17} />
                {isMultiPart
                  ? `Download all ${parts.length} parts (ZIP)`
                  : `Download ${model.file_type?.toUpperCase() ?? 'model'} file`}
                <span>↓</span>
              </a>
            )}
            {isMultiPart && activePart && activePart.download_url && (
              <a className="download-button secondary-download-button" href={activePart.download_url}>
                <Download size={16} />
                Download {activePart.name} ({activePart.file_type.toUpperCase()})
                <span>↓</span>
              </a>
            )}
          </div>

          {model.status === 'rejected' && <p className="form-error">This model was not approved for public sharing.</p>}
          {model.status === 'processing' && (
            <p className="processing-note">
              <LoaderCircle className="spin" size={15} /> Model processing is in progress.
            </p>
          )}
        </aside>
      </div>
    </div>
  )
}

/* ────────────────────────────────────────────────────────────────────────── */
/* Parts scroll tray                                                          */
/* ────────────────────────────────────────────────────────────────────────── */
function PartsScrollTray({
  parts,
  selectedPartId,
  onSelectCompleteImage,
  onSelectPart,
  completeImageUrl,
  imageVersion,
  canManage,
  onDeletePart,
}: {
  parts: ModelPart[]
  selectedPartId: number | null
  onSelectCompleteImage: () => void
  onSelectPart: (part: ModelPart) => void
  completeImageUrl: string | null
  imageVersion?: number
  canManage: boolean
  onDeletePart?: (partId: number) => void
}) {
  const trayRef = useRef<HTMLDivElement>(null)

  function scroll(direction: 'left' | 'right') {
    if (trayRef.current) {
      trayRef.current.scrollBy({ left: direction === 'left' ? -260 : 260, behavior: 'smooth' })
    }
  }

  return (
    <div className="parts-tray-section">
      <div className="parts-tray-header">
        <div className="parts-tray-title">
          <Layers size={14} />
          <strong>Select a part to view</strong>
          <span className="parts-tray-count">({parts.length} {parts.length === 1 ? 'part' : 'parts'})</span>
        </div>
        <div className="parts-tray-controls">
          <button
            type="button"
            className="tray-arrow"
            title="Scroll left"
            aria-label="Scroll left"
            onClick={() => scroll('left')}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="tray-arrow"
            title="Scroll right"
            aria-label="Scroll right"
            onClick={() => scroll('right')}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="parts-scroll-container" ref={trayRef}>
        {/* Complete image card */}
        <button
          type="button"
          className={`part-card-btn ${selectedPartId === null ? 'active' : ''}`}
          onClick={onSelectCompleteImage}
          aria-selected={selectedPartId === null}
        >
          <div className="part-card-thumb">
            {completeImageUrl ? (
              <img src={completeImageUrl} alt="Complete image" />
            ) : (
              <Image size={24} />
            )}
            <span className="part-card-badge">ITEM</span>
          </div>
          <div className="part-card-meta">
            <strong className="part-card-name">Complete image</strong>
            <span className="part-card-sub">Whole item</span>
          </div>
        </button>

        {parts.map((part, index) => {
          const isSelected = selectedPartId === part.id
          const partThumb = bustCache(part.preview_url, imageVersion ?? 0) || part.preview_url
          return (
            <div
              key={part.id}
              className={`part-card-btn ${isSelected ? 'active' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => onSelectPart(part)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectPart(part) }
              }}
              aria-selected={isSelected}
            >
              <div className="part-card-thumb">
                {partThumb ? (
                  <img src={partThumb} alt={`${part.name} preview`} />
                ) : (
                  <Box size={24} />
                )}
                <span className="part-card-badge">{part.file_type.toUpperCase()}</span>
                {canManage && onDeletePart && (
                  <button
                    type="button"
                    className="part-delete-btn"
                    title={`Delete ${part.name}`}
                    aria-label={`Delete ${part.name}`}
                    onClick={(e) => { e.stopPropagation(); onDeletePart(part.id) }}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
              <div className="part-card-meta">
                <strong className="part-card-name" title={part.name}>{index + 1}. {part.name}</strong>
                <span className="part-card-sub">{formatBytes(part.file_size)}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ────────────────────────────────────────────────────────────────────────── */
/* Owner / admin actions – edit metadata, change preview, add parts, delete  */
/* ────────────────────────────────────────────────────────────────────────── */
function ModelOwnerActions({
  model,
  categories,
  onDeleted,
  onRefresh,
}: {
  model: SharedModel
  categories: Category[]
  onDeleted: () => void
  onRefresh: () => void
}) {
  const update = useUpdateModel()
  const remove = useDeleteModel()
  const uploadPreview = useUploadModelPreview()
  const addPart = useAddModelPart()

  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(model.title)
  const [description, setDescription] = useState(model.description)
  const [categoryId, setCategoryId] = useState(String(model.category.id))

  // Preview change
  const [newPreviewFile, setNewPreviewFile] = useState<File | null>(null)
  const [newPreviewUrl, setNewPreviewUrl] = useState<string | null>(null)
  const [processingImage, setProcessingImage] = useState(false)
  const [optimizationInfo, setOptimizationInfo] = useState<string | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewSaved, setPreviewSaved] = useState(false)

  // Add-part flow
  const [addPartFile, setAddPartFile] = useState<File | null>(null)
  const [addPartName, setAddPartName] = useState('')
  const [addPartStatus, setAddPartStatus] = useState('')

  const addPartInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    return () => {
      if (newPreviewUrl) URL.revokeObjectURL(newPreviewUrl)
    }
  }, [newPreviewUrl])

  async function handlePreviewChange(file: File | null) {
    if (newPreviewUrl) URL.revokeObjectURL(newPreviewUrl)
    setNewPreviewFile(null)
    setNewPreviewUrl(null)
    setOptimizationInfo(null)
    setPreviewError(null)
    setPreviewSaved(false)

    if (!file) return

    setProcessingImage(true)
    try {
      const result = await downsizeAndCropImage(file)
      setNewPreviewFile(result.file)
      setNewPreviewUrl(result.previewUrl)
      const orig = formatFileSize(result.originalBytes)
      const opt = formatFileSize(result.processedBytes)
      setOptimizationInfo(`Optimized: ${orig} → ${opt} (${result.width}×${result.height})`)
    } catch (err) {
      setPreviewError('Failed to process image. Please try a different image.')
      console.error(err)
    } finally {
      setProcessingImage(false)
    }
  }

  async function savePreview() {
    if (!newPreviewFile) return
    await uploadPreview.mutateAsync({ modelId: model.id, file: newPreviewFile })
    setPreviewSaved(true)
    setNewPreviewFile(null)
    setNewPreviewUrl(null)
    setOptimizationInfo(null)
    onRefresh()
  }

  async function handleAddPart() {
    if (!addPartFile) return
    setAddPartStatus('Generating 3D thumbnail…')
    let thumbnail: Blob | null = null
    try {
      const { createModelThumbnail } = await import('../three/createModelThumbnail')
      thumbnail = await createModelThumbnail(addPartFile)
    } catch {
      // thumbnail is optional
    }
    setAddPartStatus('Uploading new part…')
    await addPart.mutateAsync({
      modelId: model.id,
      file: addPartFile,
      name: addPartName || cleanPartName(addPartFile.name),
      thumbnail,
    })
    setAddPartFile(null)
    setAddPartName('')
    setAddPartStatus('')
    if (addPartInputRef.current) addPartInputRef.current.value = ''
    onRefresh()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await update.mutateAsync({ id: model.id, category_id: Number(categoryId), title, description })
    setEditing(false)
  }

  async function deleteModel() {
    if (!window.confirm(`Delete "${model.title}" and its files?`)) return
    await remove.mutateAsync(model.id)
    onDeleted()
  }

  if (!editing) {
    return (
      <div className="model-action-row model-owner-actions">
        <button className="secondary-button" type="button" onClick={() => setEditing(true)}>
          <Pencil size={15} /> Edit model
        </button>
        <button className="danger-button" type="button" onClick={() => void deleteModel()} disabled={remove.isPending}>
          <Trash2 size={15} /> Delete
        </button>
        {remove.isError && <p className="form-error">{apiErrorMessage(remove.error)}</p>}
      </div>
    )
  }

  return (
    <form className="model-edit-form" onSubmit={(event) => void submit(event)}>
      {/* ── Metadata ── */}
      <label>
        Title
        <input required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        Description
        <textarea required maxLength={5000} rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label>
        Category
        <select required value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </label>

      {update.isError && <p className="form-error">{apiErrorMessage(update.error)}</p>}
      <div className="model-action-row">
        <button className="secondary-button" type="submit" disabled={update.isPending}>
          <Save size={15} /> Save changes
        </button>
        <button className="icon-button" type="button" title="Cancel editing" onClick={() => setEditing(false)}>
          <X size={16} />
        </button>
        {update.isSuccess && <span className="owner-action-success"><Check size={13} /> Saved</span>}
      </div>

      {/* ── Preview image ── */}
      <div className="edit-section-block">
        <strong className="edit-section-label"><Camera size={14} /> Preview image</strong>
        <label className="edit-file-dropzone">
          <Camera size={18} />
          <span>
            {processingImage
              ? 'Downsizing & optimizing image…'
              : newPreviewFile
                ? newPreviewFile.name
                : 'Choose new preview image (PNG, JPG, WEBP)'}
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={processingImage}
            onChange={(e) => void handlePreviewChange(e.target.files?.[0] ?? null)}
          />
        </label>
        {processingImage && (
          <p className="upload-status-banner">
            <LoaderCircle className="spin" size={14} /> Downsizing and cropping image for upload…
          </p>
        )}
        {optimizationInfo && (
          <p className="image-opt-badge">
            <Check size={13} /> {optimizationInfo}
          </p>
        )}
        {previewError && <p className="form-error">{previewError}</p>}
        {newPreviewUrl && (
          <div className="edit-preview-row">
            <img src={newPreviewUrl} alt="New preview" className="edit-preview-thumb" />
            <button
              type="button"
              className="secondary-button"
              disabled={uploadPreview.isPending || processingImage || !newPreviewFile}
              onClick={() => void savePreview()}
            >
              {uploadPreview.isPending ? <LoaderCircle className="spin" size={14} /> : <Camera size={14} />}
              {previewSaved ? 'Preview saved!' : 'Save preview'}
            </button>
            {previewSaved && <Check size={15} style={{ color: '#3aab5c' }} />}
          </div>
        )}
        {uploadPreview.isError && <p className="form-error">{apiErrorMessage(uploadPreview.error)}</p>}
      </div>

      {/* ── Add more parts ── */}
      <div className="edit-section-block">
        <strong className="edit-section-label"><FileUp size={14} /> Add another 3D part</strong>
        <label className="edit-file-dropzone">
          <FileUp size={18} />
          <span>{addPartFile ? addPartFile.name : 'Choose 3D model file (STL, OBJ, GLTF, GLB)'}</span>
          <input
            ref={addPartInputRef}
            type="file"
            accept=".stl,.obj,.gltf,.glb"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null
              setAddPartFile(file)
              if (file) setAddPartName(cleanPartName(file.name))
            }}
          />
        </label>
        {addPartFile && (
          <div className="edit-addpart-row">
            <input
              type="text"
              placeholder="Part name"
              value={addPartName}
              onChange={(e) => setAddPartName(e.target.value)}
            />
            <button
              type="button"
              className="secondary-button"
              disabled={addPart.isPending || !addPartFile}
              onClick={() => void handleAddPart()}
            >
              {addPart.isPending ? <LoaderCircle className="spin" size={14} /> : <FileUp size={14} />}
              Upload part
            </button>
          </div>
        )}
        {addPartStatus && <p className="upload-status-banner"><LoaderCircle className="spin" size={14} /> {addPartStatus}</p>}
        {addPart.isError && <p className="form-error">{apiErrorMessage(addPart.error)}</p>}
        {addPart.isSuccess && <p className="owner-action-success"><Check size={13} /> Part added successfully!</p>}
      </div>
    </form>
  )
}
