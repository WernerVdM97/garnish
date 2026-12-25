export type GarnishSnippet = { name: string; text: string }

declare module 'claude-code' {
  interface PluginState {
    garnish: {
      isOpen: boolean
      isExpanded: boolean
      ticked: string[]
      used: string[]
      isWorking: boolean
    }
  }
}
