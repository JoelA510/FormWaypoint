// Run after Vite, before Tauri embeds and compresses the web assets. The marker filename
// survives in the executable's asset index, so packaging can check the same inventory.
import { createHash } from 'node:crypto'
import { brotliDecompressSync } from 'node:zlib'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const banned = /nippon|\bceva\b|ceva[-_ ]sli|\bneu\b|\bneu[\s_\u2010-\u2015-]*\d/i
const namedIdentifier = /Ceva\b|CEVA[_A-Z]|\bceva[A-Z_]/
const allowed = /^(?:index\.html|data\/schedule-b\.json|assets\/[\w.-]+\.(?:m?js|css))$/

// A compressed byte sequence can spell an abbreviation by chance. Exclude it from the
// native string scan only when the complete blob is in the EXE and decompresses to an
// asset we already scanned. Missing compiler output leaves the stricter raw scan in place.
function scanExecutable(binary, dir, files) {
  const build = join(dir, '..', 'src-tauri', 'target', 'release', 'build')
  if (existsSync(build)) {
    const reviewed = new Set(files.map(([, hash]) => hash))
    for (const name of readdirSync(build).filter(n => /^formwaypoint-[a-f0-9]+$/.test(n))) {
      const assets = join(build, name, 'out', 'tauri-codegen-assets')
      if (!existsSync(assets)) continue
      for (const file of readdirSync(assets)) {
        if (!/^[a-f0-9]{64}\.(?:m?js|css|json)$/.test(file)) continue
        const blob = readFileSync(join(assets, file))
        if (!blob.length) throw Error('Empty compiler asset')
        const start = binary.indexOf(blob)
        if (start === -1) continue
        const plain = brotliDecompressSync(blob, { maxOutputLength: 16 * 1024 * 1024 })
        if (!reviewed.has(createHash('sha256').update(plain).digest('hex'))) {
          throw Error('Embedded asset differs from the reviewed frontend')
        }
        binary.fill(0, start, start + blob.length)
      }
    }
  }
  if (banned.test(binary.toString('latin1')) || banned.test(binary.toString('utf16le')) ||
      banned.test(binary.toString('utf16le', 1))) throw Error('Unexpected carrier reference in executable')
}

export function checkAssets(dir, executable) {
  const files = []
  const markers = []
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue
    const path = join(entry.parentPath, entry.name)
    const name = relative(dir, path).split(sep).join('/')
    if (!entry.isFile()) throw Error('Unexpected asset type')
    if (/^fw-assets-[a-f0-9]{64}\.txt$/.test(name)) {
      markers.push(name)
      continue
    }
    if (!allowed.test(name) || banned.test(name)) throw Error('Unapproved web asset: ' + name)
    const bytes = readFileSync(path)
    const source = bytes.toString('utf8')
    if (!bytes.length || /%PDF-\d/.test(source) || source.includes('JVBERi0') || banned.test(source) || namedIdentifier.test(source)) {
      throw Error('Check for a blank form or carrier reference in ' + name)
    }
    files.push([name, createHash('sha256').update(bytes).digest('hex')])
  }
  for (const pattern of [/^index\.html$/, /^data\/schedule-b\.json$/, /^assets\/index-.*\.js$/, /\.css$/, /pdf\.worker-.*\.mjs$/]) {
    if (!files.some(([name]) => pattern.test(name))) throw Error('Incomplete frontend inventory')
  }
  const digest = createHash('sha256').update(JSON.stringify(files.sort())).digest('hex')
  const marker = 'fw-assets-' + digest + '.txt'
  if (executable) {
    if (markers.length !== 1 || markers[0] !== marker || readFileSync(join(dir, marker), 'utf8') !== digest) {
      throw Error('Missing or stale frontend inventory')
    }
    const binary = readFileSync(executable)
    if (!binary.includes(marker)) throw Error('Executable does not match frontend inventory')
    scanExecutable(binary, dir, files)
  } else {
    if (markers.length) throw Error('Rebuild from a clean directory')
    writeFileSync(join(dir, marker), digest, { flag: 'wx' })
  }
  return digest
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(checkAssets(process.argv[2] ?? 'dist', process.argv[3]))
}
