import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type {} from '../types'
import { buildContext, endsWithLines, holdsLines, matchNames, readNamesLine, typedText, writeNamesLine } from './lib'
import { doctor, readSnippets, why } from './load'
import type { Loaded } from './load'
import { drawRow } from './row'

const isOpen = atom({ plugin: 'garnish', key: 'isOpen' } as const, true)
const isExpanded = atom({ plugin: 'garnish', key: 'isExpanded' } as const, false)
const ticked = atom({ plugin: 'garnish', key: 'ticked' } as const, [])
const used = atom({ plugin: 'garnish', key: 'used' } as const, [])

// `added` are the names a queued prompt put on the label line.
type Queued = { body: string; text: string; names: string[]; added: string[] }

// Not in $.state: /clear empties that and raises no session.start.
let loaded: Loaded = { entries: [], folders: [], skipped: [] }
// Prompts with snippets that no turn has carried yet: the person may still pull them back.
let queued: Queued[] = []
const MAX_QUEUED = 20
// their text takes no snippets
const COMMANDS = ['garnish', 'garnish-doctor']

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

// Returns no text: what a command returns during a turn reaches the model.
async function runCommand($: EngineInterface, args: string) {
  const words = args.split(/[\s,]+/).filter(Boolean)
  await load($)

  const wasOpen = await read($, isOpen)
  const opens = words.length > 0 || !wasOpen
  await update($, isOpen, () => opens, { lasts: 'transcript' })
  await update($, isExpanded, () => false)

  // a closed row holds no ticks, and /rewind can leave one with some
  if (!opens || !wasOpen) {
    await update($, ticked, () => [])
  }

  if (!opens) {
    return
  }

  if (snippets().length === 0) {
    toast($, 'no snippets to show, see /garnish-doctor')

    return
  }

  const { found, problems } = matchNames(words, names())

  if (problems.length > 0) {
    toast($, `nothing ticked. ${problems.join('; ')}`)
  } else {
    await update($, ticked, now => unique([...now, ...found]))
  }
}

// A press on the label line, which stands there only while the row is closed.
async function reopen($: EngineInterface) {
  try {
    await runCommand($, '')
  } catch (error) {
    toast($, `the row did not open (${why(error)})`)
  }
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
  // a names line in the draft is read at submit, so only what it leaves out needs a tick
  const line = readNamesLine(draft, names())
  const listed = line?.problems.length === 0 ? line.found : []
  const back = queued.filter(q => holdsLines(draft, q.body))
  const missing = back.flatMap(q => q.names).filter(n => !listed.includes(n))

  if (missing.length === 0) {
    return
  }

  queued = queued.filter(q => !back.includes(q))
  const added = back.flatMap(q => q.added)
  const wasOpen = await read($, isOpen)
  await update($, ticked, now => unique([...(wasOpen ? now : []), ...missing]))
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
        argumentHint: '[name...]',
        immediate: true,
      })
      // not immediate: it waits for the session to be idle, so its report stays out of the request
      await $.command.register({
        name: 'garnish-doctor',
        description: 'Show which prompt snippets were loaded, and from where',
      })
    } catch (error) {
      toast($, `/garnish is not available (${why(error)})`)
    }

    return next(e)
  })

  // The one sign of a /clear: Claude Code keeps classic.SessionStart from a person's own plugins.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') {
      queued = []
      await load($)
    }

    return next(e)
  })

  on('command.run', { command: 'garnish' }, async ($, e) => {
    try {
      await runCommand($, e.args)
    } catch (error) {
      toast($, `/garnish failed (${why(error)})`)
    }

    return {}
  })

  on('command.run', { command: 'garnish-doctor' }, async $ => {
    try {
      await load($)

      return { text: await doctor($, loaded), isTextDisplayOnly: true }
    } catch (error) {
      toast($, `/garnish-doctor failed (${why(error)})`)

      return {}
    }
  })

  on('turn.start', async ($, e, next) => {
    // the turn carries what went in: forget the last prompt it ends in, and all before that one
    if (e.agentId === undefined) {
      const turn = typedText(e.text)
      queued = queued.slice(queued.findLastIndex(q => endsWithLines(turn, q.text)) + 1)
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

    if ((kind !== 'composer' && kind !== 'bridge') || COMMANDS.includes(e.command?.name ?? '')) {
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
      const typed = e.command ? undefined : readNamesLine(e.text, names())
      const line = typed?.problems.length === 0 ? typed : undefined
      const wanted = [...claimed, ...(line?.found ?? [])]

      if (typed && !line) {
        toast($, `the +garnish line was not used. ${typed.problems.join('; ')}`)
      }

      const going = snippets().filter(s => wanted.includes(s.name))

      if (going.length > 0) {
        sent = going.map(s => s.name)
        const body = line?.body ?? e.text
        const text = e.command ? e.text : writeNamesLine(body, sent)
        input = { ...e, text, context: [...(e.context ?? []), buildContext(going)] }

        // an idle command cannot be pulled back, and history recalls it with no +garnish line
        if (!e.command || e.turnId !== undefined) {
          mine = { body, text, names: sent, added: [] }
          queued = [...queued, mine].slice(-MAX_QUEUED)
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

      // ticks made while the prompt was on its way, or given back, keep the row open
      let standing: string[] = []
      await update($, ticked, now => {
        standing = now

        return now
      })

      if (standing.length === 0 && (await read($, isOpen))) {
        await update($, isOpen, () => false, { lasts: 'transcript' })
        await update($, isExpanded, () => false)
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

    return (await drawRow($, e, names(), () => reopen($))) ?? next(e)
  })
}
