<div align="center">

<h1>🥒<br>garnish</h1>

**Tick-box prompt snippets for Claude Code.**

The two sentences you keep typing, one keypress away.<br>
Season to taste.

<img alt="Claude Code 2.1.333 or later" src="https://img.shields.io/badge/claude%20code-2.1.333%2B-89b4fa?style=flat-square&labelColor=1e1e2e">
<img alt="No dependencies" src="https://img.shields.io/badge/dependencies-none-a6e3a1?style=flat-square&labelColor=1e1e2e">
<img alt="Runs on macOS and Linux" src="https://img.shields.io/badge/runs%20on-macOS%20%C2%B7%20Linux-cba6f7?style=flat-square&labelColor=1e1e2e">
<a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-fab387?style=flat-square&labelColor=1e1e2e"></a>

[Install](#install) · [Use](#use) · [Your own snippets](#your-own-snippets) · [Works with](#works-with) · [Docs](#docs)

<img src="docs/assets/hero.png" alt="The same Claude Code session twice: first with tree-building ticked in a row of four snippets above the prompt, then after sending, with +garnish tree-building under the message and a green garnish label above an empty prompt" width="100%">

<sub>Tick, type, send. The ticked text goes along once.</sub>

</div>

## Why

You type the same two sentences again and again, but only in CERTAIN SITUATIONS. Always-on rules belong in `CLAUDE.md`. Situational ones are garnish.

<table>
<tr>
<td width="33%" valign="top">

### ☑️ Tick, don't type

One digit from an empty prompt. The text rides along with your next message.

</td>
<td width="33%" valign="top">

### 🍋 Pick per dish

Snippets that contradict each other can sit side by side. You pick what suits this one.

</td>
<td width="33%" valign="top">

### 🧂 Your own recipes

One Markdown file is one snippet. Drop it in a folder and it is on the row.

</td>
</tr>
</table>

## Install

One line, from a terminal:

```sh
claude plugin install garnish --marketplace WernerVdM97/garnish
```

Or inside Claude Code:

```
/plugin install garnish --marketplace WernerVdM97/garnish
```

Then start a new session. Needs Claude Code 2.1.333 or newer.

| | |
| --- | --- |
| Update | `claude plugin update garnish@garnish`, then a new session or `/reload-plugins` |
| Uninstall | `claude plugin uninstall garnish@garnish` |

Your snippets stay where they are.

## Use

The row sits above the prompt when a session starts. Tick, write your message, send.

| | |
| --- | --- |
| <kbd>1</kbd> to <kbd>9</kbd> | tick or untick, from an empty prompt |
| click | the same |
| `/garnish` | open or close the row |
| `/garnish read tree` | tick by the start of a name |
| `/garnish-doctor` | what was loaded, and from where |

Message already half written? Your draft stays:

| | |
| --- | --- |
| click `garnish 🥒` above the prompt | open the row again |
| <kbd>Ctrl</kbd> <kbd>s</kbd>, then `/garnish read` | put the draft aside, tick, and it comes back by itself |
| `+garnish read-only` as the last line | send it along without the row |

Four snippets come in the box:

| | |
| --- | --- |
| `clarify-intent` | investigate and ask before doing anything |
| `read-only` | look, do not touch |
| `tree-building` | top down, at least three options at each decision |
| `work-autonomously` | ask it all upfront, then carry on alone |

The keys, what is sent and what happens afterwards: [docs/usage.md](docs/usage.md).

## Your own snippets

The file name is the label, the content is the text:

```sh
mkdir -p ~/.config/garnish/snippets
echo 'DO NOT add a dependency without asking me first.' > ~/.config/garnish/snippets/no-new-deps.md
```

Then `/garnish no-new` reads it in and ticks it. A file with the same name as a default replaces it, and an empty one hides it. More, with examples: [docs/snippets.md](docs/snippets.md).

## Works with

The rest of the kitchen. None of them is needed.

| | |
| --- | --- |
| 🧢 [nocap](https://github.com/WernerVdM97/nocap) | the Claude Code statusline |
| 👾 [swarmdeck](https://github.com/WernerVdM97/swarmdeck) | the dashboard for all your agents |
| 👁️ [lidless](https://github.com/WernerVdM97/lidless) | every git repo on one wall, and what was never pushed |
| 💍 [tmux-onebar](https://github.com/WernerVdM97/tmux-onebar) | a tmux bar that hosts your other tools |
| 🎨 [hue-maxxing](https://github.com/WernerVdM97/hue-maxxing) | one theme for all your tools; `huemax set nord` and garnish follows |
| 🐉 [over9k](https://github.com/WernerVdM97/over9k) | the statusline for [pi](https://pi.dev) |

## Docs

| | |
| --- | --- |
| [Usage](docs/usage.md) | keys, the command, what is sent, when mods are off |
| [Snippets](docs/snippets.md) | writing your own |

## Credit

The idea comes from the [prompt-snippets](https://github.com/amosblomqvist/pi-config/tree/main/extensions/prompt-snippets) extension in [pi-config](https://github.com/amosblomqvist/pi-config) by Eero Alvar. If you use [pi](https://pi.dev), use that one. No code is shared.

## Licence

[MIT](LICENSE)
