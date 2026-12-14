import { getAdapter, type CarrierId } from './registry'

// Keep only fingerprints in the application. A saved copy can contain previous answers
// or different widget actions even when the expected field names are all still there.
const originals: readonly { layout: CarrierId; length: number; digest: string }[] = [
  { layout: 'numbered', length: 1111490, digest: '8c3de3ad3ef30e9eb939912ed32c7eba28127c0b7d973a4a5dfdcd6eeb9f7280' },
  { layout: 'columns', length: 711107, digest: '3a3e7b464011a65b73e60e9eb09427ca90ca2fded99daeeec4d72ee7e03ef8e9' },
]

export interface BlankForm {
  layout: CarrierId
  bytes: Uint8Array<ArrayBuffer>
}

const unsupported = 'Choose an original supported blank PDF. A filled, modified or re-saved copy cannot be used.'

export async function verifyBlank(bytes: Uint8Array<ArrayBuffer>): Promise<BlankForm> {
  const candidates = originals.filter(o => o.length === bytes.length)
  if (!candidates.length) throw new Error(unsupported)
  if (!globalThis.crypto?.subtle) throw new Error('PDF verification requires the desktop app or a secure browser connection.')
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const digest = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('')
  const matches = candidates.filter(o => o.digest === digest)
  if (matches.length !== 1) throw new Error(unsupported)
  const { layout } = matches[0]
  const check = await getAdapter(layout).verifyTemplate(bytes)
  if (!check.ok) throw new Error('The PDF fields do not match the selected layout. Choose another original.')
  return { layout, bytes }
}

export async function readBlank(files: readonly File[]): Promise<BlankForm> {
  if (files.length !== 1) throw new Error('Choose one original blank PDF.')
  const [file] = files
  if (!originals.some(o => o.length === file.size)) throw new Error(unsupported)
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.length !== file.size) throw new Error('The PDF changed while reading it. Select it again.')
  return verifyBlank(bytes)
}
