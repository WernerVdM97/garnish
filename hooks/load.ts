// The snippet folders, and the doctor's report on them.
import type { EngineInterface } from 'claude-code'

import { badName, doctorReport, merge } from './lib'
import type { Entry, Folder, Found, Skipped } from './lib'

export type Loaded = { entries: Entry[]; folders: Folder[]; skipped: Skipped[] }

export const why = (error: unknown) => (error instanceof Error ? error.message : String(error))

async function readFolder($: EngineInterface, folder: Folder, skipped: Skipped[]): Promise<Found[]> {
  const found: Found[] = []

  try {
    folder.isThere = await $.fs.exists(folder.path)

    if (!folder.isThere) {
      return found
    }

    for (const file of await $.fs.list(folder.path)) {
      const isFile = file.kind === 'file' || (file.kind === 'other' && file.isLink)

      if (!isFile || file.name.startsWith('.') || !file.name.endsWith('.md')) {
        continue
      }

      const path = `${folder.path}/${file.name}`
      const name = file.name.slice(0, -3)
      const bad = badName(name)

      if (bad !== undefined) {
        skipped.push({ path, why: bad })
        continue
      }

      try {
        const text = (await $.fs.read(path)).trim()
        found.push({ name, text, path })
      } catch (error) {
        skipped.push({ path, why: why(error) })
      }
    }
  } catch (error) {
    skipped.push({ path: folder.path, why: why(error) })
  }

  return found
}

async function userFolder($: EngineInterface): Promise<string | undefined> {
  const xdg = await $.env.get('XDG_CONFIG_HOME')

  if (xdg?.startsWith('/')) {
    return `${xdg}/garnish/snippets`
  }

  const home = await $.env.get('HOME')

  return home ? `${home}/.config/garnish/snippets` : undefined
}

export async function readSnippets($: EngineInterface): Promise<Loaded> {
  const skipped: Skipped[] = []
  const shipped: Folder = { label: 'defaults', path: `${$.plugin.root}/snippets`, isThere: false }
  const defaults = await readFolder($, shipped, skipped)

  let yours: Found[] = []
  const own: Folder = { label: 'yours', path: 'HOME is not set', isThere: false }

  try {
    const path = await userFolder($)

    if (path !== undefined) {
      own.path = path
      yours = await readFolder($, own, skipped)
    }
  } catch (error) {
    skipped.push({ path: 'your folder', why: why(error) })
  }

  return { entries: merge(defaults, yours), folders: [shipped, own], skipped }
}

export async function doctor($: EngineInterface, loaded: Loaded): Promise<string> {
  let version = 'unknown'

  try {
    const manifest = await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)
    version = String(JSON.parse(manifest).version)
  } catch {
    // the report still stands without it
  }

  return doctorReport(version, loaded.folders, loaded.entries, loaded.skipped)
}
