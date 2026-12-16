import { useState } from 'react'
import { Button, Field, Input, Select } from '../components/ui'
import { inspectBlank, readFormFile, type FormInfo } from '../carriers/blank-form'
import { decodeMapping, mappedAdapter, type Mapping } from '../carriers/mapped-form'
import { getAdapter } from '../carriers/registry'
import { formLink, type FormLink } from '../store/form-links'
import type { DesktopBridge } from '../desktop'
import { MappingEditor } from './mapping-editor'

interface Loaded {
  bytes: Uint8Array<ArrayBuffer>
  info: FormInfo
  name: string
}

export function CarrierEditor({ original, bridge, onSave, onCancel, disabled }: {
  original?: FormLink
  bridge: DesktopBridge | null
  onSave: (entry: FormLink) => Promise<void>
  onCancel: () => void
  disabled: boolean
}) {
  const [label, setLabel] = useState(original?.label ?? '')
  const [pickup, setPickup] = useState(original?.pickup ?? '')
  const [url, setUrl] = useState(original?.url ?? '')
  const [local, setLocal] = useState(!!original?.digest)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState<Loaded>()
  const [mapping, setMapping] = useState<Mapping | undefined>(original?.mapping)
  const [editing, setEditing] = useState(false)
  const [replace, setReplace] = useState(false)
  const [isBlank, setIsBlank] = useState(false)
  const [inspectionFailed, setInspectionFailed] = useState(false)
  const stored = !replace && local ? original?.pdf : undefined
  const expected = !replace ? original?.digest ?? original?.mapping?.digest : undefined

  function resetSource() {
    setInspectionFailed(false)
    setLoaded(undefined)
    setMapping(undefined)
    setReplace(true)
    setIsBlank(false)
    setEditing(false)
    setError('')
  }

  async function inspect(read: () => Promise<Uint8Array<ArrayBuffer>>, name: string) {
    setBusy(true)
    setError('')
    setIsBlank(false)
    setLoaded(undefined)
    setEditing(false)
    try {
      const bytes = await read()
      const info = await inspectBlank(bytes)
      if (expected && info.digest !== expected) {
        throw new Error('This is a different PDF. Reattach the original or choose Replace source to create a new mapping.')
      }
      setMapping('layout' in info ? undefined : (mapping?.digest === info.digest ? mapping : info.preset) ??
        { kind: 'sli', digest: info.digest, entries: [] })
      setLoaded({ bytes, info, name })
      setInspectionFailed(false)
    } catch (e) {
      setInspectionFailed(true)
      setError(e instanceof Error && !(e instanceof DOMException) ? e.message : 'Unable to read the PDF. Check the original and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    setError('')
    setBusy(true)
    try {
      const entry: FormLink = local ? { label } : formLink(label, url)
      if (local) {
        entry.digest = loaded?.info.digest ?? expected
        entry.pdf = loaded?.bytes ?? stored
        if (!entry.pdf || !entry.digest) throw new Error('Choose the original blank PDF first.')
      }
      if (pickup.trim()) entry.pickup = pickup.trim()
      if (mapping) {
        if (!mapping.entries.length) throw new Error('Add at least one field mapping for this PDF.')
        entry.mapping = decodeMapping(mapping)
        if (loaded && !(await mappedAdapter(entry.mapping).verifyTemplate(loaded.bytes)).ok) {
          throw new Error('Check the mapping against the selected blank.')
        }
      }
      await onSave(entry)
    } catch (e) {
      setError(e instanceof Error && !(e instanceof DOMException) ? e.message : 'Could not save this carrier. Check local storage.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="mt-3 space-y-3 rounded-md border p-4" data-pending-edit="carrier settings"
      onSubmit={e => { e.preventDefault(); if (!busy && !disabled && !inspectionFailed && !editing && (!loaded || isBlank)) void save() }}>
      <fieldset disabled={busy || disabled} className="min-w-0 space-y-3">
        <legend className="mb-2 text-base font-semibold">{original ? 'Edit carrier' : 'Add a carrier'}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Carrier name">{id => <Input id={id} value={label} maxLength={80} required onChange={e => setLabel(e.target.value)} />}</Field>
          <Field label="Form source">{id => <Select id={id} value={local ? 'file' : 'url'} onChange={e => {
            setLocal(e.target.value === 'file')
            resetSource()
          }}>
            <option value="url">Public HTTPS link</option>
            <option value="file">Blank PDF on this machine</option>
          </Select>}</Field>
          {!local && <Field label="SLI or BOL URL" hint="Public links only. Exclude shipment details and sign-in information.">
            {id => <Input id={id} type="url" value={url} required maxLength={2048} onChange={e => {
              setUrl(e.target.value)
              resetSource()
            }} />}
          </Field>}
          <Field label="Pickup request URL or phone (optional)" hint="For reference only. FormWaypoint never requests pickup.">
            {id => <Input id={id} value={pickup} maxLength={2048} onChange={e => setPickup(e.target.value)} />}
          </Field>
        </div>
        {inspectionFailed && !expected && <Button type="button" size="sm" onClick={resetSource}>Discard failed selection</Button>}
        {expected && <div className="flex flex-wrap items-center gap-3 text-xs">
          <span>{stored ? 'Saved blank PDF' : local ? 'Reattach the matching original' : 'Mapped PDF'} · SHA-256 {expected.slice(0, 12)}…</span>
          {stored && !loaded && <Button type="button" size="sm" onClick={() => void inspect(async () => stored, 'Saved blank')}>Review fields</Button>}
          <Button type="button" size="sm" onClick={resetSource}>Replace source</Button>
        </div>}
        <div className="space-y-2 border-t pt-3">
          <p className="text-xs text-[var(--color-ink-soft)]">{local
            ? 'Choose an empty original up to 2 MiB. A copy stays in this local profile until replaced or deleted.'
            : 'Optional for a link. To map a custom form, choose a downloaded copy or fetch the PDF now. Only the link and mapping will be saved.'}</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="max-w-full cursor-pointer rounded-md border px-3 py-2 text-sm font-medium focus-within:ring-2">
              {local ? 'Choose carrier PDF' : 'Choose PDF for mapping'}
              <input className="sr-only" type="file" accept=".pdf,application/pdf" onChange={e => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void inspect(() => readFormFile(file), file.name)
              }} />
            </label>
            {!local && bridge && <Button type="button" disabled={!url.trim()} onClick={() =>
              void inspect(() => bridge.fetchBlankForm(formLink(label, url).url), 'Downloaded blank')}>Fetch for mapping</Button>}
            {loaded && <span className="break-all text-xs">{loaded.name} · SHA-256 {loaded.info.digest.slice(0, 12)}…</span>}
          </div>
        </div>
        {loaded && ('layout' in loaded.info ? <p>Verified layout · {getAdapter(loaded.info.layout).name}</p> :
          mapping && <MappingEditor key={loaded.info.digest} bytes={loaded.bytes} info={loaded.info} mapping={mapping}
            onChange={setMapping} onEditing={setEditing} />)}
        {loaded && <label className="flex items-start gap-2">
          <input type="checkbox" required checked={isBlank} onChange={e => setIsBlank(e.target.checked)} />
          I checked this original for previous entries and confirm it is a blank form.
        </label>}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" type="submit" disabled={inspectionFailed || editing || (!!loaded && !isBlank)}>{original ? 'Save changes' : 'Save carrier'}</Button>
          <Button variant="ghost" type="button" onClick={onCancel}>Cancel</Button>
        </div>
      </fieldset>
      {busy && <p role="status">Checking carrier settings…</p>}
      {error && <p role="alert" className="text-[var(--color-block)]">{error}</p>}
    </form>
  )
}
