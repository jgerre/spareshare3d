export interface ProcessImageOptions {
  /** Target width in pixels (default 1200) */
  targetWidth?: number
  /** Target height in pixels (default 960, maintaining uniform 1.25 / 5:4 ratio) */
  targetHeight?: number
  /** Compression quality between 0.1 and 1.0 (default 0.88) */
  quality?: number
  /** Output MIME type (default image/jpeg) */
  mimeType?: string
}

export interface ProcessedImageResult {
  file: File
  originalBytes: number
  processedBytes: number
  width: number
  height: number
  previewUrl: string
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Downsizes and uniformly center-crops an image file in the browser before upload.
 * Solves file-size upload limits and ensures all model previews have consistent width & height.
 */
export async function downsizeAndCropImage(
  file: File,
  options: ProcessImageOptions = {}
): Promise<ProcessedImageResult> {
  const targetWidth = options.targetWidth ?? 1200
  const targetHeight = options.targetHeight ?? 960
  const quality = options.quality ?? 0.88
  const mimeType = options.mimeType ?? 'image/jpeg'

  const img = new Image()
  const objectUrl = URL.createObjectURL(file)

  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('Failed to load image for processing.'))
      img.src = objectUrl
    })
  } finally {
    URL.revokeObjectURL(objectUrl)
  }

  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  const ctx = canvas.getContext('2d')

  if (!ctx) {
    throw new Error('Canvas 2D context is not available.')
  }

  // Smooth scaling
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  // White base background (handles transparent PNGs nicely)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, targetWidth, targetHeight)

  // Uniform center-crop (cover mode)
  const scale = Math.max(targetWidth / img.naturalWidth, targetHeight / img.naturalHeight)
  const drawWidth = img.naturalWidth * scale
  const drawHeight = img.naturalHeight * scale
  const offsetX = (targetWidth - drawWidth) / 2
  const offsetY = (targetHeight - drawHeight) / 2

  ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight)

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), mimeType, quality)
  })

  if (!blob) {
    throw new Error('Could not compress image to blob.')
  }

  // Use original base name with .jpg extension
  const baseName = file.name.replace(/\.[^/.]+$/, '')
  const processedFileName = `${baseName || 'preview'}.jpg`
  const processedFile = new File([blob], processedFileName, { type: mimeType })
  const previewUrl = URL.createObjectURL(processedFile)

  return {
    file: processedFile,
    originalBytes: file.size,
    processedBytes: processedFile.size,
    width: targetWidth,
    height: targetHeight,
    previewUrl,
  }
}

