// @vitest-environment jsdom
/**
 * The application shell, driven the way a person drives it: a workbook is uploaded, the screen
 * is read, a button is pressed, another workbook is uploaded.
 *
 * The store is replaced with one held in memory (nothing in the test environment provides
 * IndexedDB) and the Schedule B dataset is read off disk where the app would fetch it. The
 * parser, the reconciliation, the draft and every screen are the real ones.
 */
import fs from 'node:fs'
import { webcrypto } from 'node:crypto'
import path from 'node:path'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { localStore } from './store/local-store'
import { defaultShipmentSettings, EMPTY_PROFILE } from './domain/draft'
import { getAdapter } from './carriers/registry'
import * as delivery from './lib/deliver'
import * as pdfPreview from './features/pdf-preview'
import type { FormLink } from './store/form-links'
import { buildXlsx } from './lib/xlsx'
import { inHouseCiGrid, simpleInHouseCi, type InHouseCiSpec } from './test/synthetic/inhouse-ci'
import type { AppearancePreference, ConsigneeRecord, LocalStore, ShipmentRecord } from './store/local-store'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let lastCheck: { at: string; outcome: 'matched' | 'updated' | 'failed' } | null = null
let savedAppearance: AppearancePreference = 'system'
const consignees = new Map<string, ConsigneeRecord>()

vi.mock('./store/local-store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./store/local-store')>()
  const none = async () => []
  const nothing = async () => {}
  const store: Partial<LocalStore> = {
    getFormLinks: none,
    clearAll: none,
    saveFormLinks: nothing,
    getAppearance: async () => savedAppearance,
    getScheduleBCheck: async () => lastCheck,
    saveScheduleBCheck: async (value) => { lastCheck = value },
    saveAppearance: async (value) => { savedAppearance = value },
    getProfile: async () => null,
    saveProfile: nothing,
    getKeyingOptions: async () => null,
    saveKeyingOptions: nothing,
    getConsignee: async (name) => consignees.get(name) ?? null,
    saveConsignee: nothing,
    saveShipment: nothing,
    listConsignees: none,
    listOverrides: none,
    listPartOverrides: none,
    listItems: none,
    listShipments: none,
    listDgConsignments: none,
  }
  return { ...actual, localStore: store as LocalStore }
})

const { App } = await import('./App')

const SCHEDULE_B = fs.readFileSync(path.resolve(import.meta.dirname, '../public/data/schedule-b.json'), 'utf8')

let container: HTMLDivElement | null = null
let root: Root | null = null

beforeEach(() => {
  lastCheck = null
  vi.stubGlobal('crypto', webcrypto)
  savedAppearance = 'system'
  consignees.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(SCHEDULE_B, { status: 200, headers: { 'content-type': 'application/json' } })),
  )
})
afterEach(async () => {
  const r = root
  if (r) await act(async () => r.unmount())
  container?.remove()
  root = null
  container = null
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const settle = async () => {
  for (let i = 0; i < 20; i++) await act(async () => new Promise((resolve) => setTimeout(resolve, 5)))
}
const mount = async () => {
  container = document.createElement('div')
  document.body.append(container)
  const r = createRoot(container)
  root = r
  await act(async () => r.render(<App />))
  await settle()
}
const upload = async (name: string, spec: InHouseCiSpec, selectSli = true) => {
  const bytes = buildXlsx([{ name: 'INV', rows: inHouseCiGrid(spec) }])
  const file = new File([bytes as BlobPart], name)
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  })
  const input = container!.querySelector<HTMLInputElement>('input[type="file"]')!
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))
  await settle()
  if (selectSli && !carrierSelect().value) await selectValue(carrierSelect(), 'sli')
}

const pickBlank = async (source: string | null) => {
  const bytes = source ? new Uint8Array(fs.readFileSync('src/test/blank-forms/' + source + '-sli.pdf')) : new Uint8Array()
  const file = new File([bytes], 'sample.pdf')
  Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.buffer })
  const input = container!.querySelector<HTMLInputElement>('input[aria-label="Blank SLI file"]')!
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))
  await settle()
}
/** The list at the top of the shipment's manual fields. */
const unconfirmedNote = () =>
  [...container!.querySelectorAll('[role="note"]')].find((n) =>
    /nobody has chosen them for this shipment/.test(n.textContent ?? ''),
  )
const text = () => container!.textContent ?? ''

describe('declared values nobody chose, through the application', () => {
  it('names the starting values on a first shipment, in the fields and in the checks, until confirmed', async () => {
    await mount()
    await upload('first.xlsx', simpleInHouseCi())

    expect(unconfirmedNote()?.textContent).toContain('Consignee type "Reseller": the starting value, not chosen for this shipment')
    // The same finding reaches the checks list, which is what the history record is built from.
    const inChecks = 'Routed export "No": the starting value, not chosen for this shipment. Each is filed as shown.'
    expect(text()).toContain('Declared values chosen for this shipment')
    expect(text()).toContain(inChecks)

    // Choosing a value is confirming it: that one leaves both lists, and the others stay.
    const consigneeType = [...container!.querySelectorAll('label')]
      .filter((l) => l.textContent === 'Ultimate consignee type')
      .map((l) => document.getElementById(l.htmlFor) as HTMLSelectElement)[0]
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(consigneeType, 'GOVERNMENT_ENTITY')
      consigneeType.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(text()).not.toContain('Consignee type "')
    expect(unconfirmedNote()?.querySelectorAll('li')).toHaveLength(3)
    expect(text()).toContain(inChecks)

    const confirm = [...unconfirmedNote()!.querySelectorAll('button')].find((b) => /right for this shipment/.test(b.textContent ?? ''))!
    await act(async () => confirm.click())
    expect(unconfirmedNote()).toBeUndefined()
    expect(text()).not.toContain(inChecks)
    expect(text()).not.toContain('the starting value, not chosen for this shipment')
  })

  it('asks again for the next document: a confirmation is not carried from one shipment to another', async () => {
    await mount()
    await upload('first.xlsx', simpleInHouseCi())
    const confirm = [...unconfirmedNote()!.querySelectorAll('button')].find((b) => /right for this shipment/.test(b.textContent ?? ''))!
    await act(async () => confirm.click())
    expect(unconfirmedNote()).toBeUndefined()

    // The way a person moves on to the next document.
    const startOver = [...container!.querySelectorAll('button')].find((b) => b.textContent === 'Start over')!
    await act(async () => startOver.click())
    await act(async () => button('Discard shipment edits')!.click())
    await settle()
    await upload('second.xlsx', { ...simpleInHouseCi(), invoiceNumber: 'CI-2026-0002' })
    expect(text()).toContain('CI-2026-0002')
    expect(unconfirmedNote()?.textContent).toContain('the starting value, not chosen for this shipment')
  })

  it('marks what was carried from a saved consignee, with its date, and reports a destination the document contradicts', async () => {
    const spec = simpleInHouseCi()
    consignees.set(spec.consigneeName, {
      name: spec.consigneeName,
      consigneeId: 'SG000000000X',
      consigneeType: 'DIRECT_CONSUMER',
      partiesRelated: false,
      destinationCountry: 'Malaysia',
      lastUsed: '2026-09-03T10:00:00.000Z',
    })
    await mount()
    await upload('first.xlsx', spec)

    const note = unconfirmedNote()?.textContent ?? ''
    const carried = "carried from this consignee's shipment of 2026-09-03"
    expect(note).toContain(`Consignee ID "SG000000000X": ${carried}`)
    expect(note).toContain(`Consignee type "Direct consumer": ${carried}`)
    expect(note).toContain(`Country of destination "Malaysia": ${carried}`)
    // The document's own consignee block says Singapore.
    expect(text()).toContain('Carried destination agrees with the document')
    expect(text()).toContain('this document gives "Singapore"')
  })

  it('offers the booking facts as text, and names the carrier the shipment is keyed into', async () => {
    await mount()
    await upload('first.xlsx', simpleInHouseCi())
    const summary = () =>
      [...container!.querySelectorAll('textarea')].find((t) => t.readOnly && t.value.startsWith('Invoice: '))?.value ?? ''
    expect(summary()).toContain('Invoice: CI-2026-0001')
    expect(summary()).toContain('Destination: Singapore')
    expect(summary()).toContain('Pieces: 2')
    expect(summary()).toContain('Gross weight: 4.100 kg (9.0 lb)')
    expect(summary()).toContain('Carrier: Nippon Express')

    const carrier = container!.querySelector<HTMLSelectElement>('select[aria-label="Carrier"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(carrier, 'fedex')
      carrier.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await settle()
    expect(summary()).toContain('Carrier: FedEx')
    expect(summary()).not.toContain('Nippon')
  })

  it('records that row weights are net wherever an SLI is filled, and not for a keyed carrier', async () => {
    await mount()
    await upload('first.xlsx', simpleInHouseCi())
    const note = 'Row weights are net, filed in the shipping-weight box'
    expect(text()).not.toContain(note)
    await pickBlank('nippon-express')
    expect(text()).toContain(note)
    expect(text()).toContain('box 26, "Gross Shipping Weight"')

    const carrier = container!.querySelector<HTMLSelectElement>('select[aria-label="Carrier"]')!
    const choose = async (value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(carrier, value)
        carrier.dispatchEvent(new Event('change', { bubbles: true }))
      })
      await settle()
    }
    await pickBlank('ceva')
    expect(text()).toContain('the "Shipping Weight" column')
    await choose('fedex')
    expect(text()).not.toContain(note)
  })
})

it('shows the summed part quantity and the printed net total beside unreconciled commodity weights', async () => {
  const spec = simpleInHouseCi()
  spec.lines = [spec.lines[0], { ...spec.lines[0], quantity: 5 }]
  await mount()
  await upload('repeated-part.xlsx', spec)
  const part = [...container!.querySelectorAll('tbody tr')].find((tr) => tr.firstElementChild?.textContent === spec.lines[0].partNumber)
  expect.soft(part?.children[2].textContent).toBe('9 EA')
  const footer = [...container!.querySelectorAll('tfoot')].find((foot) => foot.textContent?.includes('Total'))
  expect(footer?.textContent).toContain('Document net: 3.200 kg')
})

it('labels derived quantities and invoice weights with their sources and keeps incompatible units separate', async () => {
  const spec = simpleInHouseCi()
  spec.lines[0] = { ...spec.lines[0], quantity: 2.5, uom: 'KG' }
  await mount()
  await upload('mixed-units.xlsx', spec)
  const row = (label: string) => [...container!.querySelectorAll('span')].find(el => el.textContent === label)?.parentElement
  expect(row('Total quantity')?.textContent).toContain('2.500 KG + 3 EA')
  expect(row('Total quantity')?.textContent).toContain('sum of invoice lines')
  expect(row('Net / gross weight')?.textContent).toContain('commercial invoice')
  const footerQuantity = container!.querySelector('tfoot tr td:nth-child(2)')?.textContent
  expect(footerQuantity?.split(' + ').sort()).toEqual(['2.500 KG', '3 EA'])
})

it('associates a shipment input with its explanatory text', async () => {
  await mount()
  await upload('hint.xlsx', simpleInHouseCi())
  const label = [...container!.querySelectorAll('label')].find(el => el.textContent === 'Consignee ID')!
  const hint = document.getElementById(label.htmlFor)?.getAttribute('aria-describedby')
  expect(document.getElementById(hint ?? '')?.textContent).toContain('EORI')
})

it('restores the saved appearance and allows returning to the system setting', async () => {
  savedAppearance = 'dark'
  await mount()
  const label = [...container!.querySelectorAll('label')].find(el => el.textContent?.startsWith('Appearance'))!
  const select = document.getElementById(label.htmlFor) as HTMLSelectElement
  expect(select.value).toBe('dark')
  expect(document.documentElement.dataset.appearance).toBe('dark')
  for (const value of ['light', 'system']) {
    await act(async () => {
      select.value = value
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(document.documentElement.dataset.appearance).toBe(value)
    expect(savedAppearance).toBe(value)
  }
})

const carrierSelect = () => container!.querySelector<HTMLSelectElement>('select[aria-label="Carrier"]')!
const button = (label: string) =>
  [...container!.querySelectorAll('button')].find((item) => item.textContent === label)
const selectValue = async (select: HTMLSelectElement, value: string) => {
  await act(async () => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

it.each(['Independent Forwarder', ''])('requires a new choice for an unmatched or missing forwarder (%s)', async (carrier) => {
  await mount()
  await upload('first.xlsx', { ...simpleInHouseCi(), carrier: 'UPS' })
  expect(carrierSelect().value).toBe('ups')
  await act(async () => button('Start over')!.click())
  await upload('next.xlsx', { ...simpleInHouseCi(), carrier }, false)
  expect(carrierSelect().value).toBe('')
  expect(text()).toContain('Choose a carrier')
  expect(button('Download keying sheet')).toBeUndefined()
  await selectValue(carrierSelect(), 'sli')
  expect(button('Download completed SLI')?.disabled).toBe(true)
  expect(button('Choose blank PDF')).toBeDefined()
})

it('exposes a single CIPL chooser and opens its native picker from the named button', async () => {
  await mount()
  const choose = button('Choose a file')!
  const input = choose.closest('section')!.querySelector<HTMLInputElement>('input[type=file]')!
  const pick = vi.spyOn(input, 'click')
  expect(input.hidden).toBe(true)
  expect(choose.tabIndex).toBe(0)
  await act(async () => choose.click())
  expect(pick).toHaveBeenCalledOnce()
})

it('rejects a multi-file drop before reading either file and accepts the next single upload', async () => {
  await mount()
  const files = [new File([], 'invoice.pdf'), new File([], 'packing.pdf')]
  const outside = new Event('drop', { bubbles: true, cancelable: true })
  Object.defineProperty(outside, 'dataTransfer', { value: { files, types: ['Files'] } })
  container!.querySelector('footer')!.dispatchEvent(outside)
  expect(outside.defaultPrevented).toBe(true)

  const read = vi.fn(async () => new ArrayBuffer(0))
  for (const file of files) Object.defineProperty(file, 'arrayBuffer', { value: read })
  const drop = new Event('drop', { bubbles: true, cancelable: true })
  Object.defineProperty(drop, 'dataTransfer', { value: { files, types: ['Files'] } })
  await act(async () => button('Choose a file')!.parentElement!.dispatchEvent(drop))
  expect(read).not.toHaveBeenCalled()
  expect(container!.querySelector('[role=alert]')?.textContent).toMatch(/combine/i)
  await upload('combined.xlsx', simpleInHouseCi())
  expect(carrierSelect().value).toBe('sli')
})

it('keeps older entries without exposing retired carrier identifiers', async () => {
  vi.spyOn(localStore, 'listShipments').mockResolvedValueOnce([{
    id: 'example-run', invoiceNumber: 'EXAMPLE', processedAt: '2026-10-01T12:00:00Z', carrierId: 'ceva',
    fileName: 'source.pdf', consigneeName: 'Test consignee', destinationCountry: 'Canada',
    totalQuantity: 1, totalValueUsd: 5, totalNetWeightKg: 0.25, lines: [], checks: [],
    settings: defaultShipmentSettings(getAdapter('columns')),
  }])
  await mount()
  const row = [...container!.querySelectorAll('tr')].find(tr => tr.textContent?.includes('Test consignee'))
  expect(row?.textContent).toContain('Previous carrier')
  expect(row?.textContent).not.toMatch(/ceva/i)
  expect(row?.textContent).toContain('Output location unavailable')
  expect(row?.textContent).not.toContain('source.pdf')
  expect(row?.querySelector('button')).toBeNull()
})

it('keeps the workbook target with the keyed carrier and retires the old Open action', async () => {
  const spec = simpleInHouseCi()
  spec.lines[1].hts = spec.lines[0].hts
  vi.spyOn(localStore, 'getProfile').mockResolvedValueOnce({
    ...EMPTY_PROFILE, usppiName: 'Example Exporter', usppiEin: '00-0000000', usppiZip: '00000',
    pointOfOrigin: 'CA', signerName: 'Test Signer', signerTitle: 'Test',
  })
  vi.spyOn(localStore, 'listPartOverrides').mockResolvedValueOnce(spec.lines.map((line) => ({
    partNumber: line.partNumber, netWeightKg: 0.5, description: line.description, updatedAt: '',
  })))
  const deliver = vi.spyOn(delivery, 'deliver').mockResolvedValue({ path: '/test/output.xlsx', fileName: 'output.xlsx' })
  await mount()
  await upload('sample.xlsx', { ...spec, netWeightKg: 3.5 })
  const target = () => container!.querySelector<HTMLSelectElement>('select[aria-label="Target application"]')!
  await selectValue(carrierSelect(), 'ups')
  expect(target().value).toBe('ups-worldship')
  expect(target().disabled).toBe(true)
  expect(button('Download keying sheet')!.disabled).toBe(false)
  await act(async () => button('Download keying sheet')!.click())
  expect(deliver.mock.calls.at(-1)?.[1]).toMatch(/ups-worldship\.xlsx$/)
  expect(button('Open')).toBeDefined()
  await selectValue(carrierSelect(), 'fedex')
  expect(target().value).toBe('fedex-ship-manager')
  expect(button('Open')).toBeUndefined()
  await selectValue(carrierSelect(), 'sli')
  expect(target().disabled).toBe(false)
  await act(async () => button('Download keying sheet')!.click())
  expect(button('Open')).toBeDefined()
  await selectValue(target(), 'ups-worldship')
  expect(button('Open')).toBeUndefined()

  let finishSave!: (file: delivery.Delivery) => void
  deliver.mockReturnValueOnce(new Promise((resolve) => { finishSave = resolve }))
  const open = vi.spyOn(delivery, 'open')
  await act(async () => button('Download keying sheet')!.click())
  await selectValue(target(), 'fedex-ship-manager')
  await act(async () => finishSave({ path: '/test/late.xlsx', fileName: 'late.xlsx' }))
  expect(open).not.toHaveBeenCalled()
  expect(button('Open')).toBeUndefined()
})

it.each(['desktop', 'browser'])('restores the delivered workbook in History after restarting on %s', async (platform) => {
  const desktop = platform === 'desktop'
  const fileName = desktop ? 'shipment_ups-worldship (2).xlsx' : 'shipment_ups-worldship.xlsx'
  const savedPath = 'C:\\Exports\\' + fileName
  const invoke = vi.fn().mockResolvedValue(null)
  if (desktop) vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  const shipments: ShipmentRecord[] = []
  vi.spyOn(localStore, 'saveShipment').mockImplementation(async row => { shipments.push(row) })
  vi.spyOn(localStore, 'listShipments').mockImplementation(async () => [...shipments])
  vi.spyOn(localStore, 'getProfile').mockResolvedValueOnce({
    ...EMPTY_PROFILE, usppiName: 'Example Exporter', usppiEin: '00-0000000', usppiZip: '00000',
    pointOfOrigin: 'CA', signerName: 'Test Signer', signerTitle: 'Test',
  })
  const spec = simpleInHouseCi()
  spec.lines[1].hts = spec.lines[0].hts
  vi.spyOn(localStore, 'listPartOverrides').mockResolvedValueOnce(spec.lines.map(line => ({
    partNumber: line.partNumber, netWeightKg: 0.5, description: line.description, updatedAt: '',
  })))
  vi.spyOn(delivery, 'deliver').mockResolvedValue({ fileName, path: desktop ? savedPath : null })
  await mount()
  await upload('source.xlsx', { ...spec, netWeightKg: 3.5 })
  await pickBlank('ceva')
  await selectValue(container!.querySelector<HTMLSelectElement>('select[aria-label="Target application"]')!, 'ups-worldship')
  await act(async () => button('Download keying sheet')!.click())
  expect(shipments).toHaveLength(1)
  await selectValue(carrierSelect(), 'ups')
  await act(async () => button('Start over')!.click())
  await act(async () => button('Discard shipment edits')!.click())
  expect(text()).toContain(fileName)
  await act(async () => root!.unmount())
  container!.remove()
  await mount()
  const row = [...container!.querySelectorAll('tr')].find(tr => tr.textContent?.includes(fileName))
  expect(row?.textContent).toContain('SLI')
  expect(row?.textContent).toContain('UPS WorldShip keying sheet')
  const open = row!.querySelector('button')
  if (desktop) {
    expect(open?.getAttribute('aria-label')).toBe('Open ' + fileName)
    invoke.mockRejectedValueOnce('The saved file is no longer there.')
    await act(async () => open!.click())
    expect(invoke).toHaveBeenLastCalledWith('open_output', { path: savedPath })
    expect(row!.querySelector('[role=alert]')?.textContent).toMatch(/moved or renamed/i)
    await act(async () => open!.click())
    expect(row!.querySelector('[role=alert]')).toBeNull()
  } else {
    expect(open).toBeNull()
    expect(row!.textContent).toMatch(/browser.*downloads/i)
  }
})

it('offers exporter setup before upload and links a blocked draft to its missing field and part', async () => {
  await mount()
  expect(text()).toContain('Exporter profile')
  const spec = simpleInHouseCi()
  spec.lines[1].hts = ''
  await upload('review.xlsx', spec)
  const target = (id: string) => container!.querySelector<HTMLAnchorElement>(`a[href="#${id}"]`)
  expect(target('profile-usppiName')).toBeTruthy()
  expect(document.getElementById('profile-usppiName')?.tagName).toBe('INPUT')
  const id = 'part-code-' + spec.lines[1].partNumber
  expect(target(id)).toBeTruthy()
  expect(document.getElementById(id)?.tagName).toBe('INPUT')
  expect(target('shipment-checks')).toBeTruthy()
})

it('keeps edited shipment fields on cancel and resets an untouched draft immediately', async () => {
  await mount()
  await upload('review.xlsx', simpleInHouseCi())
  await act(async () => button('Start over')!.click())
  expect(button('Choose a file')).toBeDefined()
  await upload('next.xlsx', simpleInHouseCi())
  await selectValue(carrierSelect(), 'fedex')
  await act(async () => button('Start over')!.click())
  expect(button('Keep editing')).toBeDefined()
  await act(async () => button('Keep editing')!.click())
  expect(carrierSelect().value).toBe('fedex')
  await act(async () => button('Start over')!.click())
  await act(async () => button('Discard shipment edits')!.click())
  expect(button('Choose a file')).toBeDefined()
})

it('previews the sum of individually rounded CEVA rows and leaves other carriers in cents', async () => {
  const spec = simpleInHouseCi()
  for (const line of spec.lines) { line.quantity = 1; line.unitPrice = 10.49 }
  await mount()
  await upload('preview.xlsx', spec)
  expect(text()).not.toContain('Filed USD')
  await pickBlank('ceva')
  const header = [...container!.querySelectorAll('th')].find(el => el.textContent === 'Filed USD')
  expect(header).toBeDefined()
  const total = header!.closest('table')!.querySelector('tfoot tr')!
  expect(total.lastElementChild?.textContent).toBe('20')
  expect(total.lastElementChild?.previousElementSibling?.textContent).toBe('20.98')
})

it('directs a recognized item master to its own importer before any import', async () => {
  await mount()
  const data = buildXlsx([{ name: 'Parts', rows: [['Part Number', 'Weight (G)'], ['TEST-PART', '50']] }])
  const file = new File([data as BlobPart], 'parts.xlsx')
  Object.defineProperty(file, 'arrayBuffer', { value: async () => data })
  const input = container!.querySelector<HTMLInputElement>('input[type=file]')!
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))
  await settle()
  expect(container!.querySelector('[role=alert]')?.textContent).toMatch(/appears to be an item master/i)
  expect(container!.querySelector('[role=alert] a')?.getAttribute('href')).toBe('#item-master-file')
  expect(text()).toContain('replace the library or update matching parts')
})

it('announces a failed Census check, keeps the installed revision usable and restores the outcome', async () => {
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke: async (cmd: string) => {
    if (cmd === 'fetch_concordance') throw new Error('Test connection refused')
    return null
  } })
  await mount()
  await act(async () => button('Check for a new revision')!.click())
  const alert = container!.querySelector('[role=alert]')
  expect(alert?.textContent).toMatch(/continue reviewing shipments/i)
  expect(alert?.querySelector('details')?.textContent).toContain('Test connection refused')
  expect(button('Retry Census check')).toBeDefined()
  expect(lastCheck).toMatchObject({ outcome: 'failed' })
  const stamp = container!.querySelector('time')!.dateTime
  await act(async () => root!.unmount())
  container!.remove()
  await mount()
  expect(container!.querySelector('time')?.dateTime).toBe(stamp)
  expect(button('Retry Census check')).toBeDefined()
})

it('saves only an operator link, fetches on request, rejects wrong bytes and offers browser fallback', async () => {
  const invoke = vi.fn().mockResolvedValue(null)
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  const link = { label: 'Sample forwarder', url: 'https://forms.example.org/blank.pdf' }
  const save = vi.spyOn(localStore, 'saveFormLinks')
  const read = vi.spyOn(localStore, 'getFormLinks')
  await mount()
  await act(async () => button('Add carrier')!.click())
  const details = container!.querySelector('details')!
  const inputs = details.querySelectorAll('input')
  for (const [index, value] of [link.label, link.url].entries()) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(inputs[index], value)
      inputs[index].dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  await act(async () => button('Save carrier')!.click())
  expect(save).toHaveBeenCalledWith([link], [])
  read.mockResolvedValue([link])
  await upload('invoice.xlsx', { ...simpleInHouseCi(), carrier: 'Test Agent' })
  expect(invoke.mock.calls.flat()).not.toContain('fetch_blank_form')
  expect(text()).not.toMatch(/Nippon|\bCEVA\b|NEU-/i)
  expect(container!.innerHTML).not.toMatch(/NEU-\d/i)
  invoke.mockResolvedValueOnce(new ArrayBuffer(10))
  await act(async () => button('Fetch PDF')!.click())
  expect(invoke).toHaveBeenLastCalledWith('fetch_blank_form', { url: link.url })
  expect(text()).toMatch(/original supported blank/)
  await act(async () => button('Open in browser')!.click())
  expect(invoke).toHaveBeenLastCalledWith('open_form_link', { url: link.url })
  const bytes = new Uint8Array(fs.readFileSync('src/test/blank-forms/ceva-sli.pdf'))
  invoke.mockResolvedValueOnce(bytes.buffer)
  await act(async () => button('Fetch PDF')!.click())
  await settle()
  expect(text()).toContain('Verified layout')
  await act(async () => button('Remove')!.click())
  expect(save).toHaveBeenLastCalledWith([], [link])
  await pickBlank(null)
  expect(text()).not.toContain('Verified layout')
  expect(button('Download completed SLI')!.disabled).toBe(true)
})

it('gates only the PDF on confirmation, delivers a neutral editable form and clears it on switching', async () => {
  const spec = simpleInHouseCi()
  spec.lines[1].hts = spec.lines[0].hts
  vi.spyOn(localStore, 'getProfile').mockResolvedValueOnce({
    ...EMPTY_PROFILE, usppiName: 'Example Exporter', usppiEin: '00-0000000', usppiZip: '00000',
    pointOfOrigin: 'CA', signerName: 'Example', signerTitle: 'Lead',
  })
  vi.spyOn(localStore, 'listPartOverrides').mockResolvedValueOnce(spec.lines.map(line => ({
    partNumber: line.partNumber, netWeightKg: 0.5, description: line.description, updatedAt: '',
  })))
  const deliver = vi.spyOn(delivery, 'deliver').mockResolvedValue({ path: null, fileName: 'example_SLI.pdf' })
  await mount()
  await upload('shipment.xlsx', { ...spec, netWeightKg: 3.5 })
  expect(button('Download keying sheet')!.disabled).toBe(false)
  expect(button('Download completed SLI')!.disabled).toBe(true)
  await pickBlank('nippon-express')
  expect(button('Download completed SLI')!.disabled).toBe(true)
  const confirm = container!.querySelector<HTMLInputElement>('#blank-sli input[type=checkbox]')!
  await act(async () => confirm.click())
  expect(button('Download completed SLI')!.disabled).toBe(false)
  await act(async () => button('Download completed SLI')!.click())
  await act(async () => {
    await vi.waitFor(() => expect(deliver).toHaveBeenCalledOnce(), { timeout: 3000 })
  })
  expect(deliver).toHaveBeenCalledOnce()
  expect(deliver.mock.calls[0][1]).toMatch(/_SLI\.pdf$/)
  const { PDFDocument } = await import('pdf-lib')
  const filled = await PDFDocument.load(deliver.mock.calls[0][2])
  expect(filled.getForm().getTextField('5a FORWARDING AGENT').getText()).toBe('Nippon Express USA, Inc.')
  expect(filled.getForm().getTextField('1a. USPPI').getText()).toContain('Example Exporter')
  await selectValue(carrierSelect(), 'ups')
  await selectValue(carrierSelect(), 'sli')
  expect(text()).not.toContain('Verified layout')
  expect(button('Download completed SLI')!.disabled).toBe(true)
})

async function fillCarrierInput(label: string, value: string) {
  const fieldLabel = [...container!.querySelectorAll('label')].find(l => l.textContent === label)
  const input = fieldLabel!.control as HTMLInputElement
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function attachCarrierPdf(data: Uint8Array) {
  const input = container!.querySelector<HTMLInputElement>('details form input[type=file]')!
  const file = new File([data.slice()], 'broker.pdf')
  Object.defineProperty(file, 'arrayBuffer', { value: async () => data.slice().buffer })
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))
  await settle()
}

it('saves a local broker BOL, previews reviewed values and records the actual PDF after confirmation', async () => {
  // jsdom has no canvas. Complete the rendering step explicitly, checking its byte identity.
  let rendered: Uint8Array | undefined
  vi.spyOn(pdfPreview, 'PdfPreview').mockImplementation(({ bytes, onReady }) =>
    <button onClick={() => { rendered = bytes; onReady?.(bytes) }}>Finish rendering</button>)
  const { PDFDocument } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  const page = pdf.addPage()
  pdf.getForm().createTextField('Shipper').addToPage(page, { x: 50, y: 700, width: 210, height: 24 })
  const original = await pdf.save()
  const spec = simpleInHouseCi()
  spec.lines[1].hts = spec.lines[0].hts
  vi.spyOn(localStore, 'getProfile').mockResolvedValueOnce({
    ...EMPTY_PROFILE, usppiName: 'Example Exporter', usppiEin: '00-0000000', usppiZip: '00000',
    pointOfOrigin: 'CA', signerName: 'Example', signerTitle: 'Lead',
  })
  vi.spyOn(localStore, 'listPartOverrides').mockResolvedValueOnce(spec.lines.map(line => ({
    partNumber: line.partNumber, netWeightKg: 0.5, description: line.description, updatedAt: '',
  })))
  let profiles: FormLink[] = []
  vi.spyOn(localStore, 'getFormLinks').mockImplementation(async () => profiles)
  vi.spyOn(localStore, 'saveFormLinks').mockImplementation(async next => { profiles = next })
  const shipment = vi.spyOn(localStore, 'saveShipment')
  const save = vi.spyOn(delivery, 'deliver').mockResolvedValue({ fileName: 'sample_BOL.pdf', path: null })
  await mount()
  await act(async () => button('Add carrier')!.click())
  expect(button('Import JSON')!.disabled).toBe(true)
  await fillCarrierInput('Carrier name', 'Example broker')
  await fillCarrierInput('Pickup request URL or phone (optional)', '+1 202 555 0140')
  await selectValue(container!.querySelector<HTMLSelectElement>('details form select')!, 'file')
  await attachCarrierPdf(original)
  expect(text()).toContain('PDF text field')
  await selectValue(container!.querySelectorAll<HTMLSelectElement>('details form select')[1], 'bol')
  await act(async () => button('Add mapping')!.click())
  expect(button('Save carrier')!.disabled).toBe(true)
  await act(async () => container!.querySelector<HTMLInputElement>('details form input[type=checkbox]')!.click())
  await act(async () => button('Save carrier')!.click())
  expect(profiles[0]).toMatchObject({ label: 'Example broker', pickup: '+1 202 555 0140',
    mapping: { kind: 'bol', entries: [{ field: 'Shipper', source: 'usppiName' }] } })
  expect(Buffer.from(profiles[0].pdf!).equals(original)).toBe(true)
  await upload('test.xlsx', { ...spec, netWeightKg: 3.5 })
  expect(text()).toContain('Pickup · +1 202 555 0140')
  await act(async () => button('Use PDF')!.click())
  await settle()
  await act(async () => container!.querySelector<HTMLInputElement>('#blank-sli input[type=checkbox]')!.click())
  await act(async () => button('Preview BOL')!.click())
  await settle()
  expect(container!.querySelector('[aria-label="Review mapped PDF"]')?.textContent).toContain('Example Exporter')
  expect(button('Save draft BOL')!.disabled).toBe(true)
  expect(save).not.toHaveBeenCalled()
  const approve = container!.querySelector<HTMLInputElement>('[aria-label="Review mapped PDF"] input[type=checkbox]')!
  expect(approve.disabled).toBe(true)
  await act(async () => button('Finish rendering')!.click())
  expect(approve.disabled).toBe(false)
  await act(async () => approve.click())
  await act(async () => button('Save draft BOL')!.click())
  expect(save).toHaveBeenCalledOnce()
  expect(save.mock.calls[0][1]).toMatch(/_BOL\.pdf$/)
  expect(save.mock.calls[0][2]).toBe(rendered)
  const result = await PDFDocument.load(save.mock.calls[0][2])
  expect(result.getForm().getTextField('Shipper').getText()).toBe('Example Exporter')
  expect(shipment.mock.calls[0][0]).toMatchObject({ carrierId: 'bol', output: { kind: 'bol', fileName: 'sample_BOL.pdf' } })
  expect((await PDFDocument.load(original)).getForm().getTextField('Shipper').getText()).toBeUndefined()
})

it('reviews imported settings before writing and requires the same file to reactivate a local map', async () => {
  const { PDFDocument } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  pdf.addPage()
  const { digest } = await import('./carriers/mapped-form')
  const hash = await digest(new Uint8Array(await pdf.save()))
  const item: FormLink = { label: 'Manual broker', digest: hash, mapping: { digest: hash, kind: 'sli',
    entries: [{ source: 'usppiName', page: 1, x: 35, y: 450, width: 200 }] } }
  const save = vi.spyOn(localStore, 'saveFormLinks')
  await mount()
  const json = JSON.stringify({ version: 1, carriers: [item] })
  const file = new File([json], 'settings.json')
  Object.defineProperty(file, 'text', { value: async () => json })
  const input = container!.querySelector<HTMLInputElement>('[aria-label="Carrier settings JSON"]')!
  Object.defineProperty(input, 'files', { value: [file] })
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))
  expect(text()).toContain('Manual broker')
  expect(save).not.toHaveBeenCalled()
  await act(async () => button('Confirm import')!.click())
  expect(save).toHaveBeenCalledWith([item], [])
  await act(async () => button('Edit')!.click())
  pdf.addPage()
  await attachCarrierPdf(await pdf.save())
  expect(text()).toContain('This is a different PDF')
  expect(button('Save changes')!.disabled).toBe(true)
  expect(save).toHaveBeenCalledOnce()
})

it('keeps the exporter and saved carriers when the profile store could not be cleared', async () => {
  const { CLEARABLE_STORES } = await import('./store/local-store')
  const profileStore = CLEARABLE_STORES.find(([store]) => store === 'profile')!
  const profile = { ...EMPTY_PROFILE, usppiName: 'Retain Exporter' }
  vi.spyOn(localStore, 'getProfile').mockResolvedValueOnce(profile)
  const links = vi.spyOn(localStore, 'getFormLinks').mockResolvedValue([{ label: 'Hold', url: 'https://example.org/' }])
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.spyOn(localStore, 'clearAll').mockResolvedValueOnce([profileStore[1]])
  vi.spyOn(localStore, 'listShipments').mockResolvedValueOnce([{
    id: 'sample', invoiceNumber: 'TEST', processedAt: '2026-10-01T12:00:00Z', carrierId: 'sli',
    fileName: 'old.pdf', consigneeName: 'Test consignee', destinationCountry: 'Canada',
    totalQuantity: 1, totalValueUsd: 5, totalNetWeightKg: 0.25, lines: [], checks: [],
    settings: defaultShipmentSettings(getAdapter('columns')),
  }])
  await mount()
  await act(async () => button('Clear all local data')!.click())
  expect(container!.querySelector<HTMLInputElement>('#profile-usppiName')!.value).toBe('Retain Exporter')
  expect(links).toHaveBeenCalledOnce()
  expect(text()).toContain('could not be cleared')
})

it.each(['Cancel selection', 'Clear all local data'])('ignores a late form response after %s', async action => {
  const invoke = vi.fn().mockResolvedValue(null)
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.spyOn(localStore, 'listShipments').mockResolvedValueOnce([{
    id: 'example-run', invoiceNumber: 'EXAMPLE', processedAt: '2026-10-01T12:00:00Z', carrierId: 'sli',
    fileName: 'source.pdf', consigneeName: 'Test consignee', destinationCountry: 'Canada',
    totalQuantity: 1, totalValueUsd: 5, totalNetWeightKg: 0.25, lines: [], checks: [],
    settings: defaultShipmentSettings(getAdapter('columns')),
  }])
  vi.spyOn(localStore, 'getFormLinks').mockResolvedValue([{ label: 'Example', url: 'https://example.org/blank.pdf' }])
  await mount()
  await upload('shipment.xlsx', simpleInHouseCi())
  let complete!: (result: ArrayBuffer) => void
  invoke.mockReturnValueOnce(new Promise<ArrayBuffer>(resolve => { complete = resolve }))
  await act(async () => button('Fetch PDF')!.click())
  await act(async () => button(action)!.click())
  const bytes = new Uint8Array(fs.readFileSync('src/test/blank-forms/ceva-sli.pdf'))
  await act(async () => complete(bytes.buffer))
  await settle()
  expect(text()).not.toContain('Verified layout')
  expect(button('Download completed SLI')!.disabled).toBe(true)
})
