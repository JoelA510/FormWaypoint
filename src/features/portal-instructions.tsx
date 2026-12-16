import { useRef, useState } from 'react'
import type { SliDraft } from '../carriers/types'
import { Button, Textarea } from '../components/ui'

const grid = 'grid gap-3 sm:grid-cols-2'
const step = 'mt-4 font-medium'

// Yusen Vantage Focus – Book, “How to submit SI?” (8 October 2024).
// Keep the portal's booking-only decisions separate from the local shipment draft.
export function PortalInstructions({ draft, canGenerate }: { draft: SliDraft; canGenerate: boolean }) {
  // Only the most recent clipboard operation can report success, even if requests finish out of order.
  const request = useRef(0)
  const [result, setResult] = useState<{ label: string; value: string; message: string } | null>(null)

  async function copy(label: string, value: string) {
    const current = ++request.current
    setResult(null)
    let message = 'Copied.'
    try {
      if (!navigator.clipboard?.writeText) throw new Error('No clipboard')
      await navigator.clipboard.writeText(value)
    } catch {
      // Missing clipboard support and permission refusals both leave manual selection available.
      message = 'Select the text and copy it manually.'
    }
    if (request.current === current) setResult({ label, value, message })
  }

  function entry(label: string, text: string) {
    const value = text.trim().replace(/\r\n?/g, '\n')
    // A draft can abbreviate a list to fit a PDF box. Never offer that summary for copying.
    const abbreviated = /, \d+ Add'l$/.test(value)
    const available = value && !abbreviated
    return (
      <div className="min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium">{label}</span>
          {available && <Button type="button" size="sm" aria-label={'Copy ' + label} onClick={() => void copy(label, value)}>Copy</Button>}
        </div>
        {available ? (
          <Textarea readOnly aria-label={label} className="min-h-0" rows={Math.min(5, value.split('\n').length)} value={value} />
        ) : (
          <p className="text-xs text-[var(--color-ink-soft)]">
            {abbreviated ? 'Use the full list from your records.' : 'No draft value. Check your booking.'}
          </p>
        )}
        <span role="status" className="text-xs">{result?.label === label && result.value === value ? result.message : ''}</span>
      </div>
    )
  }

  const descriptions = draft.lines.map(line => line.description.trim())
  return (
    <details className="rounded-md border px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium">Yusen Logistics · Vantage shipping instructions</summary>
      {!canGenerate ? (
        <p className="mt-2">Resolve the blocking checks before copying shipping instructions.</p>
      ) : (
        <div className="mt-2 space-y-2">
          <p>Use this offline guide alongside a confirmed booking. Compare each value before copying it.
            FormWaypoint does not connect to Yusen or submit instructions.</p>
          <h3 className={step}>1. Involved parties</h3>
          <p>Verify the shipper and consignee against the booking. Check any additional notify parties separately.</p>
          <div className={grid}>
            {entry('Exporter (USPPI)', [draft.usppiName, ...draft.usppiAddressLines].join('\n'))}
            {entry('Ultimate consignee', [draft.ultimateConsignee.name, ...draft.ultimateConsignee.addressLines].join('\n'))}
          </div>
          <h3 className={step}>2. Routing</h3>
          <p>Confirm the origin and ports in your booking. Compare the destination country below.</p>
          {entry('Destination country', draft.destinationCountry)}
          <h3 className={step}>3. Container and cargo</h3>
          <p>Verify marks, package count, gross weight and goods description. For a full container,
            check the container details and any loading instructions from Yusen.</p>
          <div className={grid}>
            {entry('Packages and dimensions', draft.piecesAndDimensions)}
            {entry('Commodity descriptions', descriptions.every(Boolean) ? descriptions.join('\n') : '')}
          </div>
          <h3 className={step}>4. Bill of lading type</h3>
          <p>Confirm the type and the number of originals and copies with the shipper. Enter them in Vantage.</p>
          <h3 className={step}>5. References</h3>
          <div className={grid}>
            {entry('Transportation reference', draft.transportationReference)}
            {entry('Shipment reference', draft.shipmentReference)}
            {entry('Consignee PO', draft.consigneePo)}
            {entry('SI remarks', draft.specialInstructions)}
          </div>
          <h3 className={step}>Documents and review</h3>
          <p>Attach any required documents in Vantage. Use Final Review there to resolve validation messages,
            then verify the full instructions before submitting them yourself.</p>
        </div>
      )}
    </details>
  )
}
