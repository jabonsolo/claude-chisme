# Contributing to chisme

## Developing

From this folder:

```sh
claude plugin validate .
claude plugin test .
```

Each `hooks/<name>.ts(x)` has its tests beside it, in `hooks/<name>.test.ts(x)`. Fixtures shared by several test files live in `hooks/test-kit.tsx`, which the runner does not run.

- `hooks/register.tsx`: loads the settings and the stored choices, then registers each part.
- `hooks/messages.tsx`: your prompts, Claude's replies, notices, command output and turn times.
- `hooks/tools.tsx`: tool calls, their results and runs of them.
- `hooks/typing.tsx`: the held reply text, the typing bubble and the spinner's words.
- `hooks/chat-command.ts`: `/chisme` and its subcommands, and `applyChoice`, the one path a subcommand and the pane both set a choice through.
- `hooks/pane.tsx`: the settings pane, its rows and keys, and a sample chat drawn with the real rows.
- `hooks/system.tsx`: the logo card, the question bubble, the background hint and status pills.
- `hooks/charro.ts`: the charro logo's sombreros and bigotes as pixel art, and how they become coloured glyphs.
- `hooks/origins.ts`: where a user-role message came from, and so where it is drawn.
- `hooks/rows.tsx`: shared row pieces (notification bars, folds, output windows, reply text).
- `hooks/state.ts`: shared types, store keys and the look rows draw with.
- `hooks/hold.ts`: holds a reply's streamed text back until its block ends.
- `hooks/writing.tsx`, `hooks/writing-frames.ts`: the typing bubble's animation and its designs' frames.
- `hooks/settings.ts`: `/config` options and their defaults.
- `hooks/themes.ts`: the themes (each with dark and light colours) and styles, and how they become the look rows draw with.
- `hooks/base.ts`: reads Claude Code's theme and follows its changes, to pick the dark or light colours.
- `hooks/bubbles.tsx`: draws a message in each bubble style.
- `hooks/diagrams.ts`: Mermaid blocks drawn as art, and their colours from the theme.
- `vendor/lovely-mermaid/`: the Mermaid renderer, [lovely-mermaid](https://github.com/xl0/lovely-mermaid) (Apache-2.0), vendored unmodified.
- `hooks/segments.ts`: splits a reply into text, fenced code and tables.
- `hooks/tables.ts`: lays a markdown table out to its bubble's width, as a list where its columns cannot fit.
- `hooks/layout.ts`, `hooks/format.ts`, `hooks/summary.ts`: widths, times, folding and tool-row summaries.
- `hooks/nicknames.ts`: subagent nicknames: a role per agent type, numbered per transcript.
- `hooks/diffstat.ts`: diff chips for compact tool rows.
- `hooks/links.ts`: turns bare URLs into links and cuts long ones to fit.
- `hooks/window.ts`: the text and paging of a call's output window.
- `hooks/stamps.ts`: turn times kept per reply and matched to the end-of-turn line.
- `types/index.d.ts`: the `$.state` contract (the `/chisme` on/off flag, the theme, bubble style, base, typing design, sombrero and bigote, the turn times, the settings pane's highlighted row, the opened folds, where each output window is paged to, how much of a reply is written, and the prompts that came from your phone).
- `.claude-plugin/types/` is written by Claude Code on each load and is not tracked.

A file that reads or writes shared state declares the atoms it uses itself (the same plugin and key name the same value), and a helper that takes `$` from another file is a function declaration: Claude Code's load-time scan follows `$` and state only that way.
