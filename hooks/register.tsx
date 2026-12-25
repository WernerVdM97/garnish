import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type {} from '../types'
import { buildContext, buttonLabel, buttonWidth, doctorReport, lineCount, matchNames, merge } from './lib'
import type { Entry, Folder, Found, Skipped } from './lib'

const isOpen = atom({ plugin: 'garnish', key: 'isOpen' } as const, true)
const isExpanded = atom({ plugin: 'garnish', key: 'isExpanded' } as const, false)
const ticked = atom({ plugin: 'garnish', key: 'ticked' } as const, [])
const used = atom({ plugin: 'garnish', key: 'used' } as const, [])

const MAX_LINES = 3
const GAP = 2

type Loaded = { entries: Entry[]; folders: Folder[]; skipped: Skipped[] }

// Not in $.state: /clear empties that and raises no session.start.
let loaded: Loaded = { entries: [], folders: [], skipped: [] }

const snippets = () => loaded.entries.filter(e => e.from !== 'hidden')

const why = (error: unknown) => (error instanceof Error ? error.message : String(error))

async function readFolder($: EngineInterface, folder: Folder, skipped: Skipped[]): Promise<Found[]> {
  const found: Found[] = []

  try {
    folder.isThere = await $.fs.exists(folder.path)

    if (!folder.isThere) {
      return found
    }

    for (const file of await $.fs.list(folder.path)) {
      const isFile = file.kind === 'file' || (file.kind === 'other' && file.isLink)

      if (!isFile || file.name.startsWith('.') || !file.name.endsWith('.md')) {
        continue
      }

      const path = `${folder.path}/${file.name}`

      try {
        const text = (await $.fs.read(path)).trim()
        found.push({ name: file.name.slice(0, -3), text, path })
      } catch (error) {
        skipped.push({ path, why: why(error) })
      }
    }
  } catch (error) {
    skipped.push({ path: folder.path, why: why(error) })
  }

  return found
}

async function userFolder($: EngineInterface): Promise<string | undefined> {
  const xdg = await $.env.get('XDG_CONFIG_HOME')

  if (xdg?.startsWith('/')) {
    return `${xdg}/garnish/snippets`
  }

  const home = await $.env.get('HOME')

  return home ? `${home}/.config/garnish/snippets` : undefined
}

async function load($: EngineInterface) {
  const skipped: Skipped[] = []
  const shipped: Folder = { label: 'defaults', path: `${$.plugin.root}/snippets`, isThere: false }
  const defaults = await readFolder($, shipped, skipped)

  let yours: Found[] = []
  const own: Folder = { label: 'yours', path: 'HOME is not set', isThere: false }

  try {
    const path = await userFolder($)

    if (path !== undefined) {
      own.path = path
      yours = await readFolder($, own, skipped)
    }
  } catch (error) {
    skipped.push({ path: 'your folder', why: why(error) })
  }

  loaded = { entries: merge(defaults, yours), folders: [shipped, own], skipped }
  $.ui.invalidate('ui.render')
}

async function doctor($: EngineInterface): Promise<string> {
  let version = 'unknown'

  try {
    const manifest = await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)
    version = String(JSON.parse(manifest).version)
  } catch {
    // the report still stands without it
  }

  return doctorReport(version, loaded.folders, loaded.entries, loaded.skipped)
}

// The engine puts `garnish: ` before what this returns.
async function runCommand($: EngineInterface, args: string): Promise<string> {
  const words = args.split(/[\s,]+/).filter(Boolean)
  await load($)

  if (words.length === 1 && words[0] === 'doctor') {
    return doctor($)
  }

  const wasOpen = await read($, isOpen)
  const opens = words.length > 0 || !wasOpen
  await update($, isOpen, () => opens, { lasts: 'transcript' })
  await update($, isExpanded, () => false)

  if (!opens) {
    // a tick nobody can see must not go along
    await update($, ticked, () => [])

    return 'closed'
  }

  const { found, problems } = matchNames(words, snippets().map(s => s.name))

  if (problems.length > 0) {
    return `nothing ticked. ${problems.join('; ')}`
  }

  await update($, ticked, names => [...new Set([...names, ...found])])

  return found.length > 0 ? `ticked ${found.join(', ')}` : 'open'
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await load($)

    try {
      await $.command.register({
        name: 'garnish',
        description: 'Tick prompt snippets to send with your next prompt',
        argumentHint: '[name... | doctor]',
        immediate: true,
      })
    } catch (error) {
      $.ui.toast(`garnish: /garnish is not available (${why(error)})`)
    }

    return next(e)
  })

  // /clear resets $.state, and this is what follows it.
  on('classic.SessionStart', async ($, e, next) => {
    if (e.source === 'clear') {
      await load($)
    }

    return next(e)
  })

  on('command.run', { command: 'garnish' }, async ($, e) => {
    let text: string

    try {
      text = await runCommand($, e.args)
    } catch (error) {
      text = `failed: ${why(error)}`
    }

    return { text, isTextDisplayOnly: true }
  })

  on('prompt.submit', async ($, e, next) => {
    const kind = e.origin?.kind

    if ((kind !== 'composer' && kind !== 'bridge') || e.command?.name === 'garnish') {
      return next(e)
    }

    let input = e
    let names: string[] = []

    try {
      const wanted = await read($, ticked)
      const sent = snippets().filter(s => wanted.includes(s.name))

      if (sent.length > 0) {
        const added = sent.map(s => s.name)
        // a command's text takes no rewrite
        const text = e.command ? e.text : `${e.text}\n\n+ ${added.join(', ')}`
        input = { ...e, text, context: [...(e.context ?? []), buildContext(sent)] }
        names = added
      }
    } catch (error) {
      $.ui.toast(`garnish: the snippets did not go along (${why(error)})`)
    }

    const result = await next(input)

    if (result.drop !== undefined) {
      return result
    }

    try {
      if (names.length > 0) {
        await update($, used, before => [...new Set([...before, ...names])], { lasts: 'transcript' })
        await update($, ticked, now => now.filter(n => !names.includes(n)))

        if (e.command) {
          $.ui.toast(`garnish: sent with /${e.command.name}: ${names.join(', ')}`)
        }
      }

      if (await read($, isOpen)) {
        await update($, isOpen, () => false, { lasts: 'transcript' })
        await update($, isExpanded, () => false)
      }
    } catch (error) {
      $.ui.toast(`garnish: could not tidy up after the prompt (${why(error)})`)
    }

    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)

    if (!(await read($, isOpen))) {
      const labels = await read($, used)

      return labels.length > 0 ? <Text dimColor>garnish: {labels.join(' · ')}</Text> : next(e)
    }

    const names = await read($, ticked)
    const expanded = await read($, isExpanded)
    const all = snippets().map((s, i) => ({ name: s.name, hotkey: i < 9 ? String(i + 1) : undefined }))

    if (all.length === 0) {
      return next(e)
    }

    const widths = all.map(s => buttonWidth(s.name, s.hotkey))
    const isShort = !expanded && lineCount(widths, e.props.bodyColumns, GAP) > MAX_LINES
    const shown = isShort ? all.filter(s => names.includes(s.name)) : all

    return (
      <Box flexDirection="row" flexWrap="wrap" columnGap={GAP}>
        {shown.map(s => (
          <Button
            key={s.name}
            plain
            hotkey={s.hotkey}
            label={buttonLabel(s.name, names.includes(s.name))}
            onPress={async () => {
              await update($, ticked, now =>
                now.includes(s.name) ? now.filter(n => n !== s.name) : [...now, s.name],
              )
            }}
          />
        ))}
        {shown.length < all.length && (
          <Button
            key="+more"
            plain
            label={`+${all.length - shown.length} more`}
            onPress={async () => {
              await update($, isExpanded, () => true)
            }}
          />
        )}
      </Box>
    )
  })
}
