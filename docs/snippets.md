# Snippets

One Markdown file is one snippet. Yours live in `~/.config/garnish/snippets/`, or `$XDG_CONFIG_HOME/garnish/snippets/` when that variable holds an absolute path.

## The rules

- The file name, without `.md`, is the label. The content is the text.
- A file with the same name as a default replaces it.
- An empty file hides the snippet of that name.
- Symlinked files work, so snippets can live in your dotfiles.
- Other files, hidden files and subfolders are ignored.
- A name has no spaces, commas or control characters, and `doctor` is taken by the command. Such a file gets no box, and `/garnish doctor` lists it as skipped.
- The row is sorted by name, and the first nine get the digits.
- `/garnish` reads the folders again, so an edit does not need a new session. It also closes an open row: run it twice, or use `/garnish NAME`.

## Examples

`tests-first.md`:

```markdown
This is a bug fix. Write a test that FAILS first, show me the failure, then fix it.
```

`small-diff.md`:

```markdown
A colleague reviews this by hand. Keep the diff SMALL: no renames, no reformatting, nothing I did not ask for.
```

`explain-first.md`:

```markdown
I am new to this part of the code. Explain how it works today, with file paths, before you suggest a change.
```

To hide a default you never use:

```sh
: > ~/.config/garnish/snippets/tree-building.md
```

## Tips

- Say when it applies. "This is a bug fix" helps Claude weigh the rest.
- Use CAPS for what REALLY matters, and only for that.
- One situation per snippet. Two ticks beat one snippet that does both.
- Keep names short. They have to fit on the row and you may type them after `/garnish`.
- If it applies every time, it is not garnish. Put it in `CLAUDE.md`.
