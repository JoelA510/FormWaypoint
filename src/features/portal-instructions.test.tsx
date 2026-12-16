// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { SliDraft } from '../carriers/types'
import { PortalInstructions } from './portal-instructions'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const draft = {
  usppiName: 'Example Exporter',
  usppiAddressLines: ['100 Example Way', 'Exampleville, CA 94000'],
  usppiEin: '00-0000000',
  ultimateConsignee: { name: 'Example Buyer', addressLines: ['1 Example Road', 'Singapore'] },
  pointOfOrigin: 'California',
  destinationCountry: 'Singapore',
  mode: 'OCEAN',
  piecesAndDimensions: '2 cartons\r8.140 Kg gross',
  lines: [
    { description: 'Copper fittings', quantity: 700, weightKg: 4.12 },
    { description: 'Plastic washers', quantity: 800, weightKg: 3.01 },
  ],
  transportationReference: 'DEMO-BOOKING',
  shipmentReference: 'DEMO-ORDER',
  consigneePo: 'DEMO-PO',
  specialInstructions: 'Keep dry',
} as SliDraft

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

async function render(changes: Partial<SliDraft> = {}, canGenerate = true) {
  await act(async () => root.render(<PortalInstructions draft={{ ...draft, ...changes }} canGenerate={canGenerate} />))
  const panel = host.querySelector('details')!
  if (!panel.open) await act(async () => panel.querySelector('summary')!.click())
}

const fields = () => Object.fromEntries([...host.querySelectorAll('textarea')].map(field => {
  expect(field.readOnly).toBe(true)
  return [field.getAttribute('aria-label'), field.value]
}))
const copyRemarks = async () => {
  const button = host.querySelector<HTMLButtonElement>('button[aria-label="Copy SI remarks"]')!
  await act(async () => button.click())
}

it('maps only review values into the guide and copies one field on explicit request', async () => {
  const writeText = vi.fn(async () => {})
  const fetch = vi.fn()
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  vi.stubGlobal('fetch', fetch)
  await render()
  expect(fields()).toEqual({
    'Exporter (USPPI)': 'Example Exporter\n100 Example Way\nExampleville, CA 94000',
    'Ultimate consignee': 'Example Buyer\n1 Example Road\nSingapore',
    'Destination country': 'Singapore',
    'Packages and dimensions': '2 cartons\n8.140 Kg gross',
    'Commodity descriptions': 'Copper fittings\nPlastic washers',
    'Transportation reference': 'DEMO-BOOKING',
    'Shipment reference': 'DEMO-ORDER',
    'Consignee PO': 'DEMO-PO',
    'SI remarks': 'Keep dry',
  })
  expect(host.textContent).toMatch(/bill of lading type/i)
  // The legacy adapters can supply a default origin even when the exporter has not entered one.
  expect(host.textContent).toMatch(/origin and ports/i)
  expect(host.textContent).toMatch(/originals and copies/i)
  expect(host.querySelector('a, form, iframe')).toBeNull()
  expect(writeText).not.toHaveBeenCalled()
  await copyRemarks()
  expect(writeText).toHaveBeenCalledExactlyOnceWith('Keep dry')
  expect(host.textContent).toContain('Copied.')
  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Copy Destination country"]')!.click())
  expect(writeText).toHaveBeenLastCalledWith('Singapore')
  expect(host.textContent?.match(/Copied\./g)).toHaveLength(1)
  await copyRemarks()
  await render({ specialInstructions: 'Handle upright' })
  expect(host.textContent).not.toContain('Copied.')
  expect(fetch).not.toHaveBeenCalled()
  await render({}, false)
  expect(fields()).toEqual({})
  expect(host.querySelector('button')).toBeNull()
  expect(host.textContent).toMatch(/blocking checks/)
})

it('leaves missing or abbreviated fields manual and never substitutes commodity units or net weight', async () => {
  vi.stubGlobal('navigator', { clipboard: undefined })
  await render({ shipmentReference: "DEMO, 2 Add'l", piecesAndDimensions: '', destinationCountry: '' })
  expect(fields()).not.toHaveProperty('Shipment reference')
  expect(fields()).not.toHaveProperty('Packages and dimensions')
  expect(fields()).not.toHaveProperty('Destination country')
  expect(host.textContent).toMatch(/full list/)
  expect(host.textContent).toMatch(/gross weight/i)
  await copyRemarks()
  expect(host.textContent).toMatch(/Select the text/)
})
