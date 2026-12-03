export type ChatBubblesIsOff = boolean
/** A reply's last text row id → [turn end, turn length], in ms. */
export type ChatBubblesStamps = Record<string, [number, number]>

declare module 'claude-code' {
  interface PluginState {
    'chat-bubbles': { isOff: ChatBubblesIsOff; stamps: ChatBubblesStamps }
  }
}
