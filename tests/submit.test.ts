import { expect, test } from 'claude-code/testing'

import { band, garnish, labels, start, submit, world } from './kit'

test('a plain prompt gets one context entry and the names', async ($, on) => {
  const w = world(on)
  await start($)
  const ui = await band($)
  await ui.press({ key: 'read-only' })
  await ui.press({ key: 'clarify-intent' })
  await submit($, 'go')

  expect(w.submitted[0]?.text).toBe('go\n\n+ clarify-intent, read-only')
  expect(w.submitted[0]?.context).toHaveLength(1)
  expect(w.submitted[0]?.context?.[0]).toContain('as if typed there')
  expect(w.submitted[0]?.context?.[0]).toContain('<snippet name="clarify-intent">\nASK first\n</snippet>')
  expect((await ui.find({ type: 'Text' }))?.text).toBe('garnish: clarify-intent · read-only')
  expect(await labels(ui)).toEqual([])

  await submit($, 'again')
  expect(w.submitted[1]).toEqual({ text: 'again', context: undefined })
  await ui.unmount()
})

test('a bridge prompt takes them too', async ($, on) => {
  const w = world(on)
  await start($)
  await garnish($, 'read')
  await submit($, 'go', 'bridge')

  expect(w.submitted[0]?.text).toContain('+ read-only')
})

test('a command keeps its text and the names are a toast', async ($, on) => {
  const w = world(on)
  await start($)
  await garnish($, 'read')
  await submit($, '/review x', 'composer', { name: 'review', args: 'x' })

  expect(w.submitted[0]?.text).toBe('/review x')
  expect(w.submitted[0]?.context).toHaveLength(1)
  expect(w.toasts.join()).toContain('read-only')
})

test('/garnish itself and other origins take nothing and leave the ticks', async ($, on) => {
  const w = world(on)
  await start($)
  await garnish($, 'read')
  await submit($, '/garnish', 'composer', { name: 'garnish', args: '' })
  await submit($, 'p', 'plugin')
  await submit($, 's', 'sdk')
  await submit($, 't', 'task-notification')

  expect(w.submitted.map(s => s.context)).toEqual([undefined, undefined, undefined, undefined])
  const ui = await band($)
  expect(await labels(ui)).toContain('[x] read-only')
  await ui.unmount()
})

test('a dropped prompt changes nothing', async ($, on) => {
  const w = world(on, { drop: 'no' })
  await start($)
  await garnish($, 'read')
  await submit($, 'go')
  const ui = await band($)

  expect(await labels(ui)).toContain('[x] read-only')
  expect(w.toasts).toEqual([])
  await ui.unmount()
})

test('with nothing ticked the picker just closes', async ($, on) => {
  const w = world(on)
  await start($)
  await submit($, 'go')
  const ui = await band($)

  expect(w.submitted[0]).toEqual({ text: 'go', context: undefined })
  expect(await labels(ui)).toEqual([])
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()
})

test('a failure of ours lets the prompt through, with a toast', async ($, on) => {
  const w = world(on)
  on('state.get', () => ({ deny: 'broken' }))
  await start($)
  await submit($, 'go')

  expect(w.submitted[0]).toEqual({ text: 'go', context: undefined })
  expect(w.toasts.join()).toContain('did not go along')
})

test('used names are listed once, and state is kept with the transcript', async ($, on) => {
  const w = world(on)
  await start($)
  await garnish($, 'read')
  await submit($, 'one')
  await garnish($, 'read')
  await submit($, 'two')
  const ui = await band($)

  expect((await ui.find({ type: 'Text' }))?.text).toBe('garnish: read-only')
  const kept = w.writes.filter(x => x.key === 'isOpen' || x.key === 'used')
  expect(kept.length).toBeGreaterThan(0)
  expect(kept.every(x => x.lasts === 'transcript')).toBe(true)
  await ui.unmount()
})
