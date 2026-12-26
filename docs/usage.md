# Usage

The row of snippets sits above the prompt when a session starts, and again after `/clear`. garnish needs Claude Code 2.1.333 or newer.

```
 1 □ clarify-intent  2 □ read-only  3 ■ tree-building  4 □ work-autonomously
```

## Ticking

- **Digits.** <kbd>1</kbd> to <kbd>9</kbd>, from an empty prompt. A message can still start with a digit: only a digit followed by a pause (about half a second) ticks, and pasting is safe. To answer a question with just `1`, type a space first.
- **Mouse.** Click a snippet. In a terminal that needs Claude Code's fullscreen rendering.
- **Keyboard.** <kbd>Ctrl</kbd> <kbd>x</kbd> <kbd>Tab</kbd> moves to the row, then <kbd>Tab</kbd> to walk it and <kbd>Enter</kbd> to tick.

The snippets line up in columns where there is room, and sit closer together where there is not. When the row would need more than 3 lines, only the ticked snippets show, with `+N more` after them. Press that to see the lot, digits and all.

## With a message half written

Your draft stays where it is.

| The row is | |
| --- | --- |
| open | click a snippet, or <kbd>Ctrl</kbd> <kbd>x</kbd> <kbd>Tab</kbd>, the digits, then <kbd>Esc</kbd> to type on |
| closed, with the `garnish 🥒` line | click that line |
| closed | <kbd>Ctrl</kbd> <kbd>s</kbd> puts the draft aside, `/garnish read` opens the row and ticks, and the draft comes back by itself |

Or skip the row and end the message with a line `+garnish read-only`, see [what is sent](#what-is-sent).

## The command

| | |
| --- | --- |
| `/garnish` | open the row, or close it. A closed row holds no ticks |
| `/garnish NAME...` | open it and tick those. The start of a name is enough if only one snippet starts that way |
| `/garnish-doctor` | what was loaded, and from where |

Opening, closing and ticking print nothing: the row shows what happened. If one of the names is unknown or ambiguous, nothing is ticked and a short notice says why.

`/garnish-doctor` is the one that prints. Typed while Claude is working it waits for the turn to end, so that the report stays out of what the model reads. It answers like this:

```
garnish: doctor
version           ok                 0.1.0
defaults          ok                 /home/you/.claude/plugins/cache/garnish/garnish/0.1.0/snippets
yours             ok                 /home/you/.config/garnish/snippets
clarify-intent    default            /home/you/.claude/plugins/cache/garnish/garnish/0.1.0/snippets/clarify-intent.md
read-only         overrides default  /home/you/.config/garnish/snippets/read-only.md
tests-first       yours              /home/you/.config/garnish/snippets/tests-first.md
tree-building     hidden             /home/you/.config/garnish/snippets/tree-building.md
work-autonomously default            /home/you/.claude/plugins/cache/garnish/garnish/0.1.0/snippets/work-autonomously.md
```

A file that could not be read, or whose name cannot be used ([the rules](snippets.md#the-rules)), is listed at the end as `skipped`, with the reason.

## What is sent

Say you tick `read-only` and send `how does login work?`. Your message goes out as:

```
how does login work?

+garnish read-only
```

The blank line before it is in the text that is sent. The terminal draws your message without it.

The text of the snippet goes with it as hidden context, just BEFORE your message, marked as instructions that apply as if you had typed them there.

**The `+garnish` line is the truth.** When the last line of a message is `+garnish` and the names of snippets, those go along, ticked or not. So a message that comes back into the box (Esc, `/rewind`, the arrow keys) keeps them, and you can type the line yourself: `+garnish read tree`. The start of a name is enough if only one snippet starts that way. If one of the names is unknown or ambiguous, the line sends nothing along and stays in your message as you typed it, and a short notice says why.

If you pull a queued message back to edit it, the row opens again with its snippets ticked.

A slash command gets the text of the ticked snippets too, but no `+garnish` line: a short notice says what went along. `/compact`, and commands that run as a separate agent (a fork), take no snippets: the ticks stay.

## Afterwards

The row closes and leaves a line with the names you have used:

```
garnish 🥒 read-only
```

Click the line to open the row again, or go to it with <kbd>Ctrl</kbd> <kbd>x</kbd> <kbd>Tab</kbd> and press <kbd>Tab</kbd> and <kbd>Enter</kbd>.

The names are labels only. A snippet is sent ONCE, never again on its own (a message that carries the `+garnish` line counts as asking for it). Its text stays in the conversation, like anything else you said. To send it again, `/garnish read-only`.

Ticks count only while the row is open, and closing it with `/garnish` drops them. A snippet you tick while a message is still on its way does not go with that one: the row stays open with it, for the next.

Only your own prompts use up ticks, typed here or through a bridged session. Messages from elsewhere leave them alone.

## Colours

In the terminal garnish takes its colours from the current [huemax](https://github.com/WernerVdM97/hue-maxxing) theme, `${XDG_STATE_HOME:-~/.local/state}/huemax/current/palette.env`, and follows `huemax set <name>` the next time it draws. What is ticked has the theme's `ok`, the other names `fg_dim`, the digits `muted`. The word `garnish` on the last line is pickle: halfway between `green` and `lime`, a little darker. Without huemax, and outside the terminal, it uses the colours of your Claude Code theme.

## When mods are switched off

garnish is a Claude Code mod. With `disableAllHooks`, with `claude --safe-mode`, or under an organisation policy that blocks mods, there is no row and no `/garnish`. Your snippet files are not touched.
