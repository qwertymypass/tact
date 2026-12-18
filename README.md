<p align="center">
  <img src="assets/logo.svg" width="84" height="84" alt="Tact Logo" />
</p>

<h1 align="center">Tact</h1>

<p align="center">
  <strong>A local-first workspace for humans and AI coding agents.</strong><br />
  Folders, Kanban todolists, and Apple Notes-style rich notes with an embedded Streamable HTTP MCP server.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Tauri-2.9-24C8DB?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/MCP-Streamable_HTTP-5E6AD2?style=flat-square" alt="MCP Streamable HTTP" />
  <img src="https://img.shields.io/badge/SQLite-Local--First-0F80CC?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite Local-First" />
  <img src="https://img.shields.io/badge/License-MIT-22C55E?style=flat-square" alt="MIT License" />
</p>

---

**Tact** unites you and all your AI coding agents (**Antigravity**, **Claude Code**, **OpenCode**, **OpenAI Codex CLI**, **Cursor**, **Windsurf**, **Gemini CLI**) in a single fast desktop app.

No cloud accounts or external databases — everything lives in local SQLite, while an embedded MCP server at `http://127.0.0.1:4321/mcp` lets every connected agent read shared context, claim tasks, hand off progress to other agents or humans, and write structured notes with live UI updates.

## Why Tact?

When you work across multiple coding harnesses in parallel (for instance, planning architecture in **Antigravity**, implementing in **Claude Code**, and reviewing or iterating in **OpenCode** / **Codex**), context constantly fragments across isolated chat sessions.

Tact provides a single local source of truth:

```mermaid
flowchart LR
  User["👤 User<br/>(Tact Desktop App)"] <--> DB[("SQLite + Realtime UI")]
  DB <--> MCP["Tact MCP Server<br/>http://127.0.0.1:4321/mcp"]
  MCP <--> A1["Antigravity"]
  MCP <--> A2["Claude Code"]
  MCP <--> A3["OpenCode"]
  MCP <--> A4["Codex / Cursor"]
```

## Features

- **Folder-based workspaces**:
  - Left-hand navigation sidebar with inline folder creation, renaming, and deletion (full Unicode support).
  - Each folder contains **one dedicated Kanban todolist** (`Todo` / `In Progress` / `Done`) and any number of **shared notes**.
  - Global **All Tasks** view for a bird's-eye overview across every folder.
- **Human vs. Agent task routing (`assignee_type`)**:
  - `agent` — tasks intended for AI agents.
  - `human` — tasks requiring human review or manual action (agents will not pick these up unless explicitly instructed, and can hand tasks over to `human` when review is needed).
  - `any` — tasks either humans or agents can execute.
- **Multi-agent handoffs & attribution**:
  - Task comments and notes are attributed to `user`, `claude-code`, `opencode`, `antigravity`, `codex`, `cursor`, or any custom author.
  - Color-coded author badges and live real-time updates in the app whenever an agent writes over MCP.
- **Apple Notes-style rich-text editor**:
  - Floating `Aa` formatting popover: **B** / *I* / <u>U</u> / ~~S~~, 5-color highlighter, Title, Heading, Subheading, Body, Monostyled block, bulleted list (`•`), dashed list (`—`), numbered list (`1.`), and blockquote (`|`).
  - Interactive circular checklists (`⇧⌘L`), inline image attachments, and silent background autosave.
  - Notes created in Markdown by AI agents over MCP automatically render as formatted documents in the editor.
- **Native macOS desktop experience**:
  - Lives in the menu bar tray — closing the window hides Tact to the tray while keeping the MCP server online.
  - Packaged as a cross-harness plugin (MCP + `AGENTS.md` + `SKILL.md`).

---

## Quick Start

### Prerequisites

- **Node.js** 18+
- **Rust** (stable toolchain) — for building the Tauri backend
- **macOS** (primary target; also compatible with Linux/Windows via Tauri)

### 1. Clone and run the app

```bash
git clone https://github.com/qwertymypass/tact.git
cd tact
npm install
npm run tauri:dev
```

To build a production desktop bundle (`.app` / `.dmg`):

```bash
npm run tauri:build
```

Once running, Tact serves MCP at **`http://127.0.0.1:4321/mcp`** (health endpoint: `http://127.0.0.1:4321/health`).

### Always-On Background MCP Daemon (macOS)

To keep `http://127.0.0.1:4321/mcp` running 24/7 — even when the Tact UI is completely quit or after a reboot — install the macOS LaunchAgent (`com.tact.mcp`):

```bash
npm run service:install   # runs Tact --mcp-daemon headlessly via LaunchAgent
npm run service:status    # check LaunchAgent + MCP health
npm run service:uninstall # stop and remove LaunchAgent
```

When you later open **Tact.app**, the UI automatically connects to the running background daemon and subscribes to live changes over `/changes` without any port conflicts.

### 2. Install the plugin across all agent harnesses (1 command)

Install Tact as a plugin so agents automatically get both the **MCP server** and **rules/skill instructions** describing folders, `assignee_type` discipline, handoffs, and notes:

```bash
npm run plugin:install
```

`scripts/setup.mjs` auto-detects installed harnesses, creates `.bak` backups before modifying any config, and installs **MCP + Rules + Skill**:

| Harness | What gets configured |
| :--- | :--- |
| **Antigravity** | Registers native plugin in `~/.gemini/config/plugins.json` (MCP + `rules/AGENTS.md` + `skills/tact/SKILL.md`) |
| **Claude Code** | Auto-detects `~/.claude` and all `~/.claude-*` profiles (`CLAUDE_CONFIG_DIR`): configures HTTP MCP, `skills/tact/SKILL.md`, and managed Tact rules in `CLAUDE.md` |
| **OpenCode** | Adds remote MCP in `~/.config/opencode/opencode.json` + `~/.config/opencode/skills/tact/SKILL.md` |
| **OpenAI Codex CLI** | Adds `[mcp_servers.tact]` in `~/.codex/config.toml` + `~/.codex/skills/tact/SKILL.md` |
| **Cursor** | Adds MCP in `~/.cursor/mcp.json` + `~/.cursor/skills/tact/SKILL.md` |
| **Windsurf** | Adds MCP in `~/.codeium/windsurf/mcp_config.json` |
| **Gemini CLI** | Adds MCP in `~/.gemini/settings.json` |
| **Universal Skills** | Installs `~/.agents/skills/tact/SKILL.md` |

Useful CLI options:

```bash
node scripts/setup.mjs install --dry-run                      # preview changes without writing
node scripts/setup.mjs install --only antigravity,claude-code # target specific harnesses
node scripts/setup.mjs install --only claude-code --claude-dirs ~/.claude,~/.claude-work
npm run plugin:status                                         # check MCP server health & detected harnesses
npm run plugin:uninstall                                      # cleanly remove Tact from all configs
```

#### Native plugin installation (Antigravity / Claude Code)

```bash
# Antigravity CLI (directly from GitHub or a local checkout)
agy plugin install https://github.com/qwertymypass/tact

# Claude Code
claude --plugin-dir /path/to/tact
```

---

## MCP Tools

The embedded Streamable HTTP MCP server (`http://127.0.0.1:4321/mcp`) exposes 12 tools:

| Tool | Arguments | Description |
| :--- | :--- | :--- |
| `list_folders` | — | List all folders with task and note counts |
| `create_folder` | `name` | Create a folder (1 todolist + notes inside) |
| `list_tasks` | `project?`, `status?`, `assignee_type?` | Filter tasks by folder, status, or audience |
| `get_task` | `id` | Get full task details and all handoff comments |
| `create_task` | `title`, `description?`, `project?`, `priority?`, `assignee_type?` | Create a task in a folder's todolist |
| `update_task` | `id`, `status`, `summary?`, `agent_name?`, `assignee_type?` | Update status, hand off audience, and log a summary |
| `add_comment` | `task_id`, `text`, `agent_name?` | Append a progress note or handoff comment |
| `list_notes` | `folder?`, `author?` | List notes filtered by folder and/or author |
| `get_note` | `id` | Read full note content and attribution (`NOTE-1`) |
| `create_note` | `title`, `content?`, `folder?`, `author?`, `agent_name?` | Create a note in a folder as an agent or user |
| `update_note` | `id`, `title?`, `content?`, `folder?`, `agent_name?`, `author?` | Update an existing note |
| `delete_note` | `id` | Delete a note by ID |

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `⌘ N` | New task (in todolist view) or new note (in notes view) |
| `⇧ ⌘ N` | New note from anywhere |
| `⌘ ↵` | Submit new task, new note, or comment |
| `⌘ S` | Flush note save immediately (in addition to background autosave) |
| `⌘ B` / `⌘ I` / `⌘ U` | Bold / Italic / Underline in the note editor |
| `⇧ ⌘ X` | Strikethrough |
| `⇧ ⌘ L` | Toggle interactive checklist |
| `Esc` | Close modal or formatting popover |

---

## Project Structure

```text
tact/
├── src/                                # React 19 + TypeScript + Tailwind v4 + Tiptap UI
│   ├── components/                     # KanbanBoard, NoteEditor, SidebarNavigation, Modals
│   └── utils/                          # Markdown <-> HTML conversion for notes
├── src-tauri/                          # Rust backend (Tauri 2 + SQLite sqlx + Axum + rmcp)
│   └── src/
│       ├── db.rs                       # Migrations and CRUD for folders, tasks, comments, notes
│       ├── mcp.rs                      # Embedded Streamable HTTP MCP server + e2e tests
│       ├── commands.rs                 # Tauri IPC commands and real-time events
│       └── models.rs                   # Domain models and input normalization
├── .antigravity-plugin/plugin.json     # Antigravity plugin manifest
├── .claude-plugin/plugin.json          # Claude Code plugin manifest
├── gemini-extension.json               # Gemini CLI extension manifest
├── mcp_config.json / .mcp.json         # Plugin MCP configs
├── rules/AGENTS.md                     # Always-on agent guidelines
├── skills/tact/SKILL.md                # Full Tact workflow skill and tool guide
├── scripts/setup.mjs                   # Cross-harness plugin installer / uninstaller
└── assets/logo.svg                     # Tact logo
```

## Testing

```bash
# TypeScript typecheck and frontend production build
npm run build

# End-to-end Rust + SQLite + Streamable HTTP MCP server tests
cd src-tauri && cargo test
```

## License

[MIT](LICENSE)
