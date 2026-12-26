import { expect, test } from 'claude-code/testing'

import { band, garnish, labels, start, submit, until, world } from './kit'
import type { On } from 'claude-code'

// What /rewind does: the row reads as closed again while the ticks stay.
function rewinder(on: On) {
  const past = { isClosed: false, isOpen: false }
  on('state.get', async (_, e, next) => {
    const found = await next(e)

    if (!(past.isClosed || past.isOpen) || e.key !== 'isOpen' || found.value === undefined) {
      return found
    }

    return { value: { ...found.value, value: past.isOpen } }
  })

  return past
}

test('a plain prompt gets one context entry and the names', async ($, on) => {
  const w = world(on)
  await start($)
  const ui = await band($)
  await ui.press({ key: 'read-only' })
  await ui.press({ key: 'clarify-intent' })
  await submit($, 'go')

  expect(w.submitted[0]?.text).toBe('go\n\n+garnish clarify-intent read-only')
  expect(w.submitted[0]?.context).toHaveLength(1)
  expect(w.submitted[0]?.context?.[0]).toContain('as if typed there')
  expect(w.submitted[0]?.context?.[0]).toContain('<snippet name="clarify-intent">\nASK first\n</snippet>')
  expect((await ui.find({ type: 'Text' }))?.text).toBe('garnish 🥒 clarify-intent  read-only')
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

  expect(w.submitted[0]?.text).toContain('+garnish read-only')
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
  expect(await labels(ui)).toContain('■ read-only')
  await ui.unmount()
})

test('a dropped prompt changes nothing', async ($, on) => {
  const w = world(on, { drop: 'no' })
  await start($)
  await garnish($, 'read')
  await submit($, 'go')
  const ui = await band($)

  expect(await labels(ui)).toContain('■ read-only')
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

  expect((await ui.find({ type: 'Text' }))?.text).toBe('garnish 🥒 read-only')
  const kept = w.writes.filter(x => x.key === 'isOpen' || x.key === 'used')
  expect(kept.length).toBeGreaterThan(0)
  expect(kept.every(x => x.lasts === 'transcript')).toBe(true)
  await ui.unmount()
})

test('a names line that came back takes its snippets again, written once', async ($, on) => {
  const w = world(on)
  await start($)
  await submit($, 'slow question\n\n+garnish read-only')

  expect(w.submitted[0]?.text).toBe('slow question\n\n+garnish read-only')
  expect(w.submitted[0]?.context?.[0]).toContain('<snippet name="read-only">')
})

test('the names line and the ticks are joined into one line', async ($, on) => {
  const w = world(on)
  await start($)
  await garnish($, 'clarify')
  await submit($, 'go\n+garnish read-only\n')

  expect(w.submitted[0]?.text).toBe('go\n\n+garnish clarify-intent read-only')
  expect(w.submitted[0]?.context?.[0]).toContain('<snippet name="clarify-intent">')
  expect(w.submitted[0]?.context?.[0]).toContain('<snippet name="read-only">')
})

test('a names line typed alone counts, with the row closed too', async ($, on) => {
  const w = world(on)
  await start($)
  await garnish($)
  await submit($, '+garnish read-only, clarify-intent')

  expect(w.submitted[0]?.text).toBe('+garnish clarify-intent read-only')
  expect(w.submitted[0]?.context).toHaveLength(1)
})

test('a names line may be short and use commas', async ($, on) => {
  const w = world(on)
  await start($)
  await submit($, 'go\n+garnish read, clar,')

  expect(w.submitted[0]?.text).toBe('go\n\n+garnish clarify-intent read-only')
  expect(w.toasts).toEqual([])
})

test('a names line with a wrong name sends nothing along and says so', async ($, on) => {
  const w = world(on)
  await start($)
  await submit($, 'go\n+garnish read-only milk')

  expect(w.submitted[0]).toEqual({ text: 'go\n+garnish read-only milk', context: undefined })
  expect(w.toasts).toEqual(['garnish: the +garnish line was not used. unknown: milk'])
})

test('any other line is ordinary text', async ($, on) => {
  const w = world(on)
  await start($)

  for (const text of ['go\n\n+ read-only', 'go +garnish read-only', 'go\n+garnish', '+garnished read-only', '+garnish read-only\nand more']) {
    await submit($, text)
    expect(w.submitted.at(-1)).toEqual({ text, context: undefined })
  }

  expect(w.toasts).toEqual([])
})

test('the names line of a command is left alone', async ($, on) => {
  const w = world(on)
  await start($)
  await submit($, '/review x\n+garnish read-only', 'composer', { name: 'review', args: 'x' })

  expect(w.submitted[0]).toEqual({ text: '/review x\n+garnish read-only', context: undefined })
})

test('another mod\'s context is kept', async ($, on) => {
  const w = world(on)
  await start($)
  await garnish($, 'read')
  await $.prompt.submit({ text: 'go', context: ['theirs'], origin: { kind: 'composer' }, wait: false } as never)

  expect(w.submitted[0]?.context?.[0]).toBe('theirs')
  expect(w.submitted[0]?.context).toHaveLength(2)
})

test('the ticks of a closed row do not go along and do not come back', async ($, on) => {
  const past = rewinder(on)
  const w = world(on)
  await start($)
  await garnish($, 'read')
  past.isClosed = true
  await submit($, 'go')
  past.isClosed = false
  await garnish($)
  await garnish($)
  const ui = await band($)

  expect(w.submitted[0]).toEqual({ text: 'go', context: undefined })
  expect(await labels(ui)).toEqual(['□ clarify-intent', '□ read-only'])
  await ui.unmount()
})

test('opening a closed row by name drops the ticks it held', async ($, on) => {
  const past = rewinder(on)
  world(on)
  await start($)
  await garnish($, 'read')
  past.isClosed = true
  await garnish($, 'clarify')
  past.isClosed = false
  const ui = await band($)

  expect(await labels(ui)).toEqual(['■ clarify-intent', '□ read-only'])
  await ui.unmount()
})

test('two prompts close together take a tick once', async ($, on) => {
  const waiting: (() => void)[] = []
  const w = world(on, { waiting })
  await start($)
  await garnish($, 'read')
  const one = submit($, 'one')
  const two = submit($, 'two')
  await until(() => waiting.length === 2)
  waiting.forEach(go => go())
  await one
  await two

  expect(w.submitted.filter(s => s.context).length).toBe(1)
})

test('a prompt that failed beneath keeps its ticks', async ($, on) => {
  const w = world(on)
  await start($)
  await garnish($, 'read')
  w.fails = true
  await submit($, 'go').catch(() => {})
  const ui = await band($)

  expect(await labels(ui)).toContain('■ read-only')
  await ui.unmount()
})

// A rewind can open a closed row again, so what closed it must have cleared it.
for (const how of ['a send', '/garnish', 'a drop after /garnish']) {
  test(`no tick is left after ${how}`, async ($, on) => {
    const past = rewinder(on)
    const waiting: (() => void)[] = []
    const w = world(on)
    await start($)
    const ui = await band($)
    await ui.press({ key: 'read-only' })

    if (how === '/garnish') {
      await garnish($)
    } else {
      w.waiting = waiting
      w.drop = how === 'a send' ? undefined : 'no'
      const one = submit($, 'one')
      await until(() => waiting.length === 1)

      if (how !== 'a send') {
        await garnish($)
      }

      waiting[0]!()
      await one
    }

    past.isOpen = true
    const again = await band($)
    expect(await labels(again)).toEqual(['□ clarify-intent', '□ read-only'])
    await again.unmount()
    await ui.unmount()
  })
}

test('a send leaves the expanded row short again', async ($, on) => {
  const past = rewinder(on)
  world(on, {
    defaults: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`snippet-${i + 10}.md`, 'x'])),
  })
  await start($)
  const ui = await band($, { bodyColumns: 36 })
  await ui.press({ key: '+more' })
  await submit($, 'go')
  past.isOpen = true
  const again = await band($, { bodyColumns: 36 })

  expect(await labels(again)).toEqual(['+12 more'])
  await again.unmount()
  await ui.unmount()
})

test('a tick made while a prompt is on its way stays, and the row open', async ($, on) => {
  const waiting: (() => void)[] = []
  const w = world(on, { waiting })
  await start($)
  const ui = await band($)
  const one = submit($, 'one')
  await until(() => waiting.length === 1)
  await ui.press({ key: 'read-only' })
  waiting[0]!()
  await one
  expect(await labels(ui)).toContain('■ read-only')

  w.waiting = undefined
  await submit($, 'two')
  expect(w.submitted[1]?.text).toBe('two\n\n+garnish read-only')
  expect(await labels(ui)).toEqual([])
  await ui.unmount()
})

test('after a failure of our own the ticks are still there', async ($, on) => {
  const w = world(on)
  await start($)
  await garnish($, 'read')
  const ui = await band($)
  w.denies = 'ticked'
  await submit($, 'go')

  expect(w.submitted[0]).toEqual({ text: 'go', context: undefined })
  expect(await labels(ui)).toContain('■ read-only')
  await ui.unmount()
})
