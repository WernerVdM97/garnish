# Usage

The row of snippets sits above the prompt when a session starts, and again after `/clear`.

```
1: [ ] clarify-intent  2: [ ] read-only  3: [x] tree-building  4: [ ] work-autonomously
```

## Ticking

- **Digits.** <kbd>1</kbd> to <kbd>9</kbd>, from an empty prompt. While the row is open a message therefore cannot START with one of those digits: type a space first.
- **Mouse.** Click a snippet. In a terminal that needs Claude Code's fullscreen rendering.
- **Keyboard.** <kbd>Ctrl</kbd> <kbd>x</kbd> <kbd>Tab</kbd> moves to the row, then <kbd>Tab</kbd> to walk it and <kbd>Enter</kbd> to tick.

When the row would need more than 3 lines, only the ticked snippets show, with `+N more` after them. Press that to see the lot, digits and all.

## The command

| | |
| --- | --- |
| `/garnish` | open the row, or close it. Closing drops the ticks |
| `/garnish NAME...` | open it and tick those. The start of a name is enough if only one snippet starts that way |
| `/garnish doctor` | what was loaded, and from where |

If one of the names is unknown or ambiguous, nothing is ticked and it says why.

`/garnish doctor` answers like this:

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

A file that could not be read is listed at the end as `skipped`.

## What is sent

Say you tick `read-only` and send `how does login work?`. Your message goes out as:

```
how does login work?

+ read-only
```

The text of the snippet goes with it as hidden context, after your message, marked as instructions that apply as if you had typed them there.

A slash command gets the text too, but no `+` line: a short notice says what went along.

## Afterwards

The row closes and leaves a dim line with the names you have used:

```
garnish: read-only
```

Those are labels only. A snippet is sent ONCE, never again on its own. Its text stays in the conversation, like anything else you said. To send it again, `/garnish read-only`.

Only your own prompts use up ticks, typed here or through a bridged session. Messages from elsewhere leave them alone.

## When mods are switched off

garnish is a Claude Code mod. With `disableAllHooks`, with `claude --safe-mode`, or under an organisation policy that blocks mods, there is no row and no `/garnish`. Your snippet files are not touched.
