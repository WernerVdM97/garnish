import { expect, test } from 'claude-code/testing'

import { band, garnish, labels, start, submit, world } from './kit'

test('a button toggles its tick', async ($, on) => {
  world(on)
  await start($)
  const ui = await band($)

  await ui.press({ key: 'read-only' })
  expect(await labels(ui)).toContain('[x] read-only')
  await ui.press({ key: 'read-only' })
  expect(await labels(ui)).toContain('[ ] read-only')
  await ui.unmount()
})

test('/garnish closes and reopens; closing drops the ticks', async ($, on) => {
  const w = world(on)
  await start($)
  const ui = await band($)
  await ui.press({ key: 'read-only' })

  expect((await garnish($)).isTextDisplayOnly).toBe(true)
  expect(await labels(ui)).toEqual([])
  await submit($, 'go')
  expect(w.submitted[0]?.context).toBeUndefined()

  await garnish($)
  expect(await labels(ui)).toEqual(['[ ] clarify-intent', '[ ] read-only'])
  await ui.unmount()
})

test('names match in full or by a unique start', async ($, on) => {
  world(on, { defaults: { 'read.md': 'a', 'read-only.md': 'b', 'tree.md': 'c' } })
  await start($)
  const ui = await band($)

  await garnish($, 'read tre')
  expect(await labels(ui)).toEqual(['[x] read', '[ ] read-only', '[x] tree'])
  await ui.unmount()
})

test('an unknown or ambiguous name ticks nothing and is reported', async ($, on) => {
  world(on, { defaults: { 'read-a.md': 'a', 'read-b.md': 'b', 'tree.md': 'c' } })
  await start($)
  const ui = await band($)
  const { text } = await garnish($, 'tree read nope')

  expect(text).toMatch(/^nothing ticked\. /)
  expect(text).toContain('ambiguous: read (read-a, read-b)')
  expect(text).toContain('unknown: nope')
  expect(await labels(ui)).not.toContain('[x] tree')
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

  expect(await labels(ui)).toEqual(['[x] snippet-10', '+11 more'])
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

  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()
})
