export type ChatBubblesIsOff = boolean
/** A reply's last text row id → [turn end, turn length], in ms. */
export type ChatBubblesStamps = Record<string, [number, number]>

declare module 'claude-code' {
  interface PluginState {
    'chat-bubbles': {
      isOff: ChatBubblesIsOff
      stamps: ChatBubblesStamps
      /** Folded rows opened with a click, by row id. */
      opened: string[]
      /** Where each opened output window is scrolled to, by window key. */
      scrolled: Record<string, number>
      /** The theme rows are drawn in (/chat theme), seeded from the store. */
      theme: string
      /** The bubble style (/chat style), or auto for the theme's own. */
      style: string
    }
  }
}
