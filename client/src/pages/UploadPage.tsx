import { ArrowRight, Box, Camera, Check, FileUp, Layers, LoaderCircle, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiErrorMessage } from '../api/errors'
import { useCategories, useCreateAndUploadModel, useCurrentUser } from '../api/queries'
import { downsizeAndCropImage, formatFileSize } from '../utils/imageProcess'

const maxFileBytes = 100 * 1024 * 1024
const supportedExtensions = new Set(['stl', 'obj', 'gltf', 'glb'])

interface PartDraft {
  id: string
  file: File
  name: string
  thumbnail: Blob | null
  thumbnailUrl: string | null
  loadingThumbnail: boolean
  error: string | null
}

function cleanPartName(filename: string): string {
  const withoutExt = filename.replace(/\.[^/.]+$/, '')
  return withoutExt
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatBytes(bytes: number): string {
  return `${(bytes / 1_048_576).toFixed(1)} MB`
}

export function UploadPage() {
  const navigate = useNavigate()
  const { data: user, isLoading: authLoading } = useCurrentUser()
  const { data: categories = [] } = useCategories()
  const upload = useCreateAndUploadModel()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')

  // Whole item picture
  const [wholeItemFile, setWholeItemFile] = useState<File | null>(null)
  const [wholeItemPreviewUrl, setWholeItemPreviewUrl] = useState<string | null>(null)
  const [processingWholeItem, setProcessingWholeItem] = useState(false)
  const [wholeItemOptInfo, setWholeItemOptInfo] = useState<string | null>(null)

  // Sub-parts
  const [parts, setParts] = useState<PartDraft[]>([])
  const [partsError, setPartsError] = useState('')
  const [uploadStatus, setUploadStatus] = useState('')

  const fileInputRef = useRef<HTMLInputElement>(null)

  async function handleWholeItemChange(file: File | null) {
    if (wholeItemPreviewUrl) URL.revokeObjectURL(wholeItemPreviewUrl)
    setWholeItemPreviewUrl(null)
    setWholeItemFile(null)
    setWholeItemOptInfo(null)

    if (!file) return

    setProcessingWholeItem(true)
    try {
      const result = await downsizeAndCropImage(file)
      setWholeItemFile(result.file)
      setWholeItemPreviewUrl(result.previewUrl)
      const orig = formatFileSize(result.originalBytes)
      const opt = formatFileSize(result.processedBytes)
      setWholeItemOptInfo(`Optimized: ${orig} → ${opt} (${result.width}×${result.height})`)
    } catch (err) {
      console.error('Failed to downsize image:', err)
      setWholeItemFile(file)
      setWholeItemPreviewUrl(URL.createObjectURL(file))
    } finally {
      setProcessingWholeItem(false)
    }
  }

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      if (wholeItemPreviewUrl) URL.revokeObjectURL(wholeItemPreviewUrl)
      parts.forEach((p) => {
        if (p.thumbnailUrl) URL.revokeObjectURL(p.thumbnailUrl)
      })
    }
  }, [parts, wholeItemPreviewUrl])

  if (authLoading) {
    return (
      <div className="page-content loading-view">
        <LoaderCircle className="spin" /> Checking your session…
      </div>
    )
  }

  if (!user) {
    return (
      <div className="page-content">
        <section className="access-panel">
          <ShieldCheck size={23} />
          <div>
            <h2>Sign in to upload</h2>
            <p>Your source files stay attached to your account.</p>
          </div>
          <Link className="primary-button" to="/login">
            Sign in <ArrowRight size={15} />
          </Link>
        </section>
      </div>
    )
  }

  function handleAddFiles(filesList: FileList | null) {
    if (!filesList || filesList.length === 0) return
    setPartsError('')

    const newDrafts: PartDraft[] = []

    for (let i = 0; i < filesList.length; i++) {
      const file = filesList[i]
      const ext = file.name.split('.').pop()?.toLowerCase() ?? ''

      if (!supportedExtensions.has(ext)) {
        setPartsError(`File "${file.name}" is not an STL, OBJ, GLTF, or GLB model.`)
        continue
      }

      if (file.size > maxFileBytes) {
        setPartsError(`File "${file.name}" exceeds the 100 MB maximum size limit.`)
        continue
      }

      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const draft: PartDraft = {
        id,
        file,
        name: cleanPartName(file.name),
        thumbnail: null,
        thumbnailUrl: null,
        loadingThumbnail: true,
        error: null,
      }
      newDrafts.push(draft)

      // Asynchronously generate 3D thumbnail in browser
      void import('../three/createModelThumbnail')
        .then(({ createModelThumbnail }) => createModelThumbnail(file))
        .then((blob) => {
          const objectUrl = URL.createObjectURL(blob)
          setParts((prev) =>
            prev.map((p) =>
              p.id === id
                ? { ...p, thumbnail: blob, thumbnailUrl: objectUrl, loadingThumbnail: false }
                : p
            )
          )
        })
        .catch(() => {
          setParts((prev) =>
            prev.map((p) =>
              p.id === id
                ? { ...p, loadingThumbnail: false, error: 'Could not generate thumbnail' }
                : p
            )
          )
        })
    }

    setParts((prev) => [...prev, ...newDrafts])
  }

  function handleRemovePart(id: string) {
    setParts((prev) => {
      const target = prev.find((p) => p.id === id)
      if (target?.thumbnailUrl) URL.revokeObjectURL(target.thumbnailUrl)
      return prev.filter((p) => p.id !== id)
    })
  }

  function handleUpdatePartName(id: string, name: string) {
    setParts((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPartsError('')

    if (parts.length === 0) {
      setPartsError('Please add at least one 3D model sub-part (STL, OBJ, GLTF, or GLB).')
      return
    }

    try {
      const model = await upload.mutateAsync({
        category_id: Number(categoryId),
        title,
        description,
        previewImage: wholeItemFile,
        parts: parts.map((p) => ({
          name: p.name.trim() || p.file.name,
          file: p.file,
          thumbnail: p.thumbnail,
        })),
        onProgress: (status) => setUploadStatus(status),
      })
      navigate(`/models/${model.id}`)
    } catch {
      setUploadStatus('')
    }
  }

  const isGeneratingThumbnails = parts.some((p) => p.loadingThumbnail)

  return (
    <div className="page-content page-enter upload-page">
      <section className="page-heading compact-heading">
        <div>
          <p className="eyebrow"><FileUp size={14} /> CONTRIBUTE / REPLACEMENT PART</p>
          <h1>Upload replacement<br />part<span className="heading-stop">.</span></h1>
          <p className="heading-support">
            Share a replacement part consisting of one or more 3D printable sub-parts.
          </p>
        </div>
        <div className="heading-aside-number">
          {parts.length}<span>{parts.length === 1 ? 'SUB-PART' : 'SUB-PARTS'}</span>
        </div>
      </section>

      <form className="upload-form multi-part-form" onSubmit={(event) => void submit(event)}>
        <div className="upload-form-main">
          {/* Section 1: Basic Information */}
          <div className="form-group-section">
            <h3><span>01</span> Replacement Part Details</h3>
            <label>
              Part name or assembly title
              <input
                required
                maxLength={160}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Lawn Mower Wheel Assembly / Dyson V8 Trigger Mechanism"
              />
            </label>
            <label>
              What should makers know about this part?
              <textarea
                required
                maxLength={5000}
                rows={4}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Fitment details, model compatibility, print orientation, infill recommendations, or assembly instructions."
              />
            </label>
            <label>
              Category
              <select required value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                <option value="">Choose a collection</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Section 2: Picture of the Whole Item */}
          <div className="form-group-section">
            <div className="section-label-row">
              <h3><span>02</span> Picture of the Whole Item</h3>
              <span className="section-hint">Photo of the complete item or assembly render</span>
            </div>
            <label className="whole-item-dropzone">
              <Camera size={24} />
              <div>
                <strong>
                  {processingWholeItem
                    ? 'Downsizing and cropping image…'
                    : wholeItemFile
                      ? wholeItemFile.name
                      : 'Choose or drop picture of the whole item'}
                </strong>
                <span>PNG, JPG, or WEBP (auto-downsized & cropped to 1200×960 for fast upload)</span>
              </div>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={processingWholeItem}
                onChange={(event) => void handleWholeItemChange(event.target.files?.[0] ?? null)}
              />
            </label>
            {processingWholeItem && (
              <p className="upload-status-banner">
                <LoaderCircle className="spin" size={14} /> Downsizing and optimizing picture for upload…
              </p>
            )}
            {wholeItemOptInfo && (
              <p className="image-opt-badge">
                <Check size={13} /> {wholeItemOptInfo}
              </p>
            )}
            {wholeItemPreviewUrl && (
              <figure className="preview-image whole-item-upload-preview">
                <img src={wholeItemPreviewUrl} alt="Whole item assembly preview" />
                <figcaption>WHOLE ITEM PICTURE SELECTED</figcaption>
              </figure>
            )}
          </div>
        </div>

        <div className="upload-form-side">
          {/* Section 3: Sub-Parts (3D Models) */}
          <div className="form-group-section">
            <div className="section-label-row">
              <h3><Layers size={16} /> Sub-Parts (3D Models)</h3>
              <span className="parts-badge-count">{parts.length} added</span>
            </div>

            <label className="dropzone parts-dropzone">
              <FileUp size={26} />
              <strong>Choose or drag & drop 3D model files</strong>
              <span>Select 1 or more files · STL · OBJ · GLTF · GLB · up to 100 MB each</span>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".stl,.obj,.gltf,.glb,model/stl,model/obj,model/gltf+json,model/gltf-binary"
                onChange={(event) => {
                  handleAddFiles(event.target.files)
                  if (fileInputRef.current) fileInputRef.current.value = ''
                }}
              />
            </label>

            {parts.length > 0 && (
              <div className="uploaded-parts-list">
                {parts.map((part, index) => (
                  <div key={part.id} className="uploaded-part-item">
                    <div className="uploaded-part-thumb">
                      {part.loadingThumbnail ? (
                        <LoaderCircle className="spin" size={18} />
                      ) : part.thumbnailUrl ? (
                        <img src={part.thumbnailUrl} alt={`${part.name} preview`} />
                      ) : (
                        <Box size={20} />
                      )}
                      <span className="part-number-badge">#{index + 1}</span>
                    </div>
                    <div className="uploaded-part-info">
                      <div className="uploaded-part-input-row">
                        <input
                          type="text"
                          required
                          value={part.name}
                          placeholder="Part name (e.g. Hub Cap)"
                          onChange={(e) => handleUpdatePartName(part.id, e.target.value)}
                        />
                      </div>
                      <div className="uploaded-part-meta">
                        <span>{part.file.name.split('.').pop()?.toUpperCase()}</span>
                        <span>·</span>
                        <span>{formatBytes(part.file.size)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="remove-part-btn"
                      title="Remove sub-part"
                      aria-label="Remove sub-part"
                      onClick={() => handleRemovePart(part.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {parts.length > 0 && (
              <button
                type="button"
                className="secondary-button add-more-parts-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                <Plus size={15} /> Add more sub-parts
              </button>
            )}

            <div className="upload-note">
              <ShieldCheck size={16} />
              <p>
                {isGeneratingThumbnails
                  ? 'Rendering 3D previews for your parts in your browser…'
                  : 'Users can download the entire replacement part assembly or individual sub-parts.'}
              </p>
            </div>
          </div>
        </div>

        {(partsError || upload.isError) && (
          <p className="form-error upload-error">{partsError || apiErrorMessage(upload.error)}</p>
        )}

        {uploadStatus && (
          <p className="upload-status-banner">
            <LoaderCircle className="spin" size={15} /> {uploadStatus}
          </p>
        )}

        <div className="upload-actions">
          <span>By publishing, you confirm these files are yours to share.</span>
          <button
            className="primary-button"
            type="submit"
            disabled={upload.isPending || isGeneratingThumbnails || parts.length === 0 || processingWholeItem}
          >
            {upload.isPending ? <LoaderCircle className="spin" size={16} /> : null}
            Publish replacement part <ArrowRight size={16} />
          </button>
        </div>
      </form>
    </div>
  )
}