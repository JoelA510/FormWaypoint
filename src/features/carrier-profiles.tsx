import { useEffect, useRef, useState } from 'react'
import { Badge, Button } from '../components/ui'
import type { DesktopBridge } from '../desktop'
import { deliver } from '../lib/deliver'
import { decodeFormLinks, exportProfiles, importProfiles, MAX_PROFILE_BYTES, type FormLink } from '../store/form-links'
import { localStore } from '../store/local-store'
import { CarrierEditor } from './carrier-editor'

function ExternalLink({ bridge, url, title, children, onError }: {
  bridge: DesktopBridge | null
  url: string
  title: string
  children: string
  onError: () => void
}) {
  return bridge ? (
    <Button size="sm" aria-label={title} onClick={() => void bridge.openFormLink(url).catch(onError)}>{children}</Button>
  ) : <a href={url} aria-label={title} target="_blank" rel="noopener noreferrer" className="underline">{children}</a>
}

export function CarrierProfiles({ bridge, onUse, invalidate, busy = false }: {
  bridge: DesktopBridge | null
  onUse?: (carrier: FormLink, file?: File) => void
  invalidate?: () => void
  busy?: boolean
}) {
  const [profiles, setProfiles] = useState<FormLink[] | null>(null)
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [incoming, setIncoming] = useState<FormLink[]>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const locked = busy || saving
  useEffect(() => {
    let active = true
    void localStore.getFormLinks().then(
      saved => {
        if (!active) return
        setProfiles(saved)
      },
      () => { if (active) setError('Could not load saved carriers. Try reloading or choose a blank for this shipment.') },
    )
    return () => { active = false }
  }, [])

  async function run(action: () => Promise<void>) {
    setSaving(true)
    setStatus('')
    setError('')
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error && !(e instanceof DOMException) ? e.message : 'Could not complete this change. Check local storage.')
    } finally {
      setSaving(false)
    }
  }

  async function save(next: FormLink[], message: string) {
    if (!profiles || locked) return
    const decoded = decodeFormLinks(next)
    await localStore.saveFormLinks(decoded, profiles)
    setProfiles(decoded)
    setIncoming(undefined)
    setEditing(null)
    setError('')
    setStatus(message)
  }

  function edit(index: number | 'new') {
    invalidate?.()
    setEditing(index)
    setStatus('')
    setError('')
  }

  function browserError() {
    setError('Could not open the browser. Copy the displayed link.')
  }

  return (
    <details className="rounded-md border bg-[var(--color-surface)] px-4 py-3 text-sm"
      open={onUse && profiles?.length ? true : undefined}>
      <summary className="cursor-pointer font-medium">Saved carriers{profiles?.length ? ' (' + profiles.length + ')' : ''}</summary>
      <p className="mt-2 text-xs text-[var(--color-ink-soft)]">
        Keep SLI and BOL sources and pickup contacts on this machine. A link is contacted only when you request it.
        Opening a site uses your browser’s settings and cookies. Never include sign-in or shipment data.
      </p>
      {profiles?.map((item, i) => (
        <div key={i} className="mt-3 flex flex-wrap items-center gap-3 border-t pt-3">
          <div className="min-w-0 flex-1 basis-60 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="break-all">{item.label}</strong>
              {item.mapping && <Badge>{item.mapping.kind} · {item.mapping.entries.length} fields</Badge>}
            </div>
            <p className="break-all text-xs text-[var(--color-ink-soft)]">
              {item.url ?? (item.pdf ? 'Local PDF' : 'Reattach original in Edit') + ' · ' + item.digest?.slice(0, 12) + '…'}
            </p>
            {item.pickup && <div className="flex flex-wrap items-center gap-2">
              <span className="break-all text-xs">Pickup · {item.pickup}</span>
              {item.pickup.startsWith('https://') &&
                <ExternalLink bridge={bridge} url={item.pickup} title={'Open pickup site for ' + item.label} onError={browserError}>Open pickup site</ExternalLink>}
            </div>}
          </div>
          {item.url && <ExternalLink bridge={bridge} url={item.url} title={'Open in browser for ' + item.label} onError={browserError}>Open in browser</ExternalLink>}
          <fieldset className="flex flex-wrap items-center gap-2" disabled={locked || editing !== null || !!incoming}>
            {onUse && (item.pdf || (bridge && item.url)) &&
              <Button variant="primary" size="sm" aria-label={(item.pdf ? 'Use PDF for ' : 'Fetch PDF for ') + item.label}
                onClick={() => onUse(item)}>{item.pdf ? 'Use PDF' : 'Fetch PDF'}</Button>}
            {onUse && item.url && <label className="cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium focus-within:ring-2">
              Use downloaded PDF
              <input className="sr-only" type="file" accept=".pdf,application/pdf" aria-label={'Use downloaded PDF for ' + item.label} onChange={e => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) onUse(item, file)
              }} />
            </label>}
            <Button size="sm" aria-label={'Edit ' + item.label} onClick={() => edit(i)}>Edit</Button>
            <Button size="sm" variant="ghost" aria-label={'Remove ' + item.label} onClick={() => {
              if ((item.pdf || item.mapping) && !window.confirm('Remove this carrier, including its saved PDF and mappings?')) return
              invalidate?.()
              void run(() => save(profiles.filter((_, n) => n !== i), 'Carrier removed.'))
            }}>Remove</Button>
          </fieldset>
        </div>
      ))}
      {profiles && !incoming && editing !== null && <CarrierEditor key={editing} bridge={bridge} disabled={locked}
        original={typeof editing === 'number' ? profiles[editing] : undefined}
        onCancel={() => setEditing(null)}
        onSave={item => save(editing === 'new' ? [...profiles, item] : profiles.map((old, i) => i === editing ? item : old), 'Carrier saved on this machine.')} />}
      {profiles && !incoming && <div className="mt-4 flex flex-wrap items-center gap-2">
        {editing === null && <Button disabled={locked} size="sm" onClick={() => edit('new')}>Add carrier</Button>}
        <input ref={picker} type="file" hidden accept=".json,application/json" aria-label="Carrier settings JSON" onChange={e => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          void run(async () => {
            if (file.size > MAX_PROFILE_BYTES) throw new Error('Choose a settings file up to 1 MiB.')
            const items = importProfiles(await file.text())
            if (!items.length) throw new Error('This file contains no carriers.')
            decodeFormLinks([...profiles, ...items])
            setIncoming(items)
          })
        }} />
        <Button size="sm" disabled={locked || editing !== null} onClick={() => picker.current?.click()}>Import JSON</Button>
        {!!profiles.length && <Button size="sm" disabled={locked || editing !== null} onClick={() => void run(async () => {
          const result = await deliver(bridge, 'FormWaypoint-carriers.json', new TextEncoder().encode(exportProfiles(profiles)), 'application/json')
          setStatus('Saved settings to ' + (result.path ?? result.fileName) + '. Keep your original PDFs separately.')
        })}>Export JSON</Button>}
        <p className="text-xs text-[var(--color-ink-soft)]">JSON includes names, links, contacts and mappings. Blank PDFs stay here.</p>
      </div>}
      {incoming && profiles && <div className="mt-3 space-y-2 rounded-md border p-3">
        <strong>Review {incoming.length} imported carrier(s)</strong>
        <p>Only import settings you trust. Check all links and mappings before using them. Reattach local PDFs in Edit.</p>
        <ul>{incoming.map((item, i) => <li key={i} className="break-all py-1">
          {item.label} · {item.url ?? 'Local PDF ' + item.digest?.slice(0, 12)}
          {item.pickup && ' · ' + item.pickup}
          {item.mapping && ' · ' + item.mapping.entries.length + ' mapped fields'}
        </li>)}</ul>
        <Button size="sm" disabled={locked} onClick={() => void run(() => save([...profiles, ...incoming], 'Carriers imported.'))}>Confirm import</Button>{' '}
        <Button size="sm" disabled={locked} onClick={() => setIncoming(undefined)}>Cancel import</Button>
      </div>}
      <p role="status" className="mt-1 break-all text-xs">{status}</p>
      {error && <p role="alert" className="mt-2 text-[var(--color-block)]">{error}</p>}
    </details>
  )
}
