import { mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

export const HOME = '/h'
export const YOURS = `${HOME}/.config/garnish/snippets`

export const DEFAULTS = {
  'clarify-intent.md': 'ASK first\n',
  'read-only.md': 'DO NOT change anything',
}

// null is a file that cannot be read, `link:` a symlink to the text
export type Folder = Record<string, string | null>

export type World = {
  submitted: { text: string; context?: readonly string[] }[]
  toasts: string[]
  writes: { key: string; value: unknown; lasts?: string }[]
  defaults: Folder
  yours: Folder | undefined
  drop?: string
}

export function world(on: On, given: Partial<World> = {}, env: Record<string, string> = { HOME }): World {
  const w: World = { submitted: [], toasts: [], writes: [], defaults: DEFAULTS, yours: undefined, ...given }
  const userDir = env.XDG_CONFIG_HOME?.startsWith('/') ? `${env.XDG_CONFIG_HOME}/garnish/snippets` : YOURS
  // the defaults folder sits under the plugin's own root, wherever that is
  const folder = (dir: string) =>
    dir === userDir ? w.yours : /^\/(h|x)\//.test(dir) || !dir.endsWith('/snippets') ? undefined : w.defaults

  mock.env(on, env)
  on('fs.exists', (_, e) => ({ value: folder(e.path) !== undefined }))
  on('fs.list', (_, e) => ({
    value: Object.entries(folder(e.path) ?? {}).map(([name, text]) => {
      const isLink = text?.startsWith('link:') ?? false

      return { name, kind: isLink ? ('other' as const) : ('file' as const), size: 0, mtimeMs: 0, isLink }
    }),
  }))
  on('fs.read', (_, e) => {
    if (e.path.endsWith('/.claude-plugin/plugin.json')) {
      return { value: '{"version":"9.9.9"}' }
    }

    const cut = e.path.lastIndexOf('/')
    const text = folder(e.path.slice(0, cut))?.[e.path.slice(cut + 1)]

    return typeof text === 'string' ? { value: text.replace(/^link:/, '') } : { deny: 'EACCES' }
  })
  on('command.register', () => ({ value: { command: 'garnish' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('classic.SessionStart', () => ({}))
  on('ui.toast', (_, e) => {
    w.toasts.push(e.text ?? '')

    return { value: undefined }
  })
  on('prompt.submit', (_, e) => {
    if (w.drop !== undefined) {
      return { drop: w.drop }
    }

    w.submitted.push({ text: e.text, context: e.context })

    return { text: e.text, context: e.context }
  })
  on('state.set', (_, e, next) => {
    w.writes.push({ key: e.key, value: e.value, lasts: e.lasts })

    return next(e)
  })
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  return w
}

export const start = ($: Engine) => $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

export const garnish = ($: Engine, args = '') => $.command.run({ command: 'garnish', args } as never)

export const submit = ($: Engine, text: string, kind = 'composer', command?: { name: string; args: string }) =>
  $.prompt.submit({ text, origin: { kind }, command, wait: false } as never)

export const band = ($: Engine, props: { bodyColumns?: number; hasSurvey?: boolean } = {}) =>
  $.ui.mount({
    plugin: 'garnish',
    surface: 'terminal',
    component: 'AbovePrompt',
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking: false,
      maxRows: 20,
      bodyColumns: 80,
      scroll: { offset: 0, bodyRows: 20 },
      view: {},
      ...props,
    },
  })

export type Band = Awaited<ReturnType<typeof band>>

export const labels = async (ui: Band) => (await ui.findAll({ type: 'Button' })).map(b => b.props.label)
