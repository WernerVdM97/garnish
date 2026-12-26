import { expect, test } from 'claude-code/testing'

import { band, garnish, labels, start, submit, world } from './kit'

test('a button toggles its tick', async ($, on) => {
  world(on)
  await start($)
  const ui = await band($)

  await ui.press({ key: 'read-only' })
  expect(await labels(ui)).toContain('■ read-only')
  await ui.press({ key: 'read-only' })
  expect(await labels(ui)).toContain('□ read-only')
  await ui.unmount()
})

test('/garnish closes and reopens; closing drops the ticks', async ($, on) => {
  const w = world(on)
  await start($)
  const ui = await band($)
  await ui.press({ key: 'read-only' })

  expect(await garnish($)).toEqual({})
  expect(await labels(ui)).toEqual([])
  await submit($, 'go')
  expect(w.submitted[0]?.context).toBeUndefined()

  await garnish($)
  expect(await labels(ui)).toEqual(['□ clarify-intent', '□ read-only'])
  await ui.unmount()
})

test('names match in full or by a unique start', async ($, on) => {
  world(on, { defaults: { 'read.md': 'a', 'read-only.md': 'b', 'tree.md': 'c' } })
  await start($)
  const ui = await band($)

  await garnish($, 'read tre')
  expect(await labels(ui)).toEqual(['■ read', '□ read-only', '■ tree'])
  await ui.unmount()
})

test('an unknown or ambiguous name ticks nothing and is reported', async ($, on) => {
  const w = world(on, { defaults: { 'read-a.md': 'a', 'read-b.md': 'b', 'tree.md': 'c' } })
  await start($)
  const ui = await band($)
  const { text } = await garnish($, 'tree read nope')
  const [toast] = w.toasts

  expect(text).toBeUndefined()
  expect(toast).toMatch(/^garnish: nothing ticked\. /)
  expect(toast).toContain('ambiguous: read (read-a, read-b)')
  expect(toast).toContain('unknown: nope')
  expect(await labels(ui)).not.toContain('■ tree')
  await ui.unmount()
})

const MANY = Object.fromEntries(
  Array.from({ length: 12 }, (_, i) => [`snippet-${String(i).padStart(2, '0')}.md`, 'x']),
)

test('many on a narrow width collapse to the ticked and +N more', async ($, on) => {
  world(on, { defaults: MANY })
  await start($)
  await garnish($, 'snippet-10')
  const ui = await band($, { bodyColumns: 36 })

  expect(await labels(ui)).toEqual(['■ snippet-10', '+11 more'])
  await ui.press({ key: '+more' })
  expect(await labels(ui)).toHaveLength(12)
  expect((await ui.find({ key: 'snippet-08' }))?.props.hotkey).toBe('9')
  expect((await ui.find({ key: 'snippet-09' }))?.props.hotkey).toBeUndefined()
  await ui.unmount()
})

test('three lines are not collapsed', async ($, on) => {
  world(on, { defaults: MANY })
  await start($)
  const ui = await band($, { bodyColumns: 200 })

  expect(await labels(ui)).toHaveLength(12)
  await ui.unmount()
})

test('a survey has the band', async ($, on) => {
  world(on)
  await start($)
  const ui = await band($, { hasSurvey: true })

  expect(await labels(ui)).toEqual([])
  await ui.unmount()
})

test('opening, ticking and closing return no text', async ($, on) => {
  const w = world(on)
  await start($)

  for (const args of ['', '', 'read']) {
    expect(await garnish($, args)).toEqual({})
  }

  expect(w.toasts).toEqual([])
})

test('a row with nothing to show is said in a toast on the bar', async ($, on) => {
  const w = world(on, { defaults: {} })
  await start($)
  await garnish($)
  await garnish($)

  expect(w.toasts).toEqual(['garnish: no snippets to show, see /garnish-doctor'])
  expect(w.places).toEqual(['bar'])
})

test('a failing command is said in a toast', async ($, on) => {
  const w = world(on)
  on('state.get', () => ({ deny: 'broken' }))
  await start($)

  expect(await garnish($, 'read')).toEqual({})
  expect(w.toasts.join()).toContain('/garnish failed')
})

test('/garnish runs at once, /garnish-doctor waits for the turn', async ($, on) => {
  const w = world(on)
  await start($)

  expect(w.commands).toEqual([{ name: 'garnish', immediate: true }, { name: 'garnish-doctor' }])
})

test('the expanded row is short again after a send or a /garnish', async ($, on) => {
  world(on, { defaults: MANY })
  await start($)
  const ui = await band($, { bodyColumns: 36 })

  await ui.press({ key: '+more' })
  await submit($, 'go')
  await garnish($)
  expect(await labels(ui)).toEqual(['+12 more'])

  await ui.press({ key: '+more' })
  await garnish($, 'snippet-00')
  expect(await labels(ui)).toEqual(['■ snippet-00', '+11 more'])
  await ui.unmount()
})

test('four lines are collapsed, and the digits and the gaps count', async ($, on) => {
  world(on, { defaults: MANY })
  await start($)

  // four lines: it would be three without the digits, or without the gaps
  const ui = await band($, { bodyColumns: 62 })
  expect(await labels(ui)).toEqual(['+12 more'])
  await ui.unmount()

  const wider = await band($, { bodyColumns: 63 })
  expect(await labels(wider)).toHaveLength(12)
  await wider.unmount()
})

test('a press on the label opens the row again, with nothing ticked and new snippets read', async ($, on) => {
  const w = world(on)
  await start($)
  const ui = await band($)
  await ui.press({ key: 'read-only' })
  await submit($, 'go')
  expect(await labels(ui)).toEqual([])

  w.yours = { 'tests-first.md': 'x' }
  await ui.press({ key: 'used' })
  expect(await labels(ui)).toEqual(['□ clarify-intent', '□ read-only', '□ tests-first'])

  // closed again, the label is back
  await garnish($)
  expect((await ui.find({ key: 'used' }))?.props.label).toBe('garnish 🥒 read-only')
  await ui.unmount()
})
