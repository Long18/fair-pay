import sharp from 'sharp'

import { serverClient } from './og-data.js'

const TIMEOUT_MS = 3500
const MAX_BYTES = 12 * 1024 * 1024
const FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'heif'])

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`)
  const chunks: Uint8Array[] = []
  let size = 0
  const reader = response.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BYTES) {
      await reader.cancel()
      throw new Error('Image is too large')
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}

/** The card renderer can't read WebP or a phone photo's rotation, so everything becomes an upright JPEG. */
export async function toCardJpeg(input: Buffer, width: number, height: number): Promise<string> {
  const image = sharp(input, { limitInputPixels: 80_000_000 })
  const { format } = await image.metadata()
  if (!format || !FORMATS.has(format)) throw new Error(`Unsupported image: ${format}`)
  const jpeg = await image
    .rotate()
    .resize(width, height, { fit: 'cover', position: 'top' })
    .flatten({ background: '#fff' })
    .toColourspace('srgb')
    .jpeg({ quality: 82 })
    .toBuffer()
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`
}

async function orNull(label: string, work: () => Promise<string>): Promise<string | null> {
  try {
    return await work()
  } catch (error) {
    console.warn(`[og] ${label} left out:`, error instanceof Error ? error.message : error)
    return null
  }
}

export function loadAvatar(url: string | null | undefined, size: number): Promise<string | null> {
  if (!url?.startsWith('https://')) return Promise.resolve(null)
  // Chat apps keep the picture for a while, so one slow answer is worth a second try.
  return orNull('avatar', async () => toCardJpeg(await download(url).catch(() => download(url)), size, size))
}

/** Attachments live in a private bucket, so the card gets its own short-lived link. */
export function loadAttachment(path: string | null | undefined, width: number, height: number): Promise<string | null> {
  if (!path) return Promise.resolve(null)
  return orNull('attachment', async () => {
    const { data, error } = await serverClient().storage.from('receipts').createSignedUrl(path, 60)
    if (error) throw error
    return toCardJpeg(await download(data.signedUrl), width, height)
  })
}
