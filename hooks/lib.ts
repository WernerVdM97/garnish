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

// Cells for the digit in front of a label, one space on each side; blank without a digit.
export const SLOT = 3

export function buttonLabel(name: string, isTicked: boolean): string {
  return `${isTicked ? '\u25A0' : '\u25A1'} ${name}`
}

export function buttonWidth(name: string): number {
  return SLOT + [...buttonLabel(name, false)].length
}

// The columns of the grid with the fewest lines that fits, filled evenly so no line ends up with a lone item.
export function gridWidths(widths: readonly number[], columns: number, gap: number): number[] {
  for (let lines = 1; lines < widths.length; lines += 1) {
    const count = Math.ceil(widths.length / lines)
    const grid = Array.from({ length: count }, (_, i) => Math.max(...widths.filter((_w, j) => j % count === i)))

    if (grid.reduce((sum, w) => sum + w, gap * (count - 1)) <= columns) {
      return grid
    }
  }

  return [Math.max(0, ...widths)]
}

export type Colours = { ticked: string; name: string; digit: string; garnish: string }

// Claude Code's own theme keys, for when there is no huemax palette.
export const PLAIN: Colours = { ticked: 'success', name: 'inactive', digit: 'inactive', garnish: 'success' }

// Pickle: halfway between the theme's green and lime, 30% darker.
function pickle(green: string, lime: string): string {
  const channel = (hex: string, i: number) => Number.parseInt(hex.slice(i, i + 2), 16)
  const mixed = [1, 3, 5].map(i => Math.round(((channel(green, i) + channel(lime, i)) / 2) * 0.7))

  return `#${mixed.map(n => n.toString(16).padStart(2, '0')).join('')}`
}

// huemax's palette.env: `name=#rrggbb` lines.
export function paletteColours(palette: string): Colours {
  const hex = new Map<string, string>()

  for (const [, name, value] of palette.matchAll(/^(\w+)=(#[0-9a-f]{6})\s*$/gim)) {
    if (name && value) {
      hex.set(name, value)
    }
  }

  const green = hex.get('green')
  const lime = hex.get('lime')

  return {
    ticked: hex.get('ok') ?? PLAIN.ticked,
    name: hex.get('fg_dim') ?? PLAIN.name,
    digit: hex.get('muted') ?? PLAIN.digit,
    garnish: green && lime ? pickle(green, lime) : PLAIN.garnish,
  }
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
