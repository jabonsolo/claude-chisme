# chat-bubbles

A Claude Code mod that draws the terminal transcript as a messenger-style chat.

## What it does

- Every bubble carries its label in its top border, card style, right after the corner: avatar and name in the speaker's colour, bold, then the border (`╭✻ Claude ───╮`). A name too long for the bubble is cut with `…`. The two columns beside the bubble stay blank.
- Each bubble casts a shadow: a one-cell edge below it and on its outer side (left for Claude and agents, right for your own bubbles when they sit right), in a darker shade of its fill. A fill given as a theme colour name has no shadow.
- Your prompts: right-aligned bubbles labelled **You** with a `◉` avatar.
- Claude's replies: left-aligned bubbles labelled **Claude** with a `✻` avatar. A reply split by tool calls draws one bubble per part; only the first carries the label; the others have a plain top border.
- Code blocks in replies: syntax highlighted on their own background, with line numbers.
- Subagents and teammates: a finished subagent call, and a message from another agent or session, draw as `◆` bubbles under the agent's name.
- Tool calls: a finished call is one dim line (`⚙ Bash · npm test`) and its output is hidden. A folded run of reads and searches is one line too (`⚙ Read ×3 · Grep`). Running, failed and interrupted calls keep the normal row.
- File changes: a finished Edit, Write or NotebookEdit is a diff chip (`✎ …/hooks/register.tsx +12 −4`, `+40 new` for a new file). ctrl+o shows the diff.
- System rows: a background task's notice and a slash command's one-line output draw as a dim line centred in the chat (`╶ Roadmap pane closed. ╴`). A command's longer or failed output keeps the normal row.
- Long messages fold after 15 lines, with `… +N lines (ctrl+o to see all)`.
- The spinner reads "Claude is typing…" or "Claude is working…".
- The end-of-turn line becomes a timestamp under Claude's last bubble, such as `10:11 AM · 2s`. Turns from before a reload or resume keep Claude Code's own line, since only it knows their end time.

ctrl+o (the full transcript) always shows Claude Code's own rows, unchanged. The mod changes only what is drawn: what the model reads and what the transcript stores stay the same, and it uses no tokens.

## Command

- `/chat`: toggle the chat view.
- `/chat on`, `/chat off`: set it.
- Anything else prints the usage.

Outside fullscreen mode, rows already printed may keep their old look; new rows follow the setting.

## Settings

In `/config`, under chat-bubbles:

| Setting | Default |
| --- | --- |
| Your side | `right` |
| Chat width (0 = whole terminal) | `0` |
| Fold long messages (0 = never) | `15` |
| Border colors: you / Claude / agents | `suggestion` / `claude` / `permission` |
| Fills: you / Claude / agents | `#1f2d3d` / `#2b2420` / `#2a2438` |
| Code block background | `#3a3f4b` |

Colors take hex or a Claude Code theme color name. The fills are tuned for a dark terminal.

## Loading it

Sessions load the mod from this folder through `CLAUDE_CODE_PLUGIN_DIRS` in the `env` block of `~/.claude/settings.json`:

```json
"CLAUDE_CODE_PLUGIN_DIRS": "~/.claude/mods/chat-bubbles"
```

Running sessions pick up edits to this folder when a turn ends; a new setting there needs a restart.

## Developing

```fish
claude plugin validate ~/.claude/mods/chat-bubbles
claude plugin test ~/.claude/mods/chat-bubbles
```

- `hooks/register.tsx`: the hooks (bubbles, footer, spinner, tool rows, system lines, `/chat`).
- `hooks/settings.ts`: `/config` options and their defaults.
- `hooks/segments.ts`: splits a reply into text and fenced code.
- `hooks/layout.ts`, `hooks/format.ts`, `hooks/summary.ts`: widths, times, folding and tool-row summaries.
- `hooks/diffstat.ts`, `hooks/colors.ts`: diff chips and the shadow's shade.
- `types/index.d.ts`: the `$.state` contract (the `/chat` on/off flag).
- `.claude-plugin/types/` is written by Claude Code on each load and is not tracked.
