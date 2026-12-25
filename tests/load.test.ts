import { expect, test } from 'claude-code/testing'

import { band, doctor, garnish, labels, start, submit, world, YOURS } from './kit'

test('the picker is open at the start, sorted, one button per snippet', async ($, on) => {
  world(on)
  await start($)
  const ui = await band($)

  expect(await labels(ui)).toEqual(['[ ] clarify-intent', '[ ] read-only'])
  expect((await ui.find({ key: 'read-only' }))?.props.hotkey).toBe('2')
  await ui.unmount()
})

test('yours are merged in, override, hide, and may be symlinks', async ($, on) => {
  const w = world(on, {
    yours: {
      'read-only.md': 'MINE',
      'clarify-intent.md': '  \n',
      'linked.md': 'link:LINKED',
      '.hidden.md': 'no',
      'notes.txt': 'no',
      'broken.md': null,
    },
  })
  await start($)
  const ui = await band($)

  expect(await labels(ui)).toEqual(['[ ] linked', '[ ] read-only'])
  await ui.press({ key: 'linked' })
  await ui.press({ key: 'read-only' })
  await submit($, 'go')
  expect(w.submitted[0]?.context?.[0]).toContain('<snippet name="linked">\nLINKED\n</snippet>')
  expect(w.submitted[0]?.context?.[0]).toContain('<snippet name="read-only">\nMINE\n</snippet>')
  await ui.unmount()
})

test('a missing user folder leaves the defaults', async ($, on) => {
  world(on, { yours: undefined })
  await start($)
  const ui = await band($)

  expect(await labels(ui)).toHaveLength(2)
  await ui.unmount()
})

test('an unreadable override leaves the default', async ($, on) => {
  const w = world(on, { yours: { 'read-only.md': null } })
  await start($)
  await garnish($, 'read-only')
  await submit($, 'go')

  expect(w.submitted[0]?.context?.[0]).toContain('DO NOT change anything')
})

test('XDG_CONFIG_HOME is used when absolute', async ($, on) => {
  world(on, { yours: { 'mine.md': 'M' } }, { HOME: '/h', XDG_CONFIG_HOME: '/x' })
  await start($)
  const ui = await band($)

  expect(await labels(ui)).toContain('[ ] mine')
  await ui.unmount()
})

test('a relative XDG_CONFIG_HOME is ignored', async ($, on) => {
  world(on, { yours: { 'mine.md': 'M' } }, { HOME: '/h', XDG_CONFIG_HOME: 'rel' })
  await start($)
  const ui = await band($)

  expect(await labels(ui)).toContain('[ ] mine')
  await ui.unmount()
})

test('/garnish reads the folders again', async ($, on) => {
  const w = world(on)
  await start($)
  w.yours = { 'late.md': 'L' }
  await garnish($)
  await garnish($)
  const ui = await band($)

  expect(await labels(ui)).toContain('[ ] late')
  await ui.unmount()
})

test('after /clear the snippets are loaded and the row redrawn', async ($, on) => {
  world(on)
  const ui = await band($)
  expect(await labels(ui)).toEqual([])

  await $.classic.SessionStart({ source: 'clear' })
  expect(await labels(ui)).toHaveLength(2)
  await ui.unmount()
})

test('doctor reports folders, sources and skipped files, for display only', async ($, on) => {
  const w = world(on, {
    yours: { 'read-only.md': 'MINE', 'clarify-intent.md': '', 'broken.md': null, 'own.md': 'O' },
  })
  await start($)
  const { text, isTextDisplayOnly } = await doctor($)

  expect(isTextDisplayOnly).toBe(true)
  // the engine puts `garnish: ` before the first line
  expect(text?.split('\n')[0]).toBe('doctor')
  expect(text).toMatch(/^version +ok +9\.9\.9$/m)
  expect(text).toMatch(/^defaults +ok +\/.*\/snippets$/m)
  expect(text).toContain(YOURS)
  expect(text).toMatch(/^read-only +overrides default +\/h\//m)
  expect(text).toMatch(/^clarify-intent +hidden +\/h\//m)
  expect(text).toMatch(/^own +yours +\/h\//m)
  expect(text).toMatch(/^skipped +unread +.*broken\.md: .*EACCES/m)
  expect(w.submitted).toHaveLength(0)
})

test('doctor says a folder is missing', async ($, on) => {
  world(on)
  await start($)

  expect((await doctor($)).text).toMatch(/^yours +missing +\/h\//m)
  expect((await doctor($)).text).toMatch(/^read-only +default +\//m)
})

test('a tick whose snippet is gone is dropped at the next load', async ($, on) => {
  const w = world(on, { yours: { 'mine.md': 'M' } })
  await start($)
  await garnish($, 'mine')
  w.yours = {}
  await doctor($)
  w.yours = { 'mine.md': 'M' }
  await doctor($)
  await submit($, 'go')

  expect(w.submitted[0]).toEqual({ text: 'go', context: undefined })
})

test('names that cannot be ticked are skipped, with the reason', async ($, on) => {
  const w = world(on, {
    yours: { 'my snippet.md': 'T', 'a,b.md': 'T', 'a\x1b[31mb.md': 'T', 'c\nd.md': 'T' },
  })
  await start($)
  const ui = await band($)
  const { text } = await doctor($)

  expect(await labels(ui)).toEqual(['[ ] clarify-intent', '[ ] read-only'])
  expect(text).toMatch(/^skipped +unread +.*\/my snippet\.md: .*space/m)
  expect(text).toMatch(/^skipped +unread +.*\/a,b\.md: .*comma/m)
  expect(text).toMatch(/^skipped +unread +.*\/a\\x1b\[31mb\.md: .*control/m)
  expect(text).toMatch(/^skipped +unread +.*\/c\\x0ad\.md: .*control/m)
  expect(text).not.toContain('\x1b')
  await ui.unmount()
})

test('an empty default is not on the row, and a quote in a name is escaped', async ($, on) => {
  const w = world(on, { defaults: { 'blank.md': ' \n', 'a"b.md': 'Q' } })
  await start($)
  const ui = await band($)

  expect(await labels(ui)).toEqual(['[ ] a"b'])
  await ui.press({ key: 'a"b' })
  await submit($, 'go')
  expect(w.submitted[0]?.context?.[0]).toContain('<snippet name="a&quot;b">')
  await ui.unmount()
})

test('a folder that cannot be listed is reported', async ($, on) => {
  world(on, { yours: {}, locked: YOURS })
  await start($)

  expect((await doctor($)).text).toMatch(/^skipped +unread +.*garnish\/snippets: .*EPERM/m)
})

test('doctor is an ordinary snippet name', async ($, on) => {
  const w = world(on, { yours: { 'doctor.md': 'D' } })
  await start($)
  await garnish($, 'doctor')
  await submit($, 'go')

  expect(w.submitted[0]?.text).toBe('go\n\n+ doctor')
})

test('/garnish-doctor itself takes no ticks', async ($, on) => {
  const w = world(on)
  await start($)
  await garnish($, 'read')
  await submit($, '/garnish-doctor', 'composer', { name: 'garnish-doctor', args: '' })
  await submit($, 'go')

  expect(w.submitted[0]).toEqual({ text: '/garnish-doctor', context: undefined })
  expect(w.submitted[1]?.text).toBe('go\n\n+ read-only')
})
