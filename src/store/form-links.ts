import { decodeMapping, digest, type Mapping } from '../carriers/mapped-form'

export interface FormLink {
  label: string
  url?: string
  /** A digest without bytes is an imported profile awaiting reattachment. */
  pdf?: Uint8Array<ArrayBuffer>
  digest?: string
  pickup?: string
  mapping?: Mapping
}

export const MAX_PROFILE_BYTES = 1024 * 1024
const MAX_BLANK_BYTES = 2 * 1024 * 1024
const MAX_TOTAL_BYTES = 20 * 1024 * 1024

function carrierName(label: unknown): string {
  const name = typeof label === 'string' ? label.trim() : ''
  if (!name || name.length > 80 || /\p{Cc}/u.test(name)) throw new Error('Enter a carrier label of up to 80 characters.')
  return name
}

function publicUrl(input: string): string {
  const value = input.trim()
  const message = 'Use a public HTTPS link without credentials, port, query or fragment.'
  if (!/^https:\/\//i.test(value) || value.length > 2048 || /[\s\\@?#]|\p{Cc}/u.test(value) || !URL.canParse(value)) {
    throw new Error(message)
  }
  const url = new URL(value)
  const host = url.hostname
  if (url.href.length > 2048 || url.port || !host.includes('.') || /(?:\.local(?:host)?|\.\d+)$/.test(host) ||
    !host.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))) {
    throw new Error(message)
  }
  return url.href
}

export function formLink(label: string, input: string): FormLink & { url: string } {
  return { label: carrierName(label), url: publicUrl(input) }
}

function pickupReference(input: unknown): string | undefined {
  if (input === undefined) return
  const error = 'Enter a public HTTPS pickup link or phone number.'
  if (typeof input !== 'string') throw new Error(error)
  const value = input.trim()
  if (!value) return
  if (/^https:\/\//i.test(value)) return publicUrl(value)
  if (value.length > 48) throw new Error(error)
  const number = /^\+?([0-9 ().-]+)(?: *(?:ext\.?|x) *\d{1,8})?$/i.exec(value)
  if (!number || !/^\d{7,15}$/.test(number[1].replace(/\D/g, ''))) throw new Error(error)
  return value
}

function isBlankBytes(value: unknown): value is Uint8Array<ArrayBuffer> {
  return value instanceof Uint8Array && value.buffer instanceof ArrayBuffer && value.length <= MAX_BLANK_BYTES &&
    String.fromCharCode(...value.subarray(0, 5)) === '%PDF-'
}

function decodeCarrier(value: unknown): FormLink {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid saved carrier.')
  const { label, url, pdf, digest, pickup, mapping } = value as Record<string, unknown>
  const carrier: FormLink = { label: carrierName(label) }
  if (url !== undefined) {
    if (typeof url !== 'string' || digest !== undefined || pdf !== undefined) {
      throw new Error('Choose either a public form link or a local blank PDF.')
    }
    carrier.url = publicUrl(url)
  } else {
    if (typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) {
      throw new Error('Choose a blank PDF or enter a public HTTPS form link.')
    }
    carrier.digest = digest
    if (pdf !== undefined) {
      if (!isBlankBytes(pdf)) throw new Error('Choose a PDF up to 2 MiB.')
      carrier.pdf = pdf
    }
  }
  const reference = pickupReference(pickup)
  if (reference) carrier.pickup = reference
  if (mapping !== undefined) {
    carrier.mapping = decodeMapping(mapping)
    if (carrier.digest && carrier.digest !== carrier.mapping.digest) {
      throw new Error('This mapping belongs to a different PDF.')
    }
  }
  return carrier
}

export function decodeFormLinks(value: unknown): FormLink[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 50) throw new Error('Save a list of up to 50 carriers.')
  const seen = new Set<string>()
  let total = 0
  return Array.from(value, (entry: unknown) => {
    const carrier = decodeCarrier(entry)
    total += carrier.pdf?.length ?? 0
    if (total > MAX_TOTAL_BYTES) throw new Error('Saved blank PDFs may total up to 20 MiB.')
    const key = JSON.stringify([carrier.label.toLowerCase(), carrier.url ?? carrier.digest])
    if (seen.has(key)) throw new Error('This carrier and form are already saved.')
    seen.add(key)
    return carrier
  })
}

/** Verify private copies before opening a transaction. Awaiting crypto inside it would close it. */
export async function verifiedFormLinks(value: unknown): Promise<FormLink[]> {
  const carriers = decodeFormLinks(value)
  for (const carrier of carriers) if (carrier.pdf) carrier.pdf = new Uint8Array(carrier.pdf)
  for (const carrier of carriers) {
    if (carrier.pdf && await digest(carrier.pdf) !== carrier.digest) {
      throw new Error('The saved PDF does not match its original. Choose the original blank again.')
    }
  }
  return carriers
}

/** Include attachment state and the digest, never serialize the underlying bytes. */
export function carrierSnapshot(value: unknown): string {
  return JSON.stringify(decodeFormLinks(value).map(({ pdf, ...profile }) => ({ ...profile, attached: !!pdf })))
}

function boundedJson(json: string): string {
  if (json.length > MAX_PROFILE_BYTES || new TextEncoder().encode(json).length > MAX_PROFILE_BYTES) {
    throw new Error('Carrier settings must fit in a 1 MiB JSON file.')
  }
  return json
}

export function exportProfiles(links: FormLink[]): string {
  const carriers = decodeFormLinks(links).map(carrier => {
    const profile = { ...carrier }
    delete profile.pdf
    return profile
  })
  return boundedJson(JSON.stringify({ version: 1, carriers }, null, 2))
}

export function importProfiles(json: string): FormLink[] {
  let settings: unknown
  try {
    settings = JSON.parse(boundedJson(json))
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Choose a valid carrier settings JSON file.')
    throw error
  }
  if (!settings || typeof settings !== 'object' || !('version' in settings) || settings.version !== 1 ||
    !('carriers' in settings) || !Array.isArray(settings.carriers) || Object.keys(settings).length !== 2) {
    throw new Error('Expected version 1 carrier settings.')
  }
  for (const carrier of settings.carriers) {
    if (!carrier || typeof carrier !== 'object' ||
      Object.keys(carrier).some(key => !['label', 'url', 'digest', 'pickup', 'mapping'].includes(key))) {
      throw new Error('Carrier settings contain an unexpected field. Import only settings without PDF files.')
    }
  }
  return decodeFormLinks(settings.carriers)
}
