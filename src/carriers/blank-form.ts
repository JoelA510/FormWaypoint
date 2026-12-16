import { digest, inspectForm, mappedAdapter, type Mapping } from './mapped-form'
import { getAdapter, type CarrierId } from './registry'

// These approved originals have dedicated adapters. A saved copy can contain previous answers
// or different widget actions even when the expected field names are all still there.
const originals: readonly { layout: CarrierId; length: number; digest: string }[] = [
  { layout: 'numbered', length: 1111490, digest: '8c3de3ad3ef30e9eb939912ed32c7eba28127c0b7d973a4a5dfdcd6eeb9f7280' },
  { layout: 'columns', length: 711107, digest: '3a3e7b464011a65b73e60e9eb09427ca90ca2fded99daeeec4d72ee7e03ef8e9' },
]

export type BlankForm = {
  bytes: Uint8Array<ArrayBuffer>
  label?: string
} & ({ layout: CarrierId; mapping?: never } | { layout: 'mapped'; mapping: Mapping })

export type FormInfo = Awaited<ReturnType<typeof inspectForm>> | { layout: CarrierId; digest: string }

const unsupported = 'Choose an original supported blank PDF. For a different layout, add a carrier and map its fields.'

export async function inspectBlank(bytes: Uint8Array<ArrayBuffer>): Promise<FormInfo> {
  if (bytes.length > 2 * 1024 * 1024 || new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') {
    throw new Error(unsupported)
  }
  const candidates = originals.filter(o => o.length === bytes.length)
  if (candidates.length) {
    const hash = await digest(bytes)
    const match = candidates.find(o => o.digest === hash)
    if (match) {
      const check = await getAdapter(match.layout).verifyTemplate(bytes)
      if (!check.ok) throw new Error('The PDF fields do not match the selected layout. Choose another original.')
      return { layout: match.layout, digest: hash }
    }
  }
  return inspectForm(bytes)
}

export async function verifyBlank(bytes: Uint8Array<ArrayBuffer>, mapping?: Mapping, expected?: string): Promise<BlankForm> {
  // A changed download must never silently switch to a different adapter.
  if ((expected || mapping) && await digest(bytes) !== (expected ?? mapping?.digest)) {
    throw new Error('The PDF has changed. Select the same original or review a new mapping.')
  }
  // Reject altered copies of the legacy originals before parsing their fields.
  const sameLength = originals.find(o => o.length === bytes.length)
  if (sameLength && !mapping && await digest(bytes) !== sameLength.digest) throw new Error(unsupported)
  const info = await inspectBlank(bytes)
  if ('layout' in info) {
    if (mapping) throw new Error('This original has its own fixed layout. Remove the custom mapping.')
    return { layout: info.layout, bytes }
  }
  const map = mapping ?? info.preset
  if (!map) throw new Error(unsupported)
  if (map.digest !== info.digest || !(await mappedAdapter(map).verifyTemplate(bytes)).ok) {
    throw new Error('The selected mapping does not match this PDF. Check the fields and revision.')
  }
  return { layout: 'mapped', bytes, mapping: map }
}

export async function readFormFile(file: File): Promise<Uint8Array<ArrayBuffer>> {
  if (!file.size || file.size > 2 * 1024 * 1024) throw new Error('Choose an original blank PDF up to 2 MiB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.length !== file.size) throw new Error('The PDF changed while reading it. Select it again.')
  return bytes
}

export async function readBlank(files: readonly File[]): Promise<BlankForm> {
  if (files.length !== 1) throw new Error('Choose one original blank PDF.')
  return verifyBlank(await readFormFile(files[0]))
}
