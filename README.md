# chisme

A Claude Code mod that draws the terminal transcript as a messenger-style chat (chisme: Mexican Spanish for gossip).

It draws in the terminal only: the desktop, VS Code and mobile apps show the session as usual.

![A prompt bubble and Claude's reply, with highlighted code and a fitted table](docs/chat.png)

| A file change, its diff opened | The typing bubble |
| --- | --- |
| ![A diff chip opened under a prompt](docs/diff.png) | ![The typing bubble while Claude writes](docs/typing.png) |

| A Mermaid block drawn as its diagram |
| --- |
| ![A reply with a CI pipeline flowchart drawn in box-drawing characters](docs/mermaid.png) |

| The settings pane, on a light base |
| --- |
| ![The /chisme settings pane beside the transcript, with a sample prompt and reply in light colours](docs/pane-light.png) |

## What it does

- Every bubble carries its label in its top border, card style, right after the corner: avatar and name in the speaker's colour, bold, then the border (`╭✻ Claude ───╮`). A name too long for the bubble is cut with `…`. The two columns beside the bubble stay blank.
- Each bubble sits raised: a one-cell edge below it and on its outer side (left for Claude and agents, right for your own bubbles when they sit right), in the bubble's own fill.
- Your prompts: right-aligned bubbles labelled **You** with a `◉` avatar.
- Claude's replies: left-aligned bubbles labelled **Claude** with a `✻` avatar. A block Claude Code shows as a summary (the text between two tool calls, cut short) is a bubble too. A reply split by tool calls draws one bubble per part; only the first carries the label; the others have a plain top border.
- Code blocks in replies: syntax highlighted on their own background, with line numbers.
- Mermaid blocks in replies and command output: drawn as the diagram in box-drawing characters, frames in Claude's colour and lines in the notices', on the code background (flowchart, state, class, ER, sequence, pie, mindmap, timeline, gitGraph). One the renderer cannot draw, or wider than the bubble, stays a code block.
- Tables in replies: laid out to fit the bubble, cells wrapped; where the columns cannot fit, each row draws as a short list instead.
- Links in replies and command output: a bare URL is drawn as a link to itself. One over 60 characters (or too long for a line of the bubble) is cut in the middle, scheme dropped, keeping the host and the end (`gitlab.com/…merge_requests/760`); the link still opens the whole URL, and nothing wraps it into pieces. In a terminal that drops clickable links (herdr), URLs are drawn whole instead, since Claude Code would print the whole URL after a cut label anyway; `FORCE_HYPERLINK` overrides this (`1` cuts, `0` keeps whole).
- Teammates: a message from another agent or session draws as a `◆` bubble under the agent's name.
- Where a message came from: one sent from your phone (Remote Control), Slack or a plugin as you is your bubble, labelled `You · remote` and the like; one from another session, a channel, a coordinator or a plugin is a left bubble under its sender's name; a scheduled prompt is a `↻ scheduled` notification. Claude Code draws a phone prompt's row as typed here, so the mod remembers the text of prompts that arrive over Remote Control and labels the row that matches; the same text typed here later is labelled remote too.
- Tool calls and subagent runs: once finished they draw nothing, and their output is hidden; the chat shows only the conversation. Running calls keep the normal row, and ctrl+o shows everything. A failed or interrupted call, and a run of calls with a failed or denied one (or with other rows in it), fold into one notification line behind a teal bar, with what failed or wasn't run in amber (`› Read · Bash · 1 not run or failed`); a click opens it (`⌄`) and closes it again. Opened, a run lists its calls one per line (`› ✓ Bash · npm test`, `✗` failed, `⊘` interrupted), and a click on a call (or on a single failed call's line) opens a small framed window, 10 lines tall: the command highlighted as shell, then the output. A Read shows the file highlighted by its type, from the line it started at; Bash output stays plain. A transcript row can't scroll, so `▲` `▼` under the window page through a longer output. With **Tool calls** set to `compact`, each finished call is one dim line instead (`⚙ Bash · npm test`, `⚙ Read ×3 · Grep` for a folded run), and a subagent run is a `◆` bubble.
- Subagent hand-backs (the message a finished subagent sends back to Claude) draw nothing; ctrl+o shows them.
- File changes: a finished Edit, Write or NotebookEdit folds into its diff chip behind a teal bar (`› ✎ …/hooks/register.tsx +12 −4`, `+40 new` for a new file); a click opens the diff, added lines green and removed ones red.
- Notifications: a background task's notice and a slash command's output draw on the left, in line with the bubbles, behind a slate grey bar (`▌ Background command completed`). A notice is one line: what ran, then how it ended, dim, or amber for a non-zero exit or a failed task. A command's output keeps its markdown, and its code blocks are highlighted and numbered like Claude's. A failed command keeps the normal row.
- AskUserQuestion: a small Claude bubble above Claude Code's own question dialog (`A question for you, below:`); the questions and choices stay Claude Code's.
- The welcome logo sits in a Claude card, its name in the top border.
- The run-in-background hint under a running call, and the status lines under the logo, draw as small filled pills.
- Long messages fold after 15 lines, with `… +N lines (ctrl+o to see all)`.
- While Claude writes a reply, an animated typing bubble stands in for the spinner (`/chisme writing` lists the designs: dots, shimmer, quill, ghost, plain; a click on the bubble moves to the next). The reply's text is held back and drawn straight into its bubble once the block is done, never streamed raw first. It is held only while every surface showing the session is a terminal: with an app attached (desktop, VS Code, a phone) replies stream as usual. A reply cut off mid-block (an interrupt, a failed request) keeps the text written so far. Otherwise the spinner reads "Claude is typing…" or "Claude is working…" (each theme has its own words).
- Turn times: a turn's end time and length sit in the bottom-right corner of its last Claude bubble (`╰── 1:50 PM · 11s ─╯`), and the end-of-turn line goes. The times are kept with the conversation, so a resume brings them back. A turn with no time recorded (from before the mod loaded, or one ended by a reload of the mod) keeps a dim line under the bubble with its length, such as `16s`.

ctrl+o (the full transcript) always shows Claude Code's own rows, unchanged. The mod changes what is drawn, and when a reply's text appears in the terminal: what the model reads and what the transcript stores stay the same, and it uses no tokens.

## Command

- `/chisme`: open the settings pane, docked beside the transcript. One row per choice: **Chat** (on or off), **Theme**, **Style**, **Base** and **Typing**, each `‹ value ›`, `auto` shown with what it resolved to. Below the rows, a sample prompt and reply are drawn with the real bubbles in the look you have picked. ↑ ↓ move the highlight, ← → (or Enter, space) change the value and wrap round, Esc or `q` close. A click on a row highlights it, on `‹` or `›` changes its value, on the last line closes the pane. A change applies at once, the same as the matching subcommand below, and is kept across sessions.
- `/chisme help`: print the usage.
- `/chisme on`, `/chisme off`, `/chisme toggle`: set the chat view, or flip it.
- `/chisme theme`: list the themes, the current one marked.
- `/chisme theme <name>`: switch to a theme; `next` cycles, `random` picks another.
- `/chisme style`: list the bubble styles, the current one marked.
- `/chisme style <name>`: switch the bubble style; `auto` follows the theme, `next` cycles, `random` picks another.
- `/chisme base`: show the base (the terminal background the colours are tuned for) and what `auto` resolved to.
- `/chisme base <auto|dark|light>`: `auto` (the default) follows Claude Code's own theme; `dark` or `light` holds it. Kept across sessions.
- `/chisme writing`: list the typing bubble designs, the current one marked.
- `/chisme writing <name>`: switch the design (`dots`, `shimmer`, `quill`, `ghost`, or `plain` for the spinner line with time and tokens); `next` cycles. Kept across sessions.
- Anything else prints the usage.

## Themes

A theme sets the bubbles' colours, fills, avatars and names, the border style, whether bubbles sit raised, the code, notice, tool, warning and diff colours, the spinner's words, and a bubble style of its own. Layout settings (side, width, folding, tool rows) stay as `/config` has them. The chosen theme is kept across sessions; rows redraw in it at once.

![The same reply in six themes: classic, neon, sakura, frost, phosphor and irc](docs/theme-grid.png)

| Theme | Look | Style |
| --- | --- | --- |
| `classic` | The `/config` colours (default) | card |
| `neon` | Synthwave pink and cyan, bold borders | shadow |
| `phosphor` | Green CRT, `you@tty`, amber errors | bar |
| `sakura` | Cherry blossom pinks and lilac | pill |
| `frost` | Arctic blues and aurora violet | tail |
| `ember` | Campfire oranges | pill |
| `noir` | Black and white, double frames, one red | shadow |
| `irc` | No fills, `+--+` frames, `<nick>`s with modes | log |

## Light and dark

Every theme has a set of colours for a dark terminal and one for a light terminal; glyphs, names, borders, bubble style and spinner words are the same in both. By default the mod follows Claude Code's own theme (`/config`, Theme): `light`, `light-daltonized` and `light-ansi` draw the light colours, any other draws the dark ones, and a change of theme redraws at once. If the theme can't be read, the mod draws for dark and shows a toast. `/chisme base dark` or `light` overrides that.

| Theme | Light colours |
| --- | --- |
| `classic` | Pale blue, peach and lilac fills |
| `neon` | Deep magenta and teal on pale fills |
| `phosphor` | Brown and amber ink on paper |
| `sakura` | Pale pink fills, dark rose text |
| `frost` | Pale blue fills, deep blue text |
| `ember` | Pale peach fills, dark orange text |
| `noir` | Black ink on white and pale grey |
| `irc` | No fills, darker nick colours |

Text colours keep a contrast of 4.5 or more against their fill (or the terminal's own background, assumed `#1e1e1e` dark and `#ffffff` light), borders and bars 3 or more.

## Bubble styles

The shape a message is drawn in, apart from its colours. `/chisme style auto` (the default) uses the theme's own; any other choice holds across themes and sessions.

- **card:** bordered, the name in the top border, a raised edge in the fill.
- **tail:** bordered speech bubble with a `◤` / `◥` tail under the speaker's corner.
- **pill:** no border; a filled block with half-block caps for rounded ends, the name on its first line.
- **bar:** Slack style; a bar in the speaker's colour, a bold name line, the text, no box.
- **shadow:** bordered window with a `░` drop shadow down and right.
- **log:** IRC style; the name, then the text on the same line, everyone on the left, no gaps.

Themes and styles live in `hooks/themes.ts`: add a theme to `PALETTES` and it shows in the list. The shapes are drawn in `hooks/bubbles.tsx`.

Outside fullscreen mode, rows already printed may keep their old look; new rows follow the setting.

## Settings

In `/config`, under chisme:

| Setting | Default |
| --- | --- |
| Your side | `right` |
| Tool calls (`hidden` or `compact`) | `hidden` |
| Chat width (0 = whole terminal) | `0` |
| Fold long messages (0 = never) | `15` |
| Border colors: you / Claude / agents | `suggestion` / `claude` / `permission` |
| Fills: you / Claude / agents | `#1f2d3d` / `#2b2420` / `#2a2438` |
| Code block background | `#3a3f4b` |
| Notification color | `#7a8494` |
| Tool run color | `#4fa3a5` |

Colors take hex or a Claude Code theme color name. The defaults are tuned for a dark terminal; on a light base, classic swaps any fill or color you left at its default for a light one, and a value you set stays as set.

## chisme and claude-chat-bubbles

[angeldelbiondo/claude-chat-bubbles](https://github.com/angeldelbiondo/claude-chat-bubbles) is a separate mod with a similar idea; chisme was called chat-bubbles before, so the names can mix up.

- **claude-chat-bubbles:** a fork of Theme Studio: 441 themes and a theme studio, your bubble in a colour opposite the theme's accent, `/bubbles`, the terminal and the desktop app's Code tab.
- **chisme:** terminal only: 8 themes, each with a dark and a light palette, bubble styles, a typing bubble, folded tool calls and diff chips, turn times, `/chisme` and its settings pane.

Both redraw the same rows: run one at a time.

## Installing

```sh
claude plugin marketplace add jabonsolo/claude-chisme
claude plugin install chisme@jabonsolo-mods
```

Then restart Claude Code. `/chisme off` turns it off for the session; uninstall it from `/plugin`.

Mods run with your permissions, outside any sandbox: read the code before you install it. An organization that allows only managed mods blocks it.

To run it from a copy of this folder instead, start Claude Code with `claude --plugin-dir <folder>`, or list the folder in `CLAUDE_CODE_PLUGIN_DIRS`. Running sessions pick up edits to the folder when a turn ends.

## Developing

From this folder:

```sh
claude plugin validate .
claude plugin test .
```

- `hooks/register.tsx`: loads the settings and the stored choices, then registers each part.
- `hooks/messages.tsx`: your prompts, Claude's replies, notices, command output and turn times.
- `hooks/tools.tsx`: tool calls, their results and runs of them.
- `hooks/typing.tsx`: the held reply text, the typing bubble and the spinner's words.
- `hooks/chat-command.ts`: `/chisme` and its subcommands, and `applyChoice`, the one path a subcommand and the pane both set a choice through.
- `hooks/pane.tsx`: the settings pane, its rows, keys and sample.
- `hooks/system.tsx`: the logo card, the question bubble, the background hint and status pills.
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
- `hooks/diffstat.ts`: diff chips for compact tool rows.
- `hooks/links.ts`: turns bare URLs into links and cuts long ones to fit.
- `hooks/window.ts`: the text and paging of a call's output window.
- `hooks/stamps.ts`: turn times kept per reply and matched to the end-of-turn line.
- `types/index.d.ts`: the `$.state` contract (the `/chisme` on/off flag, the theme, bubble style, base and typing design, the turn times, the settings pane's highlighted row, the opened folds, where each output window is paged to, how much of a reply is written, and the prompts that came from your phone).
- `.claude-plugin/types/` is written by Claude Code on each load and is not tracked.

A file that reads or writes shared state declares the atoms it uses itself (the same plugin and key name the same value), and a helper that takes `$` from another file is a function declaration: Claude Code's load-time scan follows `$` and state only that way.
