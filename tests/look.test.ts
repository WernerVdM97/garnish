import { expect, test } from 'claude-code/testing'

import { buttonWidth, gridWidths, paletteColours, PLAIN } from '../hooks/lib'
import { band, garnish, labels, start, submit, world } from './kit'
import type { Band } from './kit'

const PALETTE = 'mode=dark\n# a comment\ngreen=#a6e3a1\nlime=#d8e29d\nok=#010203\nfg_dim=#040506\nmuted=#070809\n'
const SEVEN = ['clarify-intent', 'monitor-usage', 'oneliner-escalations', 'read-only', 'swarm-it', 'tree-building', 'work-autonomously']
const seven = Object.fromEntries(SEVEN.map(n => [`${n}.md`, 'x']))

const colourOf = async (ui: Band, text: string) =>
  (await ui.findAll({ type: 'Text' })).find(t => t.text === text)?.props.color

test('the row takes its colours from huemax', async ($, on) => {
  const w = world(on, { palette: PALETTE })
  await start($)
  await garnish($, 'read')
  const ui = await band($)

  expect(await colourOf(ui, '■ read-only')).toBe('#010203')
  expect(await colourOf(ui, '□ clarify-intent')).toBe('#040506')
  expect(await colourOf(ui, ' 1 ')).toBe('#070809')

  // `huemax set` shows on the next draw
  w.palette = PALETTE.replace('#010203', '#0a0b0c')
  await ui.press({ key: 'clarify-intent' })
  expect(await colourOf(ui, '■ read-only')).toBe('#0a0b0c')
  await ui.unmount()
})

test('without huemax the row and the label use the theme of Claude Code', async ($, on) => {
  world(on)
  await start($)
  await garnish($, 'read')
  const ui = await band($)

  expect(await colourOf(ui, '■ read-only')).toBe(PLAIN.ticked)
  await submit($, 'go')
  expect(await colourOf(ui, 'garnish')).toBe(PLAIN.garnish)
  await ui.unmount()
})

test('the label says garnish in pickle', async ($, on) => {
  world(on, { palette: PALETTE })
  await start($)
  await garnish($, 'read')
  const ui = await band($)
  await submit($, 'go')

  expect(await colourOf(ui, 'garnish')).toBe('#869f6f')
  expect(await colourOf(ui, ' 🥒 read-only')).toBe('#040506')
  await ui.unmount()
})

test('a palette may miss names or hold rubbish', () => {
  expect(paletteColours('')).toEqual(PLAIN)
  expect(paletteColours('ok=green\nlime=#d8e29d\nfg_dim=#abc\nmuted=#0a0b0c\r\n')).toEqual({ ...PLAIN, digit: '#0a0b0c' })
})

test('the grid has the fewest lines that fit, evenly filled', () => {
  expect(gridWidths([5, 3, 4], 14, 1)).toEqual([5, 3, 4])
  expect(gridWidths([5, 3, 4], 13, 1)).toEqual([5, 3])
  expect(gridWidths([5, 3, 9], 13, 1)).toEqual([9, 3])
  expect(gridWidths([5, 3, 9], 4, 1)).toEqual([9])
  // six would fit on the first line, and leave the seventh alone on the next
  expect(gridWidths([5, 5, 5, 5, 5, 5, 5], 36, 1)).toEqual([5, 5, 5, 5])
  expect(gridWidths([], 4, 1)).toEqual([0])
})

test('columns line up when they fit', async ($, on) => {
  world(on, { defaults: seven })
  await start($)
  const ui = await band($, { bodyColumns: 125 })
  const cells = (await ui.findAll({ type: 'Box' })).filter(b => String(b.props.key ?? '').startsWith('cell '))
  const widths = cells.map(b => b.props.width)

  expect(widths).toHaveLength(7)
  expect(widths.slice(4)).toEqual(widths.slice(0, 3))
  expect(widths[2]).toBe(buttonWidth('oneliner-escalations'))
  await ui.unmount()
})

test('seven snippets still show on a phone', async ($, on) => {
  world(on, { defaults: seven })
  await start($)
  // 62 columns, less the engine's five
  const ui = await band($, { bodyColumns: 57 })

  expect(await labels(ui)).toHaveLength(7)
  await ui.unmount()
})
