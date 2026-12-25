import type { GarnishSnippet } from '../types'

export type Found = GarnishSnippet & { path: string }
export type Origin = 'default' | 'yours' | 'overrides default' | 'hidden'
export type Entry = Found & { from: Origin }
export type Skipped = { path: string; why: string }
export type Folder = { label: string; path: string; isThere: boolean }

// Yours win by name; an empty file of yours hides the default.
export function merge(defaults: readonly Found[], yours: readonly Found[]): Entry[] {
  const all = new Map<string, Entry>()

  for (const s of defaults) {
    if (s.text !== '') {
      all.set(s.name, { ...s, from: 'default' })
    }
  }

  for (const s of yours) {
    const from = s.text === '' ? 'hidden' : all.has(s.name) ? 'overrides default' : 'yours'
    all.set(s.name, { ...s, from })
  }

  return [...all.values()].sort((a, b) => (a.name < b.name ? -1 : 1))
}

export function matchNames(wanted: readonly string[], names: readonly string[]) {
  const found: string[] = []
  const problems: string[] = []

  for (const word of wanted) {
    const starting = names.includes(word) ? [word] : names.filter(n => n.startsWith(word))
    const [first] = starting

    if (first === undefined) {
      problems.push(`unknown: ${word}`)
    } else if (starting.length > 1) {
      problems.push(`ambiguous: ${word} (${starting.join(', ')})`)
    } else {
      found.push(first)
    }
  }

  return { found, problems }
}

// Why a file name cannot be a snippet: /garnish and the names line must be able to say it.
export function badName(name: string): string | undefined {
  if (/\p{Cc}/u.test(name)) {
    return 'control character in the name'
  }

  if (/\s/.test(name)) {
    return 'space in the name'
  }

  return name.includes(',') ? 'comma in the name' : undefined
}

// A last line `+ a, b` of known names only, and the text above it.
export function readNamesLine(text: string, known: readonly string[]) {
  const trimmed = text.trimEnd()
  const cut = trimmed.lastIndexOf('\n')
  const line = trimmed.slice(cut + 1)

  if (!line.startsWith('+ ')) {
    return undefined
  }

  const names = line.slice(2).split(',').map(n => n.trim())

  if (!names.every(n => known.includes(n))) {
    return undefined
  }

  return { names, body: trimmed.slice(0, Math.max(cut, 0)).trimEnd() }
}

export function writeNamesLine(body: string, names: readonly string[]): string {
  const line = `+ ${names.join(', ')}`

  return body === '' ? line : `${body}\n\n${line}`
}

// A slash command's turn carries markup: what was typed, or the text as it is.
export function typedText(turn: string): string {
  const name = turn.startsWith('<command-') ? /<command-name>([^<]*)<\/command-name>/.exec(turn)?.[1] : undefined

  if (name === undefined) {
    return turn
  }

  const args = /<command-args>([\s\S]*)<\/command-args>/.exec(turn)?.[1]

  return args ? `${name} ${args}` : name
}

// Whether `text` ends in `tail` as whole lines.
export function endsWithLines(text: string, tail: string): boolean {
  return `\n${text.trimEnd()}`.endsWith(`\n${tail.trimEnd()}`)
}

// Whether `body` stands in `draft` as whole lines.
export function holdsLines(draft: string, body: string): boolean {
  return body !== '' && `\n${draft}\n`.includes(`\n${body}\n`)
}

export function buildContext(snippets: readonly GarnishSnippet[]): string {
  const blocks = snippets.map(
    s => `<snippet name="${s.name.replaceAll('"', '&quot;')}">\n${s.text}\n</snippet>`,
  )

  return [
    'The user ticked the instructions below to go with this message. They apply to it as if typed there.',
    ...blocks,
  ].join('\n')
}

export function buttonLabel(name: string, isTicked: boolean): string {
  return `[${isTicked ? 'x' : ' '}] ${name}`
}

// A plain Button with a hotkey draws as `1: label`.
export function buttonWidth(name: string, hotkey: string | undefined): number {
  return [...buttonLabel(name, false)].length + (hotkey === undefined ? 0 : 3)
}

// Lines a wrapping row takes, as flexWrap lays it out.
export function lineCount(widths: readonly number[], columns: number, gap: number): number {
  let lines = 0
  let used = 0

  for (const width of widths) {
    if (lines > 0 && used + gap + width <= columns) {
      used += gap + width
    } else {
      lines += 1
      used = width
    }
  }

  return lines
}

export function doctorReport(
  version: string,
  folders: readonly Folder[],
  entries: readonly Entry[],
  skipped: readonly Skipped[],
): string {
  const shown = (text: string) =>
    text.replace(/\p{Cc}/gu, c => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
  const rows: [string, string, string][] = [
    ['version', 'ok', version],
    ...folders.map((f): [string, string, string] => [f.label, f.isThere ? 'ok' : 'missing', f.path]),
    ...entries.map((s): [string, string, string] => [s.name, s.from, s.path]),
    ...skipped.map((s): [string, string, string] => ['skipped', 'unread', `${s.path}: ${s.why}`]),
  ]
  const first = Math.max(11, ...rows.map(r => r[0].length + 1))
  const second = Math.max(8, ...rows.map(r => r[1].length + 1))

  return ['doctor', ...rows.map(([a, b, c]) => `${a.padEnd(first)}${b.padEnd(second)} ${shown(c)}`)].join('\n')
}
