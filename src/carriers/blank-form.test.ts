import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { readBlank, verifyBlank } from './blank-form'
import { detectCarrier } from './registry'

const original = (name: string) => new Uint8Array(readFileSync('src/test/blank-forms/' + name + '-sli.pdf'))

describe('selecting the user’s original blank', () => {
  it.each([['nippon-express', 'numbered'], ['ceva', 'columns']])('identifies %s by contents under any filename', async (name, layout) => {
    const bytes = original(name)
    const blank = await readBlank([new File([bytes], 'other.pdf')])
    expect(blank.layout).toBe(layout)
    expect(Buffer.from(blank.bytes).equals(bytes)).toBe(true)
    bytes[bytes.length - 8] ^= 1
    await expect(verifyBlank(bytes).then(result => result.layout)).rejects.toThrow(/original supported/)
  })
  it('does not read empty, oversized or multiple inputs', async () => {
    const file = new File([], 'none.pdf')
    const read = vi.spyOn(file, 'arrayBuffer')
    await expect(readBlank([file])).rejects.toThrow(/original/)
    await expect(readBlank([file, file])).rejects.toThrow(/one/)
    Object.defineProperty(file, 'size', { value: 50000000 })
    await expect(readBlank([file])).rejects.toThrow(/original/)
    expect(read).not.toHaveBeenCalled()
  })
  it('keeps named SLI layouts unselected and detects keyed targets', () => {
    expect(detectCarrier('Nippon Express')).toBeNull()
    expect(detectCarrier('CEVA')).toBeNull()
    expect(detectCarrier('FedEx')).toBe('fedex')
    expect(detectCarrier('UPS')).toBe('ups')
  })
})
