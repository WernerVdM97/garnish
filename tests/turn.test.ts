import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { band, changed, end, garnish, labels, start, submit, turnEnd, turnStart, world } from './kit'

const MID = 't1'

for (const kind of ['engine', 'history']) {
  test(`a queued prompt pulled back (${kind}) has its ticks again`, async ($, on) => {
    const w = world(on)
    await start($)
    const ui = await band($)
    await turnStart($)
    await ui.press({ key: 'read-only' })
    await submit($, 'queued one', 'composer', undefined, MID)
    await changed($, 'queued one', kind)

    expect(await labels(ui)).toEqual(['□ clarify-intent', '■ read-only'])
    await submit($, 'queued one edited', 'composer', undefined, MID)
    expect(w.submitted[1]?.text).toBe('queued one edited\n\n+garnish read-only')
    expect(w.submitted[1]?.context).toHaveLength(1)
    await ui.unmount()
  })
}

test('pulled back, the names it added are no longer used', async ($, on) => {
  world(on)
  await start($)
  await garnish($, 'clarify')
  await submit($, 'first')
  await turnStart($)
  await garnish($, 'read clarify')
  await submit($, 'queued', 'composer', undefined, MID)
  await changed($, 'queued')
  await garnish($)
  const ui = await band($)

  expect((await ui.find({ type: 'Text' }))?.text).toBe('garnish 🥒 clarify-intent')
  await ui.unmount()
})

test('several pulled back at once have all their ticks', async ($, on) => {
  world(on)
  await start($)
  await turnStart($)
  await garnish($, 'read')
  await submit($, 'one', 'composer', undefined, MID)
  await garnish($, 'clarify')
  await submit($, 'two', 'composer', undefined, MID)
  await changed($, 'one\ntwo')
  const ui = await band($)

  expect(await labels(ui)).toEqual(['■ clarify-intent', '■ read-only'])
  await ui.unmount()
})

// the turn a queued prompt starts carries what was written for it
const forgotten: [string, ($: Engine) => Promise<unknown>][] = [
  ['its own turn starts', $ => turnStart($, 't2', 'queued\n\n+garnish read-only')],
  ['a turn starts with it last', $ => turnStart($, 't2', 'before\nqueued\n\n+garnish read-only')],
  ['/clear', $ => end($, 'clear')],
]

for (const [when, happen] of forgotten) {
  test(`a queued prompt is forgotten when ${when}`, async ($, on) => {
    world(on)
    await start($)
    await turnStart($)
    await garnish($, 'read')
    await submit($, 'queued', 'composer', undefined, MID)
    await happen($)
    await changed($, 'queued')
    const ui = await band($)

    expect(await labels(ui)).toEqual([])
    await ui.unmount()
  })
}

const kept: [string, ($: Engine) => Promise<unknown>][] = [
  ['the turn answers', $ => turnEnd($)],
  ['the turn is interrupted', $ => turnEnd($, MID, 'aborted')],
  ['a command queued ahead of it has its turn', $ => turnStart($, 't2', '/hi')],
  ['a subagent is given the same words', $ => turnStart($, 'sub', 'queued\n\n+garnish read-only', 'agent-1')],
]

for (const [when, happen] of kept) {
  test(`a queued prompt is remembered when ${when}`, async ($, on) => {
    world(on)
    await start($)
    await turnStart($)
    await garnish($, 'read')
    await submit($, 'queued', 'composer', undefined, MID)
    await happen($)
    await changed($, 'queued')
    const ui = await band($)

    expect(await labels(ui)).toContain('■ read-only')
    await ui.unmount()
  })
}

test('a turn forgets the prompts before its own, not those after', async ($, on) => {
  world(on)
  await start($)
  await turnStart($)

  for (const [name, text] of [['clarify', 'one'], ['read', 'two'], ['clarify', 'three']]) {
    await garnish($, name!)
    await submit($, text!, 'composer', undefined, MID)
  }

  await turnStart($, 't2', 'two\n\n+garnish read-only')
  await changed($, 'one\ntwo')
  const ui = await band($)
  expect(await labels(ui)).toEqual([])

  await changed($, 'three')
  expect(await labels(ui)).toEqual(['■ clarify-intent', '□ read-only'])
  await ui.unmount()
})

test('no more than 20 are remembered, the oldest going first', async ($, on) => {
  world(on)
  await start($)

  for (let i = 1; i <= 21; i++) {
    await garnish($, 'read')
    await submit($, `prompt ${i}`, 'composer', undefined, MID)
  }

  const ui = await band($)
  await changed($, 'prompt 1')
  expect(await labels(ui)).toEqual([])

  await changed($, 'prompt 2')
  expect(await labels(ui)).toContain('■ read-only')
  await ui.unmount()
})

test('a prompt sent before its turn showed is remembered too', async ($, on) => {
  world(on)
  await start($)
  await garnish($, 'read')
  await submit($, 'go')
  await changed($, 'go')
  const ui = await band($)

  expect(await labels(ui)).toContain('■ read-only')
  await ui.unmount()
})

test('pulled back with a typed + line last, the others keep their snippets', async ($, on) => {
  const w = world(on)
  await start($)
  await turnStart($)
  await garnish($, 'clarify')
  await submit($, 'one', 'composer', undefined, MID)
  await submit($, 'two\n\n+garnish read-only', 'composer', undefined, MID)
  await changed($, 'one\ntwo\n\n+garnish read-only')
  await submit($, 'one\ntwo\n\n+garnish read-only', 'composer', undefined, MID)

  expect(w.submitted.at(-1)?.text).toBe('one\ntwo\n\n+garnish clarify-intent read-only')
})

test('other drafts leave the row closed', async ($, on) => {
  world(on)
  await start($)
  await turnStart($)
  await garnish($, 'read')
  await submit($, 'ok', 'composer', undefined, MID)
  const ui = await band($)

  // part of a line, a draft with its names line, and a fill by a plugin
  for (const [text, kind] of [['look ok', 'history'], ['ok\n\n+garnish read-only', 'history'], ['ok', 'plugin']]) {
    await changed($, text!, kind)
    expect(await labels(ui)).toEqual([])
  }

  await ui.unmount()
})

// a slash command's turn carries markup, not what was typed
const markup = (name: string, args = '') =>
  `<command-message>${name}</command-message>\n<command-name>/${name}</command-name>` +
  (args ? `\n<command-args>${args}</command-args>` : '')

for (const args of ['', 'x y']) {
  test(`a queued command is forgotten when its own turn starts (args: ${args || 'none'})`, async ($, on) => {
    world(on)
    await start($)
    const typed = args ? `/hi ${args}` : '/hi'
    await turnStart($)
    await garnish($, 'read')
    await submit($, typed, 'composer', { name: 'hi', args }, MID)
    await turnStart($, 't2', markup('hi', args))
    await changed($, typed, 'history')
    const ui = await band($)

    expect(await labels(ui)).toEqual([])
    await ui.unmount()
  })
}

test('a command sent while idle is not remembered', async ($, on) => {
  world(on)
  await start($)
  await garnish($, 'read')
  await submit($, '/hi', 'composer', { name: 'hi', args: '' })
  await changed($, '/hi', 'history')
  const ui = await band($)

  expect(await labels(ui)).toEqual([])
  await ui.unmount()
})
