import { mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

export const HOME = '/h'
export const YOURS = `${HOME}/.config/garnish/snippets`
export const PALETTE = `${HOME}/.local/state/huemax/current/palette.env`

export const DEFAULTS = {
  'clarify-intent.md': 'ASK first\n',
  'read-only.md': 'DO NOT change anything',
}

// null is a file that cannot be read, `link:` a symlink to the text
export type Folder = Record<string, string | null>

export type World = {
  submitted: { text: string; context?: readonly string[] }[]
  toasts: string[]
  places: (string | undefined)[]
  commands: { name: string; immediate?: boolean }[]
  writes: { key: string; value: unknown; lasts?: string }[]
  defaults: Folder
  yours: Folder | undefined
  // huemax's palette.env
  palette?: string
  drop?: string
  fails?: boolean
  // a folder that is there and cannot be listed
  locked?: string
  // the key whose next write fails, once
  denies?: string
  // holds each prompt on its way until the test lets it go
  waiting?: (() => void)[]
}

export function world(on: On, given: Partial<World> = {}, env: Record<string, string> = { HOME }): World {
  const w: World = { submitted: [], toasts: [], places: [], commands: [], writes: [], defaults: DEFAULTS, yours: undefined, ...given }
  const userDir = env.XDG_CONFIG_HOME?.startsWith('/') ? `${env.XDG_CONFIG_HOME}/garnish/snippets` : YOURS
  // the defaults folder sits under the plugin's own root, wherever that is
  const folder = (dir: string) =>
    dir === userDir ? w.yours : /^\/(h|x)\//.test(dir) || !dir.endsWith('/snippets') ? undefined : w.defaults

  mock.env(on, env)
  on('fs.exists', (_, e) => ({ value: folder(e.path) !== undefined }))
  on('fs.list', (_, e) => {
    if (e.path === w.locked) {
      return { deny: 'EPERM' }
    }

    return {
      value: Object.entries(folder(e.path) ?? {}).map(([name, text]) => {
        const isLink = text?.startsWith('link:') ?? false

        return { name, kind: isLink ? ('other' as const) : ('file' as const), size: 0, mtimeMs: 0, isLink }
      }),
    }
  })
  on('fs.read', (_, e) => {
    if (e.path.endsWith('/.claude-plugin/plugin.json')) {
      return { value: '{"version":"9.9.9"}' }
    }

    if (e.path === PALETTE && w.palette !== undefined) {
      return { value: w.palette }
    }

    const cut = e.path.lastIndexOf('/')
    const text = folder(e.path.slice(0, cut))?.[e.path.slice(cut + 1)]

    return typeof text === 'string' ? { value: text.replace(/^link:/, '') } : { deny: 'EACCES' }
  })
  on('command.register', (_, e) => {
    w.commands.push({ name: e.name, immediate: e.immediate })

    return { value: { command: e.name } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  on('ui.toast', (_, e) => {
    w.toasts.push(e.text ?? '')
    w.places.push(e.place)

    return { value: undefined }
  })
  on('prompt.submit', async (_, e) => {
    const { waiting } = w

    if (waiting) {
      await new Promise<void>(go => waiting.push(go))
    }

    if (w.fails) {
      throw new Error('beneath')
    }

    if (w.drop !== undefined) {
      return { drop: w.drop }
    }

    w.submitted.push({ text: e.text, context: e.context })

    return { text: e.text, context: e.context }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('prompt.change', (_, e) => ({ text: e.text }))
  on('state.set', (_, e, next) => {
    if (e.key === w.denies) {
      w.denies = undefined

      return { deny: 'broken' }
    }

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

export const end = ($: Engine, reason: string) =>
  $.session.end({ reason, sessionId: 's1', resume: { id: 's1' } } as never)

export const garnish = ($: Engine, args = '') => $.command.run({ command: 'garnish', args } as never)

export const doctor = ($: Engine) => $.command.run({ command: 'garnish-doctor', args: '' } as never)

export const submit = (
  $: Engine,
  text: string,
  kind = 'composer',
  command?: { name: string; args: string },
  turnId?: string,
) => $.prompt.submit({ text, origin: { kind }, command, turnId, wait: false } as never)

export const turnStart = ($: Engine, turnId = 't1', text = '', agentId?: string) =>
  $.turn.start({ text, turnId, agentId } as never)

export const turnEnd = ($: Engine, turnId = 't1', reason = 'answer') =>
  $.turn.complete({ turnId, reason, answer: '', durationMs: 1 } as never)

export const changed = ($: Engine, text: string, kind = 'engine') =>
  // the engine raises it, so the types give a test no call for it
  ($.prompt as unknown as { change: (e: object) => Promise<unknown> }).change({
    text,
    cursor: text.length,
    origin: { kind },
  })

export const until = async (done: () => boolean) => {
  for (let i = 0; i < 500 && !done(); i++) {
    // the types of a test have no timers, the runtime does
    await new Promise<void>(r => (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout(r, 2))
  }
}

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

// what is on the open row; the label line is a Button too
export const labels = async (ui: Band) => (await ui.findAll({ type: 'Button' })).filter(b => b.props.key !== 'used').map(b => b.props.label)
