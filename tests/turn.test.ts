import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { band, changed, garnish, labels, start, submit, turnEnd, turnStart, world } from './kit'

const MID = 't1'

test('during a turn doctor returns no text, and a toast says when', async ($, on) => {
  const w = world(on)
  await start($)
  await turnStart($)

  expect(await garnish($, 'doctor')).toEqual({})
  expect(w.toasts.join()).toContain('when the turn is done')

  await turnEnd($, MID, 'aborted')
  expect((await garnish($, 'doctor')).text).toContain('doctor')
})

test('a subagent\'s turn is not the person\'s', async ($, on) => {
  world(on)
  await start($)
  await turnStart($, 'sub', 'agent-1')
  expect((await garnish($, 'doctor')).text).toContain('doctor')

  await turnStart($)
  await turnEnd($, 'sub', 'answer', 'agent-1')
  expect(await garnish($, 'doctor')).toEqual({})
})

for (const kind of ['engine', 'history']) {
  test(`a queued prompt pulled back (${kind}) has its ticks again`, async ($, on) => {
    const w = world(on)
    await start($)
    const ui = await band($)
    await turnStart($)
    await ui.press({ key: 'read-only' })
    await submit($, 'queued one', 'composer', undefined, MID)
    await changed($, 'queued one', kind)

    expect(await labels(ui)).toEqual(['[ ] clarify-intent', '[x] read-only'])
    await submit($, 'queued one edited', 'composer', undefined, MID)
    expect(w.submitted[1]?.text).toBe('queued one edited\n\n+ read-only')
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

  expect((await ui.find({ type: 'Text' }))?.text).toBe('garnish: clarify-intent')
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

  expect(await labels(ui)).toEqual(['[x] clarify-intent', '[x] read-only'])
  await ui.unmount()
})

const forgotten: [string, ($: Engine) => Promise<unknown>][] = [
  ['the next turn starts', $ => turnStart($, 't2')],
  ['the turn answers, having taken it in', $ => turnEnd($)],
  ['/clear', $ => $.classic.SessionStart({ source: 'clear' })],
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

test('an interrupted turn does not forget it', async ($, on) => {
  world(on)
  await start($)
  await turnStart($)
  await garnish($, 'read')
  await submit($, 'queued', 'composer', undefined, MID)
  await turnEnd($, MID, 'aborted')
  await changed($, 'queued')
  const ui = await band($)

  expect(await labels(ui)).toContain('[x] read-only')
  await ui.unmount()
})

test('other drafts leave the row closed', async ($, on) => {
  world(on)
  await start($)
  await turnStart($)
  await garnish($, 'read')
  await submit($, 'ok', 'composer', undefined, MID)
  const ui = await band($)

  // part of a line, a draft with its names line, and a fill by a plugin
  for (const [text, kind] of [['look ok', 'history'], ['ok\n\n+ read-only', 'history'], ['ok', 'plugin']]) {
    await changed($, text!, kind)
    expect(await labels(ui)).toEqual([])
  }

  await ui.unmount()
})

test('a prompt that starts its own turn is not remembered', async ($, on) => {
  world(on)
  await start($)
  await garnish($, 'read')
  await submit($, 'go')
  await changed($, 'go')
  const ui = await band($)

  expect(await labels(ui)).toEqual([])
  await ui.unmount()
})
