import { useState } from 'react'
import { SOURCES, type Mapping, type MappingEntry, type inspectForm } from '../carriers/mapped-form'
import { Button, Field, Input, Select } from '../components/ui'
import { PdfPreview } from './pdf-preview'

type PagePosition = Extract<MappingEntry, { page: number }>
const initial = { source: 'usppiName', page: 1, x: 24, y: 24, width: 150 }

export function MappingEditor({ info, bytes, mapping, onChange, onEditing }: {
  info: Awaited<ReturnType<typeof inspectForm>>
  bytes: Uint8Array
  mapping: Mapping
  onChange: (next: Mapping) => void
  onEditing: (active: boolean) => void
}) {
  const [index, setSelected] = useState<number | null>(null)
  function setIndex(value: number | null) {
    setSelected(value)
    onEditing(value !== null)
  }
  const [point, setPoint] = useState<PagePosition>(initial)
  const [field, setField] = useState(info.fields[0] ?? '')
  const positioned = !info.fields.length
  const pageSize = info.pages[point.page - 1]
  const update = (items: MappingEntry[]) => {
    onChange({ ...mapping, entries: items })
    setIndex(null)
  }
  const entries = mapping.entries
  const duplicate = !positioned && entries.some((e, i) => i !== index && 'field' in e && e.field === field)
  const fits = pageSize && point.x > 0 && point.y >= 2 && point.width > 0 &&
    point.x + point.width <= pageSize.width && point.y + 7 <= pageSize.height

  return (
    <section className="space-y-3 rounded-md border bg-[var(--color-sunken)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Field label="Document type">{id => <Select id={id} disabled={!!info.preset} value={mapping.kind}
          onChange={e => onChange({ ...mapping, kind: e.target.value === 'bol' ? 'bol' : 'sli' })}>
          <option value="sli">Shipper’s Letter of Instruction (SLI)</option>
          <option value="bol">Bill of Lading (BOL)</option>
        </Select>}</Field>
        {info.preset && <Button type="button" size="sm" onClick={() => { setIndex(null); onChange(info.preset!) }}>Restore suggested fields</Button>}
      </div>
      <p className="text-xs">Use only a blank you trust. Match each source to the printed label.
        Leave signatures, certifications, charges and uncertain values for manual review.</p>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,1fr)]">
        <PdfPreview key={pageSize ? point.page : 0} bytes={bytes} marker={positioned && pageSize ? point : undefined}
          onPlace={positioned ? (page, x, y) => setPoint({ ...point, page, x, y }) : undefined} />
        <div className="min-w-0 space-y-3">
          <Field label="Shipment value">{id => <Select id={id} value={point.source}
            onChange={e => setPoint({ ...point, source: e.target.value })}>
            {Object.entries(SOURCES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </Select>}</Field>
          {positioned ? <>
            <p className="text-xs">Click where the text starts or enter PDF points from the lower left.
              The highlighted line shows the available width at 7 pt.</p>
            <div className="grid grid-cols-2 gap-2">
              {(['page', 'x', 'y', 'width'] as const).map(k =>
                <Field key={k} label={({page: 'Page', x: 'Left (pt)', y: 'Bottom (pt)', width: 'Width (pt)'})[k]}>
                  {id => <Input id={id} type="number" min={1} max={k === 'page' ? info.pages.length : 14400}
                    step={k === 'page' ? 1 : 'any'} value={point[k] || ''} onChange={e => setPoint({ ...point, [k]: Number(e.target.value) })} />}
                </Field>)}
            </div>
            {!fits && <p role="alert">Choose a position and width inside the page.</p>}
          </> : <Field label="PDF text field">{id => <Select id={id} value={field} onChange={e => setField(e.target.value)}>
            {info.fields.map(name => <option key={name} value={name}>{name}</option>)}
          </Select>}</Field>}
          {duplicate && <p className="text-xs">That field is already mapped. Choose another field or edit its mapping.</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={duplicate || (positioned && !fits) || (index === null && entries.length >= 100)}
              onClick={() => {
                const entry = positioned ? point : { field, source: point.source }
                update(index === null ? [...entries, entry] : entries.map((value, i) => i === index ? entry : value))
                if (!positioned) setField(info.fields.find(f => f !== field && !entries.some(e => 'field' in e && e.field === f)) ?? field)
              }}>{index === null ? 'Add mapping' : 'Apply mapping'}</Button>
            {index !== null && <Button type="button" size="sm" onClick={() => setIndex(null)}>Cancel edit</Button>}
          </div>
          <h4 className="font-medium">Mapped fields ({entries.length})</h4>
          <ol className="max-h-64 overflow-auto rounded-md border bg-[var(--color-surface)]">
            {entries.map((entry, i) => <li key={i} className="flex flex-wrap items-center justify-between gap-2 border-b p-2 text-xs last:border-b-0">
              <div className="min-w-0 flex-1 basis-36 break-words">{SOURCES[entry.source]} →
                {'field' in entry ? ' ' + entry.field : ' Page ' + entry.page + ' (' + entry.x + ', ' + entry.y + ')'}</div>
              <Button type="button" size="sm" aria-label={'Edit mapping ' + (i + 1)} onClick={() => {
                setIndex(i)
                if ('field' in entry) { setField(entry.field); setPoint({ ...initial, source: entry.source }) }
                else setPoint(entry)
              }}>Edit</Button>
              <Button type="button" size="sm" variant="ghost" aria-label={'Remove mapping ' + (i + 1)}
                onClick={() => update(entries.filter((_, n) => n !== i))}>Remove</Button>
            </li>)}
          </ol>
          {index !== null && <p role="status">Apply or cancel your mapping edit before saving.</p>}
        </div>
      </div>
    </section>
  )
}
