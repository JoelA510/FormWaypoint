export interface FormLink {
  label: string
  url: string
}

export function formLink(label: string, input: string): FormLink {
  const name = label.trim()
  const value = input.trim()
  if (!name || name.length > 80 || /\p{Cc}/u.test(name)) throw new Error('Enter a carrier label of up to 80 characters.')
  const message = 'Use a public HTTPS link without credentials, port, query or fragment.'
  if (!/^https:\/\//i.test(value) || value.length > 2048 || /[\s\\@?#]|\p{Cc}/u.test(value) || !URL.canParse(value)) {
    throw new Error(message)
  }
  const url = new URL(value)
  const host = url.hostname
  if (url.href.length > 2048 || url.port || !host.includes('.') || /(?:\.local(?:host)?|\.\d+)$/.test(host) ||
    !host.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))) {
    throw new Error(message)
  }
  return { label: name, url: url.href }
}

export function decodeFormLinks(value: unknown): FormLink[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 50) throw new Error('Invalid saved form link list.')
  return value.map((entry: unknown) => {
    if (!entry || typeof entry !== 'object' || !('label' in entry) || typeof entry.label !== 'string' ||
      !('url' in entry) || typeof entry.url !== 'string') throw new Error('Invalid saved form link.')
    return formLink(entry.label, entry.url)
  })
}
