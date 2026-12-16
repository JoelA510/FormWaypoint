import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { brotliCompressSync } from 'node:zlib'
import { resolve, join } from 'node:path'
import { checkAssets } from './check-web-assets.mjs'

const root = mkdtempSync(resolve('.asset-check-'))
const dir = join(root, 'dist')
const exe = join(root, 'test.exe')
const write = (name, text) => writeFileSync(join(dir, name), text)
try {
  mkdirSync(join(dir, 'data'), { recursive: true })
  mkdirSync(join(dir, 'assets'))
  assert.throws(() => checkAssets(dir), /Incomplete/)
  for (const file of ['index.html', 'assets/index-test.js', 'assets/pdf.worker-test.mjs', 'assets/test.css', 'data/schedule-b.json']) {
    write(file, 'example')
  }
  assert.throws(() => checkAssets(dir, exe), /Missing/)
  for (const defect of ['%PDF-1', 'JVBERi0', 'CEVA', 'previewCeva', 'Nippon Express', 'NEU-123 456', 'neu – 1234', 'templates/ceva-sli.pdf']) {
    write('assets/lazy.js', defect)
    assert.throws(() => checkAssets(dir), /carrier reference/)
  }
  write('assets/lazy.js', 'sourceValue')
  const digest = checkAssets(dir)
  writeFileSync(exe, 'different executable')
  assert.throws(() => checkAssets(dir, exe), /Executable does not match/)
  writeFileSync(exe, 'fw-assets-' + digest + '.txt')
  assert.equal(checkAssets(dir, exe), digest)
  const assets = join(root, 'src-tauri', 'target', 'release', 'build', 'formwaypoint-123', 'out', 'tauri-codegen-assets')
  mkdirSync(assets, { recursive: true })
  const appendBlob = value => {
    const blob = brotliCompressSync(Buffer.from(value))
    writeFileSync(join(assets, '1'.repeat(64) + '.js'), blob)
    writeFileSync(exe, Buffer.concat([Buffer.from('fw-assets-' + digest + '.txt'), blob]))
  }
  appendBlob('different content')
  assert.throws(() => checkAssets(dir, exe), /Embedded asset differs/)
  appendBlob('sourceValue')
  assert.equal(checkAssets(dir, exe), digest)
  for (const encoding of ['latin1', 'utf16le']) {
    const reference = Buffer.from(' NEU-1234 ', encoding)
    writeFileSync(exe, Buffer.concat([Buffer.from('fw-assets-' + digest + '.txt!'), reference]))
    assert.throws(() => checkAssets(dir, exe), /carrier reference/)
  }
  write('assets/index-test.js', 'modified')
  assert.throws(() => checkAssets(dir, exe), /stale/)
  write('assets/renamed.pdf', 'example')
  assert.throws(() => checkAssets(dir), /Unapproved/)
  console.log('Web inventory checks passed, including missing, changed and mismatched assets.')
} finally {
  rmSync(root, { recursive: true })
}
