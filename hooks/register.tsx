import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type {} from '../types'
import { buildContext, holdsLines, matchNames, readNamesLine, writeNamesLine } from './lib'
import { doctor, readSnippets, why } from './load'
import type { Loaded } from './load'
import { drawRow } from './row'

const isOpen = atom({ plugin: 'garnish', key: 'isOpen' } as const, true)
const isExpanded = atom({ plugin: 'garnish', key: 'isExpanded' } as const, false)
const ticked = atom({ plugin: 'garnish', key: 'ticked' } as const, [])
const used = atom({ plugin: 'garnish', key: 'used' } as const, [])
const isWorking = atom({ plugin: 'garnish', key: 'isWorking' } as const, false)

// `added` are the names a queued prompt put on the label line.
type Queued = { body: string; names: string[]; added: string[] }

// Not in $.state: /clear empties that and raises no session.start.
let loaded: Loaded = { entries: [], folders: [], skipped: [] }
// Prompts sent during a turn, which the person can still pull back.
let queued: Queued[] = []

const snippets = () => loaded.entries.filter(e => e.from !== 'hidden')
const names = () => snippets().map(s => s.name)
const unique = (list: readonly string[]) => [...new Set(list)]

// The bar draws no plugin name, so ours is said once everywhere.
function toast($: EngineInterface, text: string) {
  $.ui.toast(`garnish: ${text}`, { place: 'bar' })
}

async function load($: EngineInterface) {
  loaded = await readSnippets($)

  try {
    const known = names()
    await update($, ticked, now => now.filter(n => known.includes(n)))
  } catch (error) {
    toast($, `could not drop old ticks (${why(error)})`)
  }

  $.ui.invalidate('ui.render')
}

// Text comes back for the doctor alone: what a command returns during a turn reaches the model.
async function runCommand($: EngineInterface, args: string): Promise<string | undefined> {
  const words = args.split(/[\s,]+/).filter(Boolean)
  await load($)

  if (words.length === 1 && words[0] === 'doctor') {
    if (await read($, isWorking)) {
      toast($, 'a turn is running, try /garnish doctor again when the turn is done')

      return undefined
    }

    return doctor($, loaded)
  }

  const wasOpen = await read($, isOpen)
  const opens = words.length > 0 || !wasOpen
  await update($, isOpen, () => opens, { lasts: 'transcript' })
  await update($, isExpanded, () => false)

  // a closed row holds no ticks, and /rewind can leave one with some
  if (!opens || !wasOpen) {
    await update($, ticked, () => [])
  }

  if (!opens) {
    return undefined
  }

  if (snippets().length === 0) {
    toast($, 'no snippets to show, see /garnish doctor')

    return undefined
  }

  const { found, problems } = matchNames(words, names())

  if (problems.length > 0) {
    toast($, `nothing ticked. ${problems.join('; ')}`)
  } else {
    await update($, ticked, now => unique([...now, ...found]))
  }

  return undefined
}

// The ticks of a prompt that did not go out, unless the row has closed since.
async function giveBack($: EngineInterface, claimed: readonly string[]) {
  try {
    if (claimed.length === 0) {
      return
    }

    // a read would answer as of before next(e), an update sees what stands now
    let isStillOpen = false
    await update(
      $,
      isOpen,
      now => {
        isStillOpen = now

        return now
      },
      { lasts: 'transcript' },
    )

    if (isStillOpen) {
      await update($, ticked, now => unique([...claimed, ...now]))
    }
  } catch (error) {
    toast($, `could not tick ${claimed.join(', ')} again (${why(error)})`)
  }
}

// A queued prompt pulled back into the box lost its snippets on the way: tick them again.
async function pullBack($: EngineInterface, draft: string) {
  // a draft with its names line needs no help, the line is read at submit
  if (readNamesLine(draft, names())) {
    return
  }

  const back = queued.filter(q => holdsLines(draft, q.body))

  if (back.length === 0) {
    return
  }

  queued = queued.filter(q => !back.includes(q))
  const added = back.flatMap(q => q.added)
  const wasOpen = await read($, isOpen)
  await update($, ticked, now => unique([...(wasOpen ? now : []), ...back.flatMap(q => q.names)]))
  await update($, isOpen, () => true, { lasts: 'transcript' })
  await update($, used, before => before.filter(n => !added.includes(n)), { lasts: 'transcript' })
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
      toast($, `/garnish is not available (${why(error)})`)
    }

    return next(e)
  })

  // /clear resets $.state, and this is what follows it.
  on('classic.SessionStart', async ($, e, next) => {
    if (e.source === 'clear') {
      queued = []
      await load($)
    }

    return next(e)
  })

  on('command.run', { command: 'garnish' }, async ($, e) => {
    try {
      const text = await runCommand($, e.args)

      return text === undefined ? {} : { text, isTextDisplayOnly: true }
    } catch (error) {
      toast($, `/garnish failed (${why(error)})`)

      return {}
    }
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      // queued prompts go in together, so none is left to pull back
      queued = []
      await update($, isWorking, () => true)
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      // one delivered into this turn raises no turn.start of its own
      if (e.reason === 'answer') {
        queued = []
      }

      await update($, isWorking, () => false)
    }

    return next(e)
  })

  on('prompt.change', async ($, e, next) => {
    if (queued.length > 0 && (e.origin.kind === 'history' || e.origin.kind === 'engine')) {
      try {
        await pullBack($, e.text)
      } catch (error) {
        toast($, `could not tick the snippets again (${why(error)})`)
      }
    }

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const kind = e.origin?.kind

    if ((kind !== 'composer' && kind !== 'bridge') || e.command?.name === 'garnish') {
      return next(e)
    }

    let input = e
    let claimed: string[] = []
    let sent: string[] = []
    let mine: Queued | undefined

    try {
      const wasOpen = await read($, isOpen)
      // claimed before next(e), so two prompts cannot both take a tick
      let held: string[] = []
      await update($, ticked, now => {
        held = now

        return []
      })
      claimed = wasOpen ? held : []

      // a command's text is neither read for a names line nor rewritten
      const line = e.command ? undefined : readNamesLine(e.text, names())
      const wanted = [...claimed, ...(line?.names ?? [])]
      const going = snippets().filter(s => wanted.includes(s.name))

      if (going.length > 0) {
        sent = going.map(s => s.name)
        const body = line?.body ?? e.text
        const text = e.command ? e.text : writeNamesLine(body, sent)
        input = { ...e, text, context: [...(e.context ?? []), buildContext(going)] }

        if (e.turnId !== undefined) {
          mine = { body, names: sent, added: [] }
          queued.push(mine)
        }
      }
    } catch (error) {
      sent = []
      await giveBack($, claimed)
      toast($, `the snippets did not go along (${why(error)})`)
    }

    let result: Awaited<ReturnType<typeof next>>

    try {
      result = await next(input)
    } catch (error) {
      queued = queued.filter(q => q !== mine)
      await giveBack($, claimed)
      throw error
    }

    if (result.drop !== undefined) {
      queued = queued.filter(q => q !== mine)
      await giveBack($, claimed)

      return result
    }

    try {
      if (sent.length > 0) {
        let added: string[] = []
        await update(
          $,
          used,
          before => {
            added = sent.filter(n => !before.includes(n))

            return [...before, ...added]
          },
          { lasts: 'transcript' },
        )

        if (mine) {
          mine.added = added
        }

        if (e.command) {
          toast($, `sent with /${e.command.name}: ${sent.join(', ')}`)
        }
      }

      if (await read($, isOpen)) {
        await update($, isOpen, () => false, { lasts: 'transcript' })
        await update($, isExpanded, () => false)
        // ticked while the prompt was on its way
        await update($, ticked, () => [])
      }
    } catch (error) {
      toast($, `could not tidy up after the prompt (${why(error)})`)
    }

    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    return (await drawRow($, e, snippets().map(s => s.name))) ?? next(e)
  })
}
