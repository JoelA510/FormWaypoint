import { expect, it } from 'vitest'
import { decodeFormLinks, formLink } from './form-links'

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
})
