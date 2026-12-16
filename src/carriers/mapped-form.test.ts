import { afterEach, describe, expect, it, vi } from 'vitest'
import { PDFArray, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib'
import { decodeMapping, digest, inspectForm, mappedAdapter, type MappingEntry } from './mapped-form'
import type { SliDraft } from './types'

const shipment: SliDraft = {
  usppiName: 'Example Exporter', usppiAddressLines: ['100 Example Way', 'Exampleville CA 94000', 'USA'],
  usppiZip: '94000', usppiEin: '00-0000000', usppiContactPhone: '555-010-0101', usppiContactName: 'Pat Example',
  ultimateConsignee: { name: 'Example Importer', addressLines: ['101 Example St', 'Exampleville CA 94000'] },
  pointOfOrigin: 'California', destinationCountry: 'Exampleland', shipmentReference: 'DEMO', consigneePo: 'PO-1234',
  consigneeType: 'RESELLER', partiesRelated: false, dateOfExportation: '2026-12-15', transportationReference: '',
  mode: 'AIR', incoterm: '', namedPlace: '', freight: 'COLLECT', insured: false, term: '', jetpak: false,
  routedExport: false, hazardous: false, containerized: false, forwardingAgent: '', specialInstructions: '',
  piecesAndDimensions: '', signerName: 'Pat Example', signerTitle: 'Lead', signerEmail: 'pat@example.com',
  signerPhone: '555-010-0101', signerInitials: 'PE',
  lines: [{
    rowKey: 'one', sourceLineIds: ['1'], domesticForeign: 'F', scheduleB: '8544.42.0000', description: 'Conductors',
    quantity: 4263, scheduleBUnit: 'T', scheduleBUnits: ['T'], sourceUom: 'G', reportingUom: 'T',
    reportingQuantity: 0.004263, reportingBasis: 'converted', weightKg: 4.263, valueUsd: 90.5,
    eccn: null, sme: null, license: null, countriesOfOrigin: [],
  }],
}

async function blank(names: string[] = []) {
  const doc = await PDFDocument.create()
  const page = doc.addPage([612, 792])
  for (const [i, name] of names.entries()) {
    doc.getForm().createTextField(name).addToPage(page, { x: 25, y: 730 - i * 30, width: 210, height: 20 })
  }
  return doc
}

function stamps(doc: PDFDocument, page = 0) {
  const streams = doc.getPage(page).node.Contents()
  if (!(streams instanceof PDFArray)) return []
  return streams.asArray().flatMap(ref => {
    const stream = doc.context.lookup(ref)
    if (!(stream instanceof PDFRawStream)) return []
    const raw = new TextDecoder().decode(decodePDFRawStream(stream).decode())
    return Array.from(raw.matchAll(/([\d.]+) ([\d.]+) Tm\s*<([\dA-F]+)> Tj/g),
      ([, x, y, hex]) => [Number(x), Number(y), Buffer.from(hex, 'hex').toString('latin1')])
  })
}

it('rejects scaled page units that would shift a placement away from its preview', async () => {
  const doc = await blank()
  doc.getPage(0).node.set(PDFName.of('UserUnit'), doc.context.obj(2))
  await expect(inspectForm(await doc.save())).rejects.toThrow(/standard page/)
})

const shipper = { source: 'usppiName', field: 'Shipper' }
const position = { source: 'usppiName', x: 15, y: 250, page: 1, width: 135 }
function adapter(hash: string, ...entries: MappingEntry[]) {
  return mappedAdapter({ digest: hash, kind: 'sli', entries })
}

describe('user mapping boundaries', () => {
  it('accepts only known sources and distinct safe targets', () => {
    const valid = { kind: 'sli', digest: '1'.repeat(64), entries: [shipper] }
    expect(decodeMapping(valid)).toEqual(valid)
    for (const bad of [
      null, { ...valid, kind: 'invoice' }, { ...valid, digest: '123' }, { ...valid, extra: true },
      ...[[], Array(101).fill(shipper), [shipper, shipper], [shipper, position],
        [{ ...shipper, field: 'Signature 2' }], [{ ...shipper, source: 'signerName' }],
        [{ ...shipper, source: 'toString' }], [{ ...shipper, source: 'line1.weightKg' }],
        [{ ...shipper, expression: 'eval' }], [{ ...shipper, field: '__proto__' }],
        [position, { ...position, x: 20, y: 251 }], [{ ...position, width: NaN }],
        [{ ...position, page: 0 }], [{ ...position, x: -1 }], [{ ...position, y: 1 }],
      ].map(entries => ({ ...valid, entries })),
    ]) expect(() => decodeMapping(bad)).toThrow()
  })

  it('rejects existing values, actions in nested PDF objects, XFA and oversized files', async () => {
    const doc = await blank(['Shipper'])
    doc.getForm().getTextField('Shipper').setText('Already filled')
    await expect(inspectForm(await doc.save())).rejects.toThrow(/already/)
    const checked = await blank()
    const box = checked.getForm().createCheckBox('Insurance')
    box.addToPage(checked.getPage(0))
    box.check()
    await expect(inspectForm(await checked.save())).rejects.toThrow(/already/)
    for (const key of ['AA', 'XFA', 'EmbeddedFiles', 'JavaScript']) {
      const active = await blank()
      active.catalog.set(PDFName.of('Entry'), active.context.obj([{ [key]: {} }]))
      await expect(inspectForm(await active.save())).rejects.toThrow(/actions/)
    }
    const action = await blank()
    action.catalog.set(PDFName.of('Entry'), action.context.obj({ S: 'SubmitForm' }))
    await expect(inspectForm(await action.save())).rejects.toThrow(/actions/)
    await expect(inspectForm(new Uint8Array(2 * 1024 * 1024 + 1))).rejects.toThrow(/2 MiB/)
  })

  it('exposes writable fields, binds exact bytes and leaves manual fields alone', async () => {
    const doc = await blank(['Shipper', 'Signature', 'Locked', 'Private'])
    doc.getForm().getTextField('Locked').enableReadOnly()
    doc.getForm().getTextField('Private').enablePassword()
    const bytes = await doc.save()
    const info = await inspectForm(bytes)
    expect(info.fields).toEqual(['Shipper'])
    expect(info.preset).toBeUndefined()
    const user = adapter(info.digest, shipper)
    expect((await user.verifyTemplate(bytes)).ok).toBe(true)
    const output = await user.fill(bytes, shipment)
    const back = (await PDFDocument.load(output.bytes)).getForm()
    expect(output.written).toEqual({ Shipper: shipment.usppiName })
    expect(back.getTextField('Shipper').getText()).toBe(shipment.usppiName)
    expect(back.getTextField('Signature').getText()).toBeUndefined()
    await expect(inspectForm(new Uint8Array(output.bytes))).rejects.toThrow(/original blank/)
    await expect(adapter(info.digest, position).fill(bytes, shipment)).rejects.toThrow(/flat/)
    await expect(adapter(info.digest, { ...shipper, field: 'Locked' }).fill(bytes, shipment)).rejects.toThrow(/unsafe/)
    bytes[bytes.length - 1] ^= 1
    expect((await user.verifyTemplate(bytes)).ok).toBe(false)
    await expect(user.fill(bytes, shipment)).rejects.toThrow(/changed/)
  })

  it('omits values rather than clipping them or substituting glyphs', async () => {
    const doc = await blank(['Shipper', 'Name'])
    doc.getForm().getTextField('Shipper').setMaxLength(5)
    const bytes = await doc.save()
    const user = adapter(await digest(new Uint8Array(bytes)), shipper, { field: 'Name', source: 'usppiContactName' })
    const output = await user.fill(bytes, { ...shipment, usppiContactName: '山' })
    expect(output.written).toEqual({})
    expect(output.warnings.join(' ')).toMatch(/Shipper left blank.*Name left blank/)
    expect((await PDFDocument.load(output.bytes)).getForm().getTextField('Shipper').getText()).toBeUndefined()
  })

  it('reads exact row quantities with their UOM, cents, descriptions and codes from the reviewed draft', async () => {
    const doc = await blank()
    doc.addPage([300, 300])
    const bytes = await doc.save()
    const info = await inspectForm(bytes)
    expect(info.pages[1]).toEqual({ width: 300, height: 300 })
    const user = adapter(info.digest, ...['description', 'scheduleB', 'quantity', 'valueUsd'].map((key, i) =>
      ({ ...position, page: 2, y: 250 - i * 15, source: 'line1.' + key })))
    const output = await user.fill(bytes, shipment)
    const back = await PDFDocument.load(output.bytes)
    expect(stamps(back)).toEqual([])
    expect(stamps(back, 1)).toEqual([
      [15, 250, 'Conductors'], [15, 235, '8544.42.0000'], [15, 220, '0.004263 T'], [15, 205, '90.50'],
    ])
    const incomplete = await user.fill(bytes, {
      ...shipment, lines: [{ ...shipment.lines[0], reportingBasis: 'none', valueUsd: 90.555 }],
    })
    expect(Object.values(incomplete.written)).toEqual(['Conductors', '8544.42.0000'])
    expect(incomplete.warnings.join(' ')).toMatch(/quantity and unit.*Value in USD/)
    const unchecked = await user.fill(bytes, {
      ...shipment, lines: [{ ...shipment.lines[0], scheduleB: 'pending', scheduleBUnits: [], scheduleBUnit: null }],
    })
    expect(Object.values(unchecked.written)).toEqual(['Conductors', '90.50'])
    await expect(adapter(info.digest, { ...position, page: 2, x: 240 }).fill(bytes, shipment)).rejects.toThrow(/inside/)
    const oversize = await adapter(info.digest, { ...position, width: 5 }).fill(bytes, shipment)
    expect(oversize.written).toEqual({})
    await expect(inspectForm(new Uint8Array(output.bytes))).rejects.toThrow(/original blank/)
  })
})

// No redistribution of third-party blanks. Only the fingerprint is stubbed to
// exercise the preset against synthetic boxes. Real-original readback is private.
describe('reviewed layouts', () => {
  afterEach(() => vi.restoreAllMocks())

  it('uses the US SLI coordinates and leaves service, shipping weight and signatures manual', async () => {
    const bytes = await (await blank()).save()
    const hash = '5bca15197a9f78f5665d64c53f45091097a331e7ada54af0272dcfcd46b89865'
    vi.spyOn(crypto.subtle, 'digest').mockResolvedValue(new Uint8Array(Buffer.from(hash, 'hex')).buffer)
    const { preset } = await inspectForm(bytes)
    expect(preset?.kind).toBe('sli')
    const out = await mappedAdapter(preset!).fill(bytes, shipment)
    expect(stamps(await PDFDocument.load(out.bytes))).toEqual([
      [128, 729, 'DEMO'], [28, 692, 'Example Exporter'], [28, 684, '100 Example Way'],
      [28, 676, 'Exampleville CA 94000'], [28, 668, 'USA'], [28, 647, '00-0000000'],
      [28, 628, 'Example Importer'], [28, 619, '101 Example St'], [28, 610, 'Exampleville CA 94000'],
      [171, 339, 'California'], [171, 318, 'Exampleland'],
    ])
    expect(out.warnings.join(' ')).toMatch(/air, consolidated/)
    await expect(adapter(hash, { ...position, y: 120 }).fill(bytes, shipment)).rejects.toThrow(/signature/)
  })

  it('uses the straight BOL names with the reviewed references, omitting shipping units and gross pounds', async () => {
    const values = {
      'From: Shipper 2': 'Example Exporter', 'From: Address 2': '100 Example Way', 'From: Zip Code 4': '94000',
      'Shipper Phone 2': '555-010-0101', 'To: Consignee 2': 'Example Importer', 'To: Address 2': '101 Example St',
      'Shipper / BOL # 2': 'DEMO', 'Purchase Order # 2': 'PO-1234',
    }
    const bytes = await (await blank([...Object.keys(values), 'Weight 2', '# of Shipping Units 2'])).save()
    const hash = 'ccff514a4a94cd53089d595187c8326034bc87dfe060a026ece96b9c177505cd'
    vi.spyOn(crypto.subtle, 'digest').mockResolvedValue(new Uint8Array(Buffer.from(hash, 'hex')).buffer)
    const { preset } = await inspectForm(bytes)
    expect(preset?.kind).toBe('bol')
    const out = await mappedAdapter(preset!).fill(bytes, shipment)
    const form = (await PDFDocument.load(out.bytes)).getForm()
    expect(out.written).toEqual(values)
    for (const [name, expected] of Object.entries(values)) expect(form.getTextField(name).getText()).toBe(expected)
    expect(form.getTextField('Weight 2').getText()).toBeUndefined()
    expect(form.getTextField('# of Shipping Units 2').getText()).toBeUndefined()
    expect(out.warnings.join(' ')).toMatch(/prepaid/)
    expect(out.warnings.join(' ')).toMatch(/omits address lines.*1 of 1/)
  })
})
