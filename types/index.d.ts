export type ChatBubblesIsOff = boolean
/** A reply's last text row id → [turn end, turn length], in ms. */
export type ChatBubblesStamps = Record<string, [number, number]>

declare module 'claude-code' {
  interface PluginState {
    'chisme': {
      isOff: ChatBubblesIsOff
      stamps: ChatBubblesStamps
      /** Folded rows opened with a click, by row id. */
      opened: string[]
      /** Where each opened output window is scrolled to, by window key. */
      scrolled: Record<string, number>
      /** The theme rows are drawn in (/chisme theme), seeded from the store. */
      theme: string
      /** The bubble style (/chisme style), or auto for the theme's own. */
      style: string
      /** The base colours are tuned for (/chisme base): auto, dark or light; seeded from the store. */
      base: string
      /** The base Claude Code's own theme gives, read at start and on a theme change. */
      detectedBase: 'dark' | 'light'
      /** The typing bubble's design (/chisme writing), seeded from the store. */
      writing: string
      /** The welcome logo's hat (/chisme sombrero), seeded from the store; hooks/charro.ts Sombrero. */
      sombrero: 'bordado' | 'clásico' | 'alto' | 'ancho' | 'ninguno'
      /** The welcome logo's moustache (/chisme bigote), seeded from the store; hooks/charro.ts Bigote. */
      bigote: 'zapata' | 'fino' | 'caído' | 'manubrio' | 'brocha' | 'ninguno'
      /** The settings pane's highlighted row. */
      paneRow: number
      /** Characters of the reply written so far, while its text is held back. */
      written: number
      /** Prompts that came over the Remote Control bridge, newest last, to label their rows. */
      remote: string[]
      /** Subagent hand-back reports, whitespace collapsed, newest last, to hide their rows. */
      handbacks: string[]
      /** Keys of your own prompts, newest last, to tell their rows apart after a resume. */
      ownPrompts: string[]
      /** Subagent nicknames by the id of the call that started each, in order given. */
      agents: Record<string, string>
    }
  }
}
