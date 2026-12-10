# chisme

A Claude Code mod that draws the terminal transcript as a messenger-style chat (chisme: Mexican Spanish for gossip).

Long sessions read like a conversation: your prompts and Claude's replies are bubbles, finished tool calls fold out of the way, and diffs, code, tables and diagrams are drawn inside the reply.

![A turn playing out: the prompt typed into a bubble, the typing bubble, a file edit folded into a diff chip, then Claude's reply with highlighted TypeScript, a Mermaid flowchart and a table](docs/turn.gif)

| A file change, its diff opened | The typing bubble |
| --- | --- |
| ![A diff chip opened under a prompt](docs/diff-chip.png) | ![The typing bubble while Claude writes](docs/typing.png) |
| **A Mermaid block drawn as its diagram** | **The settings pane, on a light base** |
| ![A reply with a CI pipeline flowchart drawn in box-drawing characters](docs/mermaid.png) | ![The /chisme settings pane beside the transcript, with a sample chat in light colours: logo, prompt, diff chip, a subagent notice, typing bubble, and a reply with code and a table](docs/pane-turn-light.png) |

## Installing

```sh
claude plugin marketplace add jabonsolo/claude-chisme
claude plugin install chisme@jabonsolo-mods
```

Then restart Claude Code, and run `/chisme` to pick a theme. It works in Claude Code's default renderer; for clicks (opening diffs and folded calls) switch to fullscreen with `/tui fullscreen`. Tested on Claude Code 2.1.340, macOS.

`/chisme off` turns it off for the session; uninstall it from `/plugin`.

Mods run with your permissions, outside any sandbox: read the code before you install it. An organization that allows only managed mods blocks it.

To run it from a copy of this folder instead, start Claude Code with `claude --plugin-dir <folder>`, or list the folder in `CLAUDE_CODE_PLUGIN_DIRS`. Running sessions pick up edits to the folder when a turn ends.

## Highlights

- Your prompts on the right, Claude's replies on the left, each in a bubble with its name; messages from teammates, your phone or Slack say where they came from.
- Finished tool calls fold away; a failed one folds into a single line you can open. ctrl+o still shows everything.
- File edits become a diff chip (`› ✎ …/hooks/register.tsx +12 −4`); a click opens the diff.
- Code highlighted with line numbers, tables fitted to the bubble, Mermaid blocks drawn as diagrams.
- Replies arrive like messages: an animated typing bubble while Claude writes, then the whole reply in its bubble, never raw text streaming first. Each turn's time sits in the corner of its last bubble.
- The welcome logo dresses Claude as a charro: sombrero and bigote, each picked in the `/chisme` pane (or none).
- 8 themes, each with dark and light colours, and 6 bubble styles, switched from the `/chisme` pane.

![Claude dressed as a charro in the welcome card: sombrero bordado with a tricolour band and a zapata bigote](docs/charro.png)

<details>
<summary>Everything it draws, in detail</summary>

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
- Tool calls and subagent runs: once finished they draw nothing, and their output is hidden; the chat shows only the conversation. Running calls keep the normal row, and ctrl+o shows everything. A failed or interrupted call, and a run of calls with a failed or denied one (or with other rows in it), fold into one notification line on a thin teal bar (`▎`) over a tinted fill, with what failed or wasn't run in amber (`› ⚙ Read · Bash · 1 not run or failed`); a click opens it (`⌄`) and closes it again. Opened, a run lists its calls one per line (`› ✓ Bash · npm test`, `✗` failed, `⊘` interrupted), and a click on a call (or on a single failed call's line) opens a small framed window, 10 lines tall: the command highlighted as shell, then the output. A Read shows the file highlighted by its type, from the line it started at; Bash output stays plain. A transcript row can't scroll, so `▲` `▼` under the window page through a longer output. With **Tool calls** set to `compact`, each finished call is one dim line instead (`⚙ Bash · npm test`), and a folded run keeps its icon (`› ⚙ Read ×2 · Grep`), and a subagent run is a `◆` bubble under a nickname by role, numbered per type (`◆ The Snoop · Explore`, `◆ The Snoop 2 · Explore`).
- Subagent hand-backs (the message a finished subagent sends back to Claude) draw nothing; ctrl+o shows them.
- File changes: a finished Edit, Write or NotebookEdit folds into its diff chip on a thin teal bar over a tinted fill (`› ✎ …/hooks/register.tsx +12 −4`, `+40 new` for a new file); a click opens the diff, added lines green and removed ones red.
- Notifications: a background task's notice and a slash command's output draw on the left, in line with the bubbles, on a thin slate grey bar (`▎`) over a tinted fill (`▎ Background command completed`). A notice is one line: what ran, then how it ended (a subagent's notice starts with the agent's avatar and names its nickname: `◆ The Snoop · Answer 2+2 finished`), dim, or amber for a non-zero exit or a failed task. A command's output keeps its markdown, and its code blocks are highlighted and numbered like Claude's. A failed command keeps the normal row.
- AskUserQuestion: a small Claude bubble above Claude Code's own question dialog (`A question for you, below:`); the questions and choices stay Claude Code's.
- The welcome logo sits in a Claude bubble, drawn in the bubble style (a log keeps the bordered card). Claude wears the sombrero and bigote picked with `/chisme`, and is plain with both `ninguno`.
- The run-in-background hint under a running call, and the status lines under the logo, draw as small filled pills.
- Long messages fold after 15 lines, with `… +N lines (ctrl+o to see all)`.
- While Claude writes a reply, an animated typing bubble stands in for the spinner (`/chisme writing` lists the designs: dots, shimmer, quill, ghost, plain; a click on the bubble moves to the next). The reply's text is held back and drawn straight into its bubble once the block is done, never streamed raw first. It is held only while every surface showing the session is a terminal: with an app attached (desktop, VS Code, a phone) replies stream as usual. A reply cut off mid-block (an interrupt, a failed request) keeps the text written so far. Otherwise the spinner reads "Claude is typing…" or "Claude is working…" (each theme has its own words).
- Turn times: a turn's end time and length sit in the bottom-right corner of its last Claude bubble (`╰── 1:50 PM · 11s ─╯`), and the end-of-turn line goes. The times are kept with the conversation, so a resume brings them back. A turn with no time recorded (from before the mod loaded, or one ended by a reload of the mod) keeps a dim line under the bubble with its length, such as `16s`.

ctrl+o (the full transcript) always shows Claude Code's own rows, unchanged. The mod changes what is drawn, and when a reply's text appears in the terminal: what the model reads and what the transcript stores stay the same, and it uses no tokens.

</details>

## What it touches

`claude plugin validate` lists what the mod calls; in short:

- No network calls, no processes and no file writes.
- Reads Claude Code's theme setting, to pick dark or light colours, and the `TERM_PROGRAM` and `FORCE_HYPERLINK` variables, to decide how links are drawn.
- Saves your choices (theme, bubble style, base, typing design) in the plugin store, and keeps turn times with the conversation so a resume brings them back.
- Registers `/chisme`, opens its settings pane and shows toasts.

It changes only what the terminal draws: what the model reads and what the transcript stores stay the same, and it uses no tokens.

## Limitations

- Terminal only: the desktop, VS Code and mobile apps show the session as usual.
- Clicks need Claude Code's fullscreen renderer (`/tui fullscreen`; the classic one is the default). In the classic one everything is drawn the same, but a diff chip or a folded call can't be opened (ctrl+o still shows them), the settings pane opens under the transcript instead of beside it and works with the keys, and rows already printed may keep their old look after a change.
- Run one mod that redraws the transcript at a time: two of them draw over the same rows.

## Command

- `/chisme`: open the settings pane, docked beside the transcript (under it in the classic renderer). One row per choice: **Chat** (on or off), **Theme**, **Style**, **Base**, **Typing**, **Sombrero** and **Bigote**, each `‹ value ›`, `auto` shown with what it resolved to. Below the rows, a sample chat is drawn with the real rows in the look you have picked, in a turn's order: the logo, a prompt, a diff chip (with **Tool calls** set to `compact`, a tool line and a subagent bubble too), a subagent's finish notice, the typing bubble in its design, then a reply with code, a table and a Mermaid diagram. ↑ ↓ move the highlight, ← → (or Enter, space) change the value and wrap round, Esc or `q` close. In fullscreen, a click on a row highlights it, on `‹` or `›` changes its value, on the last line closes the pane. A change applies at once, the same as the matching subcommand below, and is kept across sessions.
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
- `/chisme sombrero`: list the welcome logo's hats, the current one marked.
- `/chisme sombrero <name>`: dress Claude in `bordado` (the default), `clásico`, `alto`, `ancho` or `ninguno`; accents optional, `next` cycles. Kept across sessions; the logo redraws at once.
- `/chisme bigote`: list the moustaches, the current one marked.
- `/chisme bigote <name>`: `zapata` (the default), `fino`, `caído`, `manubrio`, `brocha` or `ninguno`; accents optional, `next` cycles. Kept across sessions. With both `ninguno` the logo is Claude Code's own.
- Anything else prints the usage.

## Themes

A theme sets the bubbles' colours, fills, avatars and names, the border style, whether bubbles sit raised, the code, notice, tool, warning and diff colours, the notices' fill, the spinner's words, and a bubble style of its own. Layout settings (side, width, folding, tool rows) stay as `/config` has them. The chosen theme is kept across sessions; rows redraw in it at once.

![The same chat in each of the 8 themes, dark and light side by side](docs/themes-dark-light.gif)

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

The welcome card follows the style too, in Claude's colours; a log keeps the bordered card, as the art needs a box.

Themes and styles live in `hooks/themes.ts`: add a theme to `PALETTES` and it shows in the list. The shapes are drawn in `hooks/bubbles.tsx`.

## Settings

In `/config`, under chisme:

| Setting | Default |
| --- | --- |
| Your side | `right` |
| Tool calls (`hidden` or `compact`) | `hidden` |
| Agent nicknames (`on` or `off`) | `on` |
| Chat width (0 = whole terminal) | `0` |
| Fold long messages (0 = never) | `15` |
| Border colors: you / Claude / agents | `suggestion` / `claude` / `permission` |
| Fills: you / Claude / agents | `#1f2d3d` / `#2b2420` / `#2a2438` |
| Code block background | `#3a3f4b` |
| Notification color | `#7a8494` |
| Tool run color | `#4fa3a5` |

Colors take hex or a Claude Code theme color name. The defaults are tuned for a dark terminal; on a light base, classic swaps any fill or color you left at its default for a light one, and a value you set stays as set.

## Contributing

How the code is laid out, and how to test it: [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The vendored Mermaid renderer, [lovely-mermaid](https://github.com/xl0/lovely-mermaid), is Apache-2.0.
