export type ChatBubblesIsOff = boolean

declare module 'claude-code' {
  interface PluginState {
    'chat-bubbles': { isOff: ChatBubblesIsOff }
  }
}
