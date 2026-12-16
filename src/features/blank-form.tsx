import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../components/ui'
import { readBlank, readFormFile, verifyBlank, type BlankForm } from '../carriers/blank-form'
import { getAdapter } from '../carriers/registry'
import type { DesktopBridge } from '../desktop'
import { CarrierProfiles } from './carrier-profiles'

export function BlankFormPanel({ blank, bridge, onChange, confirmed, onConfirm }: {
  blank: BlankForm | null
  bridge: DesktopBridge | null
  onChange: (next: BlankForm | null) => void
  confirmed: boolean
  onConfirm: (value: boolean) => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  useLayoutEffect(() => () => { generation.current++ }, [])

  async function select(read: () => Promise<BlankForm>) {
    const current = ++generation.current
    setPending(true)
    setError('')
    onChange(null)
    try {
      const result = await read()
      if (current === generation.current) onChange(result)
    } catch (e) {
      if (current === generation.current) {
        setError(e instanceof Error && !(e instanceof DOMException) ? e.message : 'The PDF could not be read. Select the original and try again.')
      }
    } finally {
      if (current === generation.current) setPending(false)
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t pt-4 text-sm" id="blank-sli">
      <p>Choose an original SLI or bill of lading. For a different PDF, add a carrier under Saved carriers and map its fields.</p>
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" hidden ref={picker} accept=".pdf,application/pdf" aria-label="Blank SLI file" onChange={event => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          if (files.length) void select(() => readBlank(files))
        }} />
        <Button onClick={() => picker.current?.click()}>{blank ? 'Replace blank PDF' : 'Choose blank PDF'}</Button>
        {(blank || pending) && <Button variant="ghost" onClick={() => {
          generation.current++
          onChange(null)
          setPending(false)
          setError('')
        }}>{pending ? 'Cancel selection' : 'Remove blank'}</Button>}
        <span role="status">{pending ? 'Checking blank PDF…' : blank ? (blank.label ? blank.label + ' · ' : '') + (blank.mapping ? blank.mapping.kind.toUpperCase() + ' · ' + blank.mapping.entries.length + ' mapped fields' : 'Verified layout · ' + getAdapter(blank.layout).name) : ''}</span>
      </div>
      {error && <p role="alert" className="text-[var(--color-block)]">{error}</p>}
      {blank && <label className="flex items-center gap-2">
        <input type="checkbox" checked={confirmed} onChange={e => onConfirm(e.target.checked)} />
        This is the correct form for the forwarder on this shipment.
      </label>}
      <CarrierProfiles bridge={bridge} busy={pending} invalidate={() => { onChange(null); setError('') }}
        onUse={(item, file) => void select(async () => {
          const bytes = file ? await readFormFile(file) : item.pdf ?? (bridge && item.url ? await bridge.fetchBlankForm(item.url) : null)
          if (!bytes) throw new Error('Choose the downloaded PDF or reattach a local original in Edit.')
          return { ...await verifyBlank(bytes, item.mapping, item.digest), label: item.label }
        })} />
    </div>
  )
}
