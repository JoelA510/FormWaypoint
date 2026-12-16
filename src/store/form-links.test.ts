import { expect, it } from 'vitest'
import { decodeFormLinks, exportProfiles, formLink, importProfiles } from './form-links'

it('starts empty, normalizes public URLs and only keeps the label and URL', () => {
  expect(decodeFormLinks(undefined)).toEqual([])
  expect(decodeFormLinks([{ label: ' Example ', url: 'https://EXAMPLE.org/blank.pdf', invoice: 2 }]))
    .toEqual([{ label: 'Example', url: 'https://example.org/blank.pdf' }])
  expect(() => decodeFormLinks([null])).toThrow()
  expect(() => decodeFormLinks(Array(51).fill({ label: 'X', url: 'https://example.org/' }))).toThrow()
  expect(() => formLink('  ', 'https://example.org/')).toThrow()
})

it.each(['file:///a.pdf', 'http://example.org', 'javascript:alert(0)', 'https://localhost/a',
  'https://127.0.0.1', 'https://[::1]', 'https://user@example.org/a', 'https://example.org/?x=1',
  'https://example.org/#private', 'https://example.org:8080/', 'https://site.local/', 'https://127.1/a',
])('rejects unsafe or private link %s on both save and read', url => {
  expect(() => formLink('Example', url)).toThrow()
  expect(() => decodeFormLinks([{ label: 'Example', url }])).toThrow()
  expect(() => decodeFormLinks([{ label: 'Example', url: 'https://example.org/form', pickup: url }])).toThrow()
})

const url = 'https://forms.example.org/blank.pdf'
const link = { label: 'Example', url }
const digest = 'a'.repeat(64)
const mapping = { digest, kind: 'bol' as const, entries: [{ source: 'usppiName' as const, field: 'Shipper' }] }
const pdf = new TextEncoder().encode('%PDF-1.7\nsample bytes')

it('preserves legacy same-name carriers and allows different names for one source', () => {
  const carriers = [link, { ...link, url: url + '2' }, { ...link, label: 'Broker' }]
  expect(decodeFormLinks(carriers)).toEqual(carriers)
  expect(() => decodeFormLinks([link, { ...link, label: ' example ' }])).toThrow(/already/)
})

it('normalizes pickup sites and telephone numbers without interpreting phone text as an action', () => {
  expect(decodeFormLinks([{ ...link, pickup: ' https://EXAMPLE.org/pickup ' }]))
    .toEqual([{ ...link, pickup: 'https://example.org/pickup' }])
  expect(decodeFormLinks([{ ...link, pickup: ' +1 (555) 555-0123 x45 ' }]))
    .toEqual([{ ...link, pickup: '+1 (555) 555-0123 x45' }])
  expect(decodeFormLinks([{ ...link, pickup: '  ' }])).toEqual([link])
  for (const pickup of ['call', '12', 'tel:5551234', '5551234\n123', {}, '1'.repeat(16)]) {
    expect(() => decodeFormLinks([{ ...link, pickup }])).toThrow()
  }
})

it('requires one source with a matching map, limits local bytes and rejects damaged records', () => {
  const local = { label: 'Example', digest, pdf, mapping }
  expect(decodeFormLinks([local])).toEqual([local])
  for (const bad of [
    { label: 'Example' }, { ...link, digest }, { ...link, pdf }, { ...local, pdf: [] },
    { ...local, digest: undefined }, { ...local, digest: 'b'.repeat(64) }, { ...local, digest: 'bad' },
    { ...local, pdf: new Uint8Array(5) }, { ...link, mapping: { ...mapping, entries: [] } },
  ]) expect(() => decodeFormLinks([bad])).toThrow()
  const max = new Uint8Array(2 * 1024 * 1024)
  max.set(pdf)
  expect(() => decodeFormLinks([{ ...local, pdf: new Uint8Array(max.length + 1) }])).toThrow(/2 MiB/)
  expect(() => decodeFormLinks(Array.from({ length: 11 }, (_, i) => ({ ...local, label: String(i), pdf: max }))))
    .toThrow(/20 MiB/)
})

it('round trips only versioned settings and leaves file-only profiles waiting for their original', () => {
  const settings = { label: 'Example', digest, mapping, pickup: '555-0123' }
  const local = { ...settings, pdf, invoice: 'not portable' }
  const text = exportProfiles([local, link])
  expect(JSON.parse(text)).toEqual({ version: 1, carriers: [settings, link] })
  expect(importProfiles(text)).toEqual([settings, link])
  expect(decodeFormLinks(importProfiles(text))[0]).not.toHaveProperty('pdf')
})

it('rejects the entire import on invalid, oversized, unexpected or unsupported content', () => {
  const valid = { version: 1, carriers: [link] }
  for (const bad of [
    null, [], { version: 1 }, { ...valid, version: 2 }, { ...valid, unrelated: 'payload' },
    { ...valid, carriers: [link, { label: 'No source' }] },
    { ...valid, carriers: [{ ...link, pdf: [1] }] }, { ...valid, carriers: [{ ...link, other: 1 }] },
  ]) expect(() => importProfiles(JSON.stringify(bad))).toThrow()
  expect(() => importProfiles('{')).toThrow(/JSON/)
  expect(() => importProfiles(' '.repeat(1024 * 1024) + JSON.stringify(valid))).toThrow(/1 MiB/)
})
