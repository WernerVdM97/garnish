// The band above the prompt: the row while it is open, then the dim label line.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderInput } from 'claude-code'

import { buttonLabel, buttonWidth, lineCount } from './lib'

// The engine wants an atom declared in the file that reads it; register.tsx holds the same ones.
const isOpen = atom({ plugin: 'garnish', key: 'isOpen' } as const, true)
const isExpanded = atom({ plugin: 'garnish', key: 'isExpanded' } as const, false)
const ticked = atom({ plugin: 'garnish', key: 'ticked' } as const, [])
const used = atom({ plugin: 'garnish', key: 'used' } as const, [])

const MAX_LINES = 3
const GAP = 2

// undefined when there is nothing of ours to show
export async function drawRow($: EngineInterface, e: RenderInput<'AbovePrompt'>, names: readonly string[]) {
  const { Box, Button, Text } = $.ui.resolve(e)

  if (!(await read($, isOpen))) {
    const labels = await read($, used)

    return labels.length > 0 ? <Text dimColor>garnish: {labels.join(' · ')}</Text> : undefined
  }

  const marked = await read($, ticked)
  const expanded = await read($, isExpanded)
  const all = names.map((name, i) => ({ name, hotkey: i < 9 ? String(i + 1) : undefined }))

  if (all.length === 0) {
    return undefined
  }

  const widths = all.map(s => buttonWidth(s.name, s.hotkey))
  const isShort = !expanded && lineCount(widths, e.props.bodyColumns, GAP) > MAX_LINES
  const shown = isShort ? all.filter(s => marked.includes(s.name)) : all

  return (
    <Box flexDirection="row" flexWrap="wrap" columnGap={GAP}>
      {shown.map(s => (
        <Button
          key={s.name}
          plain
          hotkey={s.hotkey}
          label={buttonLabel(s.name, marked.includes(s.name))}
          onPress={async () => {
            await update($, ticked, now =>
              now.includes(s.name) ? now.filter(n => n !== s.name) : [...now, s.name],
            )
          }}
        />
      ))}
      {shown.length < all.length && (
        <Button
          key="+more"
          plain
          label={`+${all.length - shown.length} more`}
          onPress={async () => {
            await update($, isExpanded, () => true)
          }}
        />
      )}
    </Box>
  )
}
