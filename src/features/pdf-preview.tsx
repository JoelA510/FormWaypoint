import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/ui'
import { loadPdfjs } from '../domain/cipl/extract-text'

/** Render pixels only. No embedded scripts, interactive links or external PDF viewer. */
export function PdfPreview({ bytes, onPlace, marker, onReady }: {
  bytes: Uint8Array
  onReady?: (shown: Uint8Array | undefined) => void
  onPlace?: (page: number, x: number, y: number) => void
  marker?: { page: number; x: number; y: number; width: number }
}) {
  const target = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(marker?.page ?? 1)
  const [size, setSize] = useState<{ width: number; height: number; count: number }>()
  const [error, setError] = useState(false)
  const seen = useRef<{ source: Uint8Array; pages: Set<number> }>({ source: bytes, pages: new Set() })
  useEffect(() => {
    let cancelled = false
    let dispose: (() => Promise<void>) | undefined
    async function draw() {
      const pdf = await loadPdfjs()
      if (cancelled) return
      // pdf.js transfers the buffer to its worker. Preserve the bytes used for output.
      const task = pdf.getDocument({ data: bytes.slice(), isEvalSupported: false, useSystemFonts: true })
      dispose = () => task.destroy()
      const doc = await task.promise
      if (cancelled) return
      const source = await doc.getPage(page)
      if (cancelled) return
      const natural = source.getViewport({ scale: 1 })
      const viewport = source.getViewport({ scale: Math.min(2, 1800 / Math.max(natural.width, natural.height)) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      canvas.className = 'block w-full'
      const context = canvas.getContext('2d')
      if (!context) throw new Error('No canvas')
      await source.render({ canvasContext: context, viewport }).promise
      if (cancelled || !target.current) return
      target.current.replaceChildren(canvas)
      setSize({ width: natural.width, height: natural.height, count: doc.numPages })
      if (seen.current.source !== bytes) seen.current = { source: bytes, pages: new Set() }
      seen.current.pages.add(page)
      if (seen.current.pages.size === doc.numPages) onReady?.(bytes)
    }
    void draw().catch(() => {
      if (!cancelled) {
        setError(true)
        onReady?.(undefined)
      }
    })
    const host = target.current
    return () => {
      cancelled = true
      host?.replaceChildren()
      // Best-effort cleanup when a page changes or an in-flight preview is dismissed.
      void dispose?.().catch(() => {})
    }
  }, [bytes, page, onReady])

  function show(index: number) {
    onReady?.(undefined)
    if (marker && onPlace) onPlace(index, marker.x, marker.y)
    setSize(undefined)
    setError(false)
    setPage(index)
  }

  return (
    <div className="min-w-0 space-y-2">
      {error ? <p role="alert">Unable to display this page. Close the preview and check the original PDF.</p> :
        !size ? <p role="status">Drawing PDF preview…</p> : null}
      <div className="max-h-[65vh] overflow-auto rounded-md border bg-[var(--color-sunken)]">
        <div className="relative mx-auto max-w-3xl">
          <div ref={target} role="img" aria-label={'PDF preview, page ' + page} />
          {onPlace && size && <button type="button" tabIndex={-1} aria-label="Set text position on this page or enter coordinates below"
            className="absolute inset-0 cursor-crosshair"
            onClick={event => {
              if (!event.detail) return
              const box = event.currentTarget.getBoundingClientRect()
              onPlace(page, Math.round((event.clientX - box.left) / box.width * size.width),
                Math.round((box.bottom - event.clientY) / box.height * size.height))
            }} />}
          {size && marker?.page === page && <span aria-hidden="true" className="pointer-events-none absolute border-b-2 border-[var(--color-accent)] bg-[var(--color-accent)]/20"
            style={{ left: marker.x / size.width * 100 + '%', bottom: marker.y / size.height * 100 + '%',
              width: marker.width / size.width * 100 + '%', height: 8 / size.height * 100 + '%' }} />}
        </div>
      </div>
      {size && size.count > 1 && <div className="flex items-center gap-3">
        <Button type="button" size="sm" disabled={page <= 1} onClick={() => show(page - 1)}>Previous page</Button>
        <span>Page {page} of {size.count}</span>
        <Button type="button" size="sm" disabled={page >= size.count} onClick={() => show(page + 1)}>Next page</Button>
      </div>}
    </div>
  )
}
