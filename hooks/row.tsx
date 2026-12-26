// The band above the prompt: the row while it is open, then the label line.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderInput } from 'claude-code'

import { buttonLabel, buttonWidth, gridWidths, lineCount, PLAIN, SLOT } from './lib'
import { readColours } from './load'

// The engine wants an atom declared in the file that reads it; register.tsx holds the same ones.
const isOpen = atom({ plugin: 'garnish', key: 'isOpen' } as const, true)
const isExpanded = atom({ plugin: 'garnish', key: 'isExpanded' } as const, false)
const ticked = atom({ plugin: 'garnish', key: 'ticked' } as const, [])
const used = atom({ plugin: 'garnish', key: 'used' } as const, [])

const MAX_LINES = 3
// the digit's slot starts with a space of its own
const GAP = 1

type Item = { name: string; hotkey: string | undefined }

// undefined when there is nothing of ours to show
export async function drawRow(
  $: EngineInterface,
  e: RenderInput<'AbovePrompt'>,
  names: readonly string[],
  reopen: () => Promise<void>,
) {
  const { Box, Button, Text } = $.ui.resolve(e)
  // elsewhere a Button is the app's own, on the app's own theme
  const isTerminal = e.surface === 'terminal'
  const colours = isTerminal ? await readColours($) : PLAIN

  if (!(await read($, isOpen))) {
    const labels = await read($, used)

    const line = ` \u{1F952} ${labels.join('  ')}`

    return labels.length > 0 ? (
      <Button key="used" plain label={`garnish${line}`} onPress={reopen}>
        <Text>
          <Text color={colours.garnish}>garnish</Text>
          <Text color={colours.name}>{line}</Text>
        </Text>
      </Button>
    ) : undefined
  }

  const marked = await read($, ticked)
  const expanded = await read($, isExpanded)
  const all: Item[] = names.map((name, i) => ({ name, hotkey: i < 9 ? String(i + 1) : undefined }))

  if (all.length === 0) {
    return undefined
  }

  const button = ({ name, hotkey }: Item) => {
    const isTicked = marked.includes(name)
    const label = buttonLabel(name, isTicked)

    return (
      <Button
        key={name}
        plain
        hotkey={hotkey}
        label={label}
        onPress={async () => {
          await update($, ticked, now => (now.includes(name) ? now.filter(n => n !== name) : [...now, name]))
        }}
      >
        <Text color={isTicked ? colours.ticked : colours.name}>{label}</Text>
      </Button>
    )
  }

  // The terminal draws a hotkey as a loud `1: `, so a quiet ` 1 ` is painted over it.
  const cell = (item: Item, width?: number) =>
    isTerminal ? (
      <Box key={`cell ${item.name}`} width={width} paddingLeft={item.hotkey ? 0 : SLOT}>
        {button(item)}
        {item.hotkey && (
          <Box position="absolute" top={0} left={0}>
            <Text color={colours.digit}>{` ${item.hotkey} `}</Text>
          </Box>
        )}
      </Box>
    ) : (
      button(item)
    )

  const widths = all.map(s => buttonWidth(s.name))
  const grid = gridWidths(widths, e.props.bodyColumns, GAP)
  const gridLines = Math.ceil(all.length / grid.length)

  if (isTerminal && (expanded || gridLines <= MAX_LINES)) {
    return (
      <Box flexDirection="column">
        {Array.from({ length: gridLines }, (_, line) => (
          <Box key={`line ${line}`} flexDirection="row" columnGap={GAP}>
            {all.slice(line * grid.length, (line + 1) * grid.length).map((s, i) => cell(s, grid[i]))}
          </Box>
        ))}
      </Box>
    )
  }

  // Too narrow for columns: packed, and past MAX_LINES only what is ticked.
  const isShort = !expanded && lineCount(widths, e.props.bodyColumns, GAP) > MAX_LINES
  const shown = isShort ? all.filter(s => marked.includes(s.name)) : all

  return (
    <Box flexDirection="row" flexWrap="wrap" columnGap={GAP}>
      {shown.map(s => cell(s))}
      {shown.length < all.length && (
        <Box paddingLeft={1}>
          <Button
            key="+more"
            plain
            dimColor
            label={`+${all.length - shown.length} more`}
            onPress={async () => {
              await update($, isExpanded, () => true)
            }}
          />
        </Box>
      )}
    </Box>
  )
}
