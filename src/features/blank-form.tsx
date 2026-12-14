import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button, Field, Input } from '../components/ui'
import { readBlank, verifyBlank, type BlankForm } from '../carriers/blank-form'
import { getAdapter } from '../carriers/registry'
import type { DesktopBridge } from '../desktop'
import { formLink, type FormLink } from '../store/form-links'
import { localStore } from '../store/local-store'

export function FormLinks({ bridge, fetchForm, busy = false }: {
  bridge: DesktopBridge | null
  fetchForm?: (url: string) => void
  busy?: boolean
}) {
  const [links, setLinks] = useState<FormLink[] | null>(null)
  const [label, setLabel] = useState('')
  const [url, setUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    let active = true
    void localStore.getFormLinks().then(
      saved => { if (active) setLinks(saved) },
      () => { if (active) setError('Saved links could not be loaded. Choose a local PDF or reload to try again.') },
    )
    return () => { active = false }
  }, [])

  async function save(next: FormLink[], added: boolean) {
    setSaving(true)
    setStatus('')
    setError('')
    try {
      await localStore.saveFormLinks(next)
      setLinks(next)
      if (added) {
        setLabel('')
        setUrl('')
      }
      setStatus(added ? 'Link saved on this machine.' : 'Link removed.')
    } catch {
      setError('Could not save your changes. Check local storage and try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <details className="rounded-md border bg-[var(--color-surface)] px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium">Saved SLI links{links?.length ? ' (' + links.length + ')' : ''}</summary>
      <p className="mt-3 text-[var(--color-ink-soft)]">
        Save public links only. Never include shipment details or sign-in information.
        {bridge ? ' In the Carrier panel, choose Use a blank SLI and press Fetch PDF to request the displayed link without attaching shipment data.' : ''}
        {' '}Open in browser uses your browser’s cookies and settings. Download the original, then choose the PDF here.
      </p>
      {links?.map(link => (
        <div key={link.url} className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
          <div className="min-w-0 flex-1 basis-60">
            <strong className="break-words">{link.label}</strong>
            <p className="break-all text-xs text-[var(--color-ink-soft)]">{link.url}</p>
          </div>
          {bridge && fetchForm && <Button size="sm" aria-label={'Fetch PDF for ' + link.label} disabled={busy || saving} onClick={() => fetchForm(link.url)}>Fetch PDF</Button>}
          {bridge ? (
            <Button size="sm" aria-label={'Open in browser for ' + link.label} onClick={() => {
              setError('')
              void bridge.openFormLink(link.url).catch(() => setError('Could not open the browser. Copy the link above.'))
            }}>Open in browser</Button>
          ) : <a href={link.url} target="_blank" rel="noopener noreferrer" className="underline">Open in browser</a>}
          <Button size="sm" variant="ghost" disabled={busy || saving} aria-label={'Remove link for ' + link.label}
            onClick={() => void save(links.filter(item => item.url !== link.url), false)}>Remove</Button>
        </div>
      ))}
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault()
        if (!links || saving) return
        setStatus('')
        try {
          const link = formLink(label, url)
          if (links.some(item => item.url === link.url)) throw new Error('This link is already saved.')
          if (links.length >= 50) throw new Error('Remove a link before adding another. Up to 50 can be saved.')
          void save([...links, link], true)
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Check the carrier label and link.')
        }
      }}>
        <div className="min-w-0 grow basis-40">
          <Field label="Carrier label">{id => <Input id={id} value={label} maxLength={80} required disabled={saving} onChange={e => setLabel(e.target.value)} />}</Field>
        </div>
        <div className="min-w-0 grow-[3] basis-60">
          <Field label="Public HTTPS link">{id => <Input id={id} type="url" value={url} maxLength={2048} required disabled={saving} onChange={e => setUrl(e.target.value)} />}</Field>
        </div>
        <Button type="submit" disabled={!links || saving || busy}>Save link</Button>
      </form>
      <div role="status">{status}</div>
      {error && <p role="alert" className="mt-2 text-[var(--color-block)]">{error}</p>}
    </details>
  )
}

export function BlankFormPanel({ blank, bridge, onChange, confirmed, onConfirm, reset }: {
  blank: BlankForm | null
  bridge: DesktopBridge | null
  onChange: (next: BlankForm | null) => void
  confirmed: boolean
  onConfirm: (value: boolean) => void
  reset: number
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
      <p>Choose the original fillable SLI for this shipment. Supported forms use numbered boxes with shipping weight in box 26, or columns with whole-dollar values. The blank stays in memory for this shipment.</p>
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
        <span role="status">{pending ? 'Checking blank PDF…' : blank ? 'Verified layout · ' + getAdapter(blank.layout).name : ''}</span>
      </div>
      {error && <p role="alert" className="text-[var(--color-block)]">{error}</p>}
      {blank && <label className="flex items-center gap-2">
        <input type="checkbox" checked={confirmed} onChange={e => onConfirm(e.target.checked)} />
        This is the correct form for the forwarder on this shipment.
      </label>}
      <FormLinks key={reset} bridge={bridge} busy={pending}
        fetchForm={bridge ? url => void select(async () => verifyBlank(await bridge.fetchBlankForm(url))) : undefined} />
    </div>
  )
}
