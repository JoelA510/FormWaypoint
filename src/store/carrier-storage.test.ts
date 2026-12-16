import { expect, it, vi } from 'vitest'
import { indexedDbStore } from './local-store'

// The host test environment has no IndexedDB. Require the read and write to use the
// same store inside a readwrite transaction. Supply the competing tab's current value.
const db = vi.hoisted(() => {
  let saved: unknown
  const read = async (key: string) => {
    expect(key).toBe('formLinks')
    return structuredClone(saved)
  }
  const get = async (store: string, key: string) => {
    expect(store).toBe('profile')
    return read(key)
  }
  const put = vi.fn(async (value: unknown, key: string) => {
    expect(key).toBe('formLinks')
    saved = structuredClone(value)
  })
  const transaction = vi.fn((store: string, mode: string) => {
    expect([store, mode]).toEqual(['profile', 'readwrite'])
    return { store: { get: read, put }, done: Promise.resolve() }
  })
  return { get, put, transaction }
})
vi.mock('idb', () => ({ openDB: async () => db }))

it('rejects a combined profile list too large to export before changing local storage', async () => {
  const entries = Array.from({ length: 100 }, (_, i) => ({ field: '名'.repeat(117) + i, source: 'usppiName' }))
  const mapping = { digest: '0'.repeat(64), kind: 'sli' as const, entries }
  const large = Array.from({ length: 40 }, (_, i) => ({ label: 'Example ' + i, url: 'https://example.org/', mapping }))
  await expect(indexedDbStore.saveFormLinks(large, [])).rejects.toThrow(/1 MiB/)
  expect(db.transaction).not.toHaveBeenCalled()
})

it('retains concurrent edits and rejects stale saves after a clear or file reattachment', async () => {
  const carrier = { label: 'Example', url: 'https://example.org/blank.pdf' }
  const initial = await indexedDbStore.getFormLinks()
  await indexedDbStore.saveFormLinks([carrier], initial)
  expect(db.transaction).toHaveBeenCalledOnce()
  const first = await indexedDbStore.getFormLinks()
  const changed = [{ ...carrier, pickup: '555-0123' }]
  await indexedDbStore.saveFormLinks(changed, first)
  await expect(indexedDbStore.saveFormLinks([], first)).rejects.toThrow(/reload/i)
  expect(await indexedDbStore.getFormLinks()).toEqual(changed)
  await indexedDbStore.saveFormLinks([], changed)
  await expect(indexedDbStore.saveFormLinks(first, changed)).rejects.toThrow(/reload/i)
  expect(await indexedDbStore.getFormLinks()).toEqual([])

  const pdf = new TextEncoder().encode('%PDF-1.7\nExample')
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', pdf))
  const digest = Array.from(hash, n => n.toString(16).padStart(2, '0')).join('')
  const unlinked = [{ label: 'Example', digest }]
  const attached = [{ ...unlinked[0], pdf }]
  await indexedDbStore.saveFormLinks(unlinked, [])
  const submitted = pdf.slice()
  const pending = indexedDbStore.saveFormLinks([{ ...attached[0], pdf: submitted }], unlinked)
  submitted.fill(0)
  await pending
  await expect(indexedDbStore.saveFormLinks([], unlinked)).rejects.toThrow(/reload/i)
  const damaged = [{ ...attached[0], digest: 'a'.repeat(64) }]
  await expect(indexedDbStore.saveFormLinks(damaged, attached)).rejects.toThrow(/match/)
  expect(await indexedDbStore.getFormLinks()).toEqual(attached)
  await db.put(damaged, 'formLinks')
  await expect(indexedDbStore.getFormLinks()).rejects.toThrow(/match/)
})
