/** User-supplied forms. Names never choose a layout. Even a saved map is valid only
 * for the exact bytes the person reviewed when setting up the carrier. */
import {
  EncryptedPDFError, PDFArray, PDFDict, PDFDocument, PDFHexString, PDFInvalidObject, PDFName,
  PDFParsingError, PDFStream, PDFString, PDFTextField,
  StandardFonts, type PDFObject,
} from 'pdf-lib'
import { formatQuantity } from './form-utils'
import type { CarrierAdapter, SliDraft } from './types'

export type MappingEntry =
  | { source: string; field: string }
  | { source: string; page: number; x: number; y: number; width: number }

export interface Mapping {
  digest: string
  kind: 'sli' | 'bol'
  entries: MappingEntry[]
}

const fontSize = 7
const maxPages = 20
const commodityRows = 8

// An explicit read function per choice. No property paths, expressions or fallback
// values from settings, in particular no freight, compliance or signature defaults.
const readers: Record<string, [string, (draft: SliDraft) => string]> = {
  usppiName: ['Exporter name', d => d.usppiName],
  usppiAddress: ['Exporter address', d => d.usppiAddressLines.join(', ')],
  usppiZip: ['Exporter ZIP', d => d.usppiZip],
  usppiEin: ['Exporter EIN', d => d.usppiEin],
  usppiContactName: ['Exporter contact', d => d.usppiContactName],
  usppiContactPhone: ['Exporter phone', d => d.usppiContactPhone],
  consigneeName: ['Ultimate consignee name', d => d.ultimateConsignee.name],
  consigneeAddress: ['Ultimate consignee address', d => d.ultimateConsignee.addressLines.join(', ')],
  shipmentReference: ['Shipment reference', d => d.shipmentReference],
  transportationReference: ['Transport reference', d => d.transportationReference],
  consigneePo: ['Consignee purchase orders', d => d.consigneePo],
  pointOfOrigin: ['Point of origin', d => d.pointOfOrigin],
  destinationCountry: ['Destination country', d => d.destinationCountry],
  dateOfExportation: ['Export date', d => d.dateOfExportation],
  incoterm: ['Incoterm', d => d.incoterm],
  namedPlace: ['Named place', d => d.namedPlace],
  specialInstructions: ['Special instructions', d => d.specialInstructions],
}

for (let i = 0; i < 3; i++) {
  readers['usppiAddress' + (i + 1)] = ['Exporter address line ' + (i + 1), d => d.usppiAddressLines[i] ?? '']
  readers['consigneeAddress' + (i + 1)] = ['Consignee address line ' + (i + 1), d => d.ultimateConsignee.addressLines[i] ?? '']
}
// A row may fall back to invoice units when Census lookup failed. Do not
// advertise that fallback as a verified Schedule B quantity on an unknown form.
function classified(row: SliDraft['lines'][number] | undefined) {
  return row && row.scheduleBUnits.length && /^\d{4}\.\d{2}\.\d{4}$/.test(row.scheduleB) ? row : undefined
}

for (let i = 0; i < commodityRows; i++) {
  const prefix = 'line' + (i + 1) + '.'
  const label = 'Row ' + (i + 1) + ' · '
  readers[prefix + 'description'] = [label + 'Description', d => d.lines[i]?.description ?? '']
  readers[prefix + 'scheduleB'] = [label + 'Schedule B', d => classified(d.lines[i])?.scheduleB ?? '']
  readers[prefix + 'quantity'] = [label + 'Reporting quantity and unit', d => {
    const row = classified(d.lines[i])
    if (!row || row.reportingBasis === 'none' || !row.scheduleBUnits.includes(row.reportingUom)
      || !row.reportingUom?.trim() || !(row.reportingQuantity > 0)) return ''
    const quantity = formatQuantity(row.reportingQuantity)
    return quantity && Number(quantity) === row.reportingQuantity ? quantity + ' ' + row.reportingUom : ''
  }]
  readers[prefix + 'valueUsd'] = [label + 'Value in USD with cents', d => {
    const value = d.lines[i]?.valueUsd
    if (!Number.isFinite(value) || value <= 0 || value > Number.MAX_SAFE_INTEGER / 100) return ''
    const text = value.toFixed(2)
    return Number(text) === value ? text : ''
  }]
}
export const SOURCES: Record<string, string> = Object.freeze(
  Object.fromEntries(Object.entries(readers).map(([key, [label]]) => [key, label])),
)

// US SLI, Form 2020 v.04. The existing red security notice crosses the commodity
// grid. Leave that grid and its whole-dollar and shipping-weight decisions manual.
const flat = '5bca15197a9f78f5665d64c53f45091097a331e7ada54af0272dcfcd46b89865'
const straight = 'ccff514a4a94cd53089d595187c8326034bc87dfe060a026ece96b9c177505cd'
const at = (source: string, x: number, y: number, width: number): MappingEntry => ({ source, page: 1, x, y, width })

function preset(digest: string): Mapping | undefined {
  if (digest === flat) return { digest, kind: 'sli', entries: [
    at('shipmentReference', 128, 729, 180),
    at('usppiName', 28, 692, 280), at('usppiAddress1', 28, 684, 280),
    at('usppiAddress2', 28, 676, 280), at('usppiAddress3', 28, 668, 280),
    at('usppiEin', 28, 647, 130),
    at('consigneeName', 28, 628, 280), at('consigneeAddress1', 28, 619, 280),
    at('consigneeAddress2', 28, 610, 280),
    at('pointOfOrigin', 171, 339, 125), at('destinationCountry', 171, 318, 125),
  ] }
  // Straight BOL 2508.031. No parsing a postal line into city/state or substituting
  // the signer's email for the required shipper email.
  if (digest === straight) return { digest, kind: 'bol', entries: [
    { source: 'usppiName', field: 'From: Shipper 2' },
    { source: 'usppiAddress1', field: 'From: Address 2' },
    { source: 'usppiZip', field: 'From: Zip Code 4' },
    { source: 'usppiContactPhone', field: 'Shipper Phone 2' },
    { source: 'consigneeName', field: 'To: Consignee 2' },
    { source: 'consigneeAddress1', field: 'To: Address 2' },
    { source: 'shipmentReference', field: 'Shipper / BOL # 2' },
    { source: 'consigneePo', field: 'Purchase Order # 2' },
  ] }
}

class MappingError extends Error {}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype
}
function validField(name: unknown): name is string {
  return typeof name === 'string' && name.length <= 128 && !!name.trim() && !/[\p{Cc}\p{Cf}]/u.test(name)
    && !/(?:signature|signed by|signer|authorized by|initials|\bsign?\b|^__proto__$|^constructor$|^prototype$)/i.test(name)
}
function point(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 14400
}
function decodeEntry(value: unknown): MappingEntry {
  if (!record(value) || typeof value.source !== 'string' || !Object.hasOwn(readers, value.source)) {
    throw new MappingError('Choose a listed shipment value for each mapping.')
  }
  const { source, field, page, x, y, width } = value
  const size = Object.keys(value).length
  if (size === 2 && validField(field)) return { source, field }
  if (size === 5 && point(page) && Number.isInteger(page) && page <= maxPages && point(x) && point(y)
    && y >= 2 && point(width) && x + width <= 14400) return { source, page, x, y, width }
  throw new MappingError('Choose a text field or a valid page, position and width. Leave signatures manual.')
}
function overlaps(a: MappingEntry, b: MappingEntry): boolean {
  if ('field' in a || 'field' in b) return !('field' in a && 'field' in b) || a.field === b.field
  return a.page === b.page && Math.abs(a.y - b.y) < 8 && a.x < b.x + b.width && b.x < a.x + a.width
}
export function decodeMapping(value: unknown): Mapping {
  if (!record(value) || Object.keys(value).length !== 3 || typeof value.digest !== 'string'
    || !/^[a-f0-9]{64}$/.test(value.digest) || (value.kind !== 'sli' && value.kind !== 'bol')
    || !Array.isArray(value.entries) || value.entries.length < 1 || value.entries.length > 100) {
    throw new MappingError('Use an SLI or BOL mapping with a PDF fingerprint and 1 to 100 entries.')
  }
  const original = preset(value.digest)
  if (original && original.kind !== value.kind) throw new MappingError('Document type does not match this original.')
  const entries = Array.from(value.entries, decodeEntry)
  if (entries.some((a, i) => entries.slice(i + 1).some(b => overlaps(a, b)))) {
    throw new MappingError('Use distinct text fields or non-overlapping positions on a flat PDF.')
  }
  return { digest: value.digest, kind: value.kind, entries }
}

export async function digest(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new MappingError('Verifying a PDF requires the desktop app or a secure browser.')
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, b => b.toString(16).padStart(2, '0')).join('')
}

// Inspect parsed objects, including dictionaries nested in arrays or compressed
// object streams. String matching the PDF bytes would miss encoded action names.
// Do this before getForm(), which can silently discard a supplied XFA form.
function checkObjects(doc: PDFDocument, known: boolean) {
  const pending: PDFObject[] = doc.context.enumerateIndirectObjects().map(([, object]) => object)
  while (pending.length) {
    const o = pending.pop()
    if (o instanceof PDFInvalidObject) throw new MappingError('Choose an intact PDF.')
    if (o instanceof PDFArray) {
      for (const item of o.asArray()) pending.push(item)
    }
    const dict = o instanceof PDFStream ? o.dict : o
    if (!(dict instanceof PDFDict)) continue
    const action = dict.lookup(PDFName.of('S'))
    if (action instanceof PDFName && ['SubmitForm', 'JavaScript', 'Launch', 'ImportData', 'GoToR', 'GoToE', 'Rendition'].includes(action.decodeText())) {
      throw new MappingError('Choose a plain blank PDF without interactive actions.')
    }
    for (const [key, object] of dict.entries()) {
      pending.push(object)
      const name = key.decodeText()
      if (name === 'FormWaypointFilled') throw new MappingError('Choose an original blank, not an exported form.')
      if (['JS', 'JavaScript', 'AA', 'XFA', 'EmbeddedFiles', 'EF', 'RichMediaContent', 'AF', 'RV'].includes(name)
        || (!known && (name === 'OpenAction' || name === 'A'))) {
        throw new MappingError('Choose a plain blank PDF without actions, attachments or XFA.')
      }
    }
  }
}

interface Box { x: number; y: number; width: number; height: number; page: number }
interface Target { field: PDFTextField; box: Box; available: number }

function targets(doc: PDFDocument, hash: string) {
  const fields = doc.getForm().getFields()
  if (fields.length > 500) throw new MappingError('Choose a form with at most 500 fields.')
  const result = new Map<string, Target>()
  const names = new Set<string>()
  for (const field of fields) {
    const name = field.getName()
    if (names.has(name)) throw new MappingError('The PDF contains duplicate field names.')
    names.add(name)
    const widgets = field.acroField.getWidgets()
    const filled = [field.acroField.V(), field.acroField.dict.lookup(PDFName.of('DV')), ...widgets.map(w => w.dict.lookup(PDFName.of('AS')))]
      .some(v => v instanceof PDFString || v instanceof PDFHexString ? !!v.decodeText() : v && v !== PDFName.of('Off'))
    if (filled) throw new MappingError('A PDF field already has a value. Choose the original blank.')
    if (!(field instanceof PDFTextField) || !validField(name) || field.isReadOnly() || field.isPassword()
      || field.isFileSelector() || field.isCombed() || field.isRichFormatted() || widgets.length !== 1) continue
    const widget = widgets[0]
    // One visible, printable destination. A hidden duplicate would also receive the data.
    const flags = widget.getFlags()
    if (!(flags & 4) || (flags & (1 | 2 | 32)) || widget.getAppearanceCharacteristics()?.getRotation()) continue
    const pages = doc.getPages().filter(page => page.node.Annots()?.asArray().some(a => doc.context.lookup(a) === widget.dict))
    if (pages.length !== 1 || (widget.P() && widget.P() !== pages[0].ref)) continue
    const page = pages[0]
    const { x, y, width, height } = widget.getRectangle()
    const inset = (widget.getBorderStyle()?.getWidth() ?? 0) + 1
    if (![x, y, width, height, inset].every(Number.isFinite) || x < 0 || y < 0 || inset < 1
      || width <= 2 * inset || height < 2 * inset + fontSize || x + width > page.getWidth()
      || y + height > page.getHeight() || (hash === straight && y < 215)) continue
    result.set(name, { field, available: width - 2 * inset, box: { x, y, width, height, page: doc.getPages().indexOf(page) + 1 } })
  }
  if (fields.length && !result.size) throw new MappingError('No supported writable text fields on this PDF.')
  return result
}

async function read(bytes: Uint8Array, expected?: string) {
  if (!bytes.length || bytes.length > 2 * 1024 * 1024 || String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') {
    throw new MappingError('Choose an original blank PDF up to 2 MiB.')
  }
  // Hash the same private copy we parse, even if the user changes the selection.
  const copy = new Uint8Array(bytes)
  const hash = await digest(copy)
  if (expected && hash !== expected) throw new MappingError('The PDF changed. Review a new mapping for this revision.')
  const original = preset(hash)
  let doc: PDFDocument
  try {
    doc = await PDFDocument.load(copy, { updateMetadata: false, throwOnInvalidObject: true })
  } catch (error) {
    if (error instanceof EncryptedPDFError || error instanceof PDFParsingError) {
      throw new MappingError('Choose an intact, unencrypted blank PDF.', { cause: error })
    }
    throw error
  }
  checkObjects(doc, !!original)
  const pages = doc.getPages().map(page => {
    const { x, y, width, height } = page.getCropBox()
    const scale = page.node.lookup(PDFName.of('UserUnit'))
    if ((scale !== undefined && scale.toString() !== '1') ||
      x !== 0 || y !== 0 || page.getRotation().angle !== 0 || !point(width) || !point(height)
      || width !== page.getWidth() || height !== page.getHeight()) {
      throw new MappingError('Use an unrotated, uncropped PDF with standard page coordinates.')
    }
    return { width, height }
  })
  if (!pages.length || pages.length > maxPages) throw new MappingError('Choose a PDF with 1 to 20 pages.')
  return { doc, digest: hash, pages, preset: original, targets: targets(doc, hash) }
}

export async function inspectForm(bytes: Uint8Array) {
  const { digest, pages, preset, targets } = await read(bytes)
  return { digest, fields: [...targets.keys()], pages, preset }
}

function destinations(form: Awaited<ReturnType<typeof read>>, mapping: Mapping) {
  const boxes: Box[] = []
  return mapping.entries.map(entry => {
    const target = 'field' in entry ? form.targets.get(entry.field) : undefined
    if ('field' in entry) {
      if (!target) throw new MappingError('Missing or unsafe PDF text field “' + entry.field + '”. Check the blank and map.')
      const box = target.box
      if (boxes.some(b => b.page === box.page && b.x < box.x + box.width && box.x < b.x + b.width
        && b.y < box.y + box.height && box.y < b.y + b.height)) throw new MappingError('These PDF fields overlap.')
      boxes.push(box)
    } else {
      const page = form.pages[entry.page - 1]
      if (form.targets.size || !page || entry.x + entry.width > page.width || entry.y + fontSize > page.height
        || (mapping.digest === flat && entry.y < 205)) {
        throw new MappingError('Choose a position inside a flat page, outside the signature area.')
      }
    }
    return { entry, target, label: 'field' in entry ? entry.field : 'Page ' + entry.page + ' (' + entry.x + ', ' + entry.y + ')' }
  })
}

function manualSteps(mapping: Mapping, draft: SliDraft): string[] {
  const warnings = [
    'Partial draft. Check each destination against the original. Complete all unmapped boxes, authorizations and signatures manually.',
    'Verify full addresses, ZIP, commodity rows, quantities, weights, service, freight terms and declarations before use.',
  ]
  const sources = new Set(mapping.entries.map(entry => entry.source))
  const incomplete = (key: string, lines: string[]) =>
    !sources.has(key) && lines.some((line, i) => line.trim() && !sources.has(key + (i + 1)))
  if (incomplete('usppiAddress', draft.usppiAddressLines) || incomplete('consigneeAddress', draft.ultimateConsignee.addressLines)) {
    warnings.push('This mapping omits address lines. Complete both addresses before using the form.')
  }
  const mappedRows = new Set(mapping.entries.filter(e => e.source.startsWith('line')).map(e => e.source.split('.')[0]))
  const omitted = draft.lines.filter((_, i) => !mappedRows.has('line' + (i + 1))).length
  if (omitted) warnings.push('Commodity rows with no mapped fields (' + omitted + ' of ' + draft.lines.length + ') must be completed manually.')
  if (mapping.digest === flat) {
    warnings.push('An unchecked service defaults to air, consolidated. Choose service and review shipping weights and whole-dollar values manually.')
  } else if (mapping.digest === straight) {
    warnings.push('Freight defaults to prepaid on this blank. Check pickup and delivery addresses, email, shipping units, class, dimensions and gross pounds manually.')
  }
  return warnings
}

export function mappedAdapter(value: Mapping): CarrierAdapter {
  const mapping = decodeMapping(value)
  return {
    id: 'mapped',
    name: mapping.kind === 'sli' ? 'Mapped SLI' : 'Mapped bill of lading',
    templateVersion: mapping.digest,
    maxCommodityRows: Number.MAX_SAFE_INTEGER,
    maxInlineReferences: Number.MAX_SAFE_INTEGER,
    supportedModes: ['AIR', 'OCEAN', 'TRUCK', 'RAIL'],
    shippingWeightBox: '',
    defaults: {},
    async verifyTemplate(bytes) {
      try {
        const form = await read(bytes, mapping.digest)
        destinations(form, mapping)
        return { ok: true, missing: [], found: form.targets.size }
      } catch (error) {
        if (!(error instanceof MappingError)) throw error
        return { ok: false, missing: [error.message], found: 0 }
      }
    },
    async fill(bytes, draft) {
      const form = await read(bytes, mapping.digest)
      const destinationsToFill = destinations(form, mapping)
      const written: Record<string, string> = {}
      const warnings = manualSteps(mapping, draft)
      const font = await form.doc.embedFont(StandardFonts.Helvetica)
      const supported = new Set(font.getCharacterSet())
      for (const { entry, label, target } of destinationsToFill) {
        const [source, get] = readers[entry.source]
        const text = get(draft)
        const width = 'width' in entry ? entry.width : target?.available
        if (!text?.trim()) {
          warnings.push(label + ' left blank. Check ' + source + ' manually.')
          continue
        }
        if (!width || text.length > 4096 || text.length > (target?.field.getMaxLength() ?? 4096)
          || [...text].some(c => !supported.has(c.codePointAt(0)!)) || font.widthOfTextAtSize(text, fontSize) > width) {
          warnings.push(label + ' left blank. ' + source + ' cannot be displayed in full. Enter it manually.')
          continue
        }
        if (target) {
          target.field.setText(text)
          target.field.acroField.setDefaultAppearance('/Helv 7 Tf 0 g')
          target.field.acroField.getWidgets()[0].setDefaultAppearance('/Helv 7 Tf 0 g')
          target.field.updateAppearances(font)
        } else if ('page' in entry) {
          form.doc.getPage(entry.page - 1).drawText(text, { font, size: fontSize, x: entry.x, y: entry.y })
        }
        written[label] = text
      }
      form.doc.catalog.set(PDFName.of('FormWaypointFilled'), PDFName.of('Draft'))
      return { bytes: await form.doc.save({ updateFieldAppearances: false }), written, warnings }
    },
  }
}
