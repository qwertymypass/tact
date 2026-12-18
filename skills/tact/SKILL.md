---
name: tact
description: >-
  Manage shared tasks (Kanban todolists), folders, handoff comments, and rich notes
  in the local Tact workspace over MCP. Use this skill whenever the user mentions
  Tact, asks to check/create/update tasks or todolists, write or read notes, create
  folders, coordinate handoffs between AI agents (Antigravity, Claude Code, OpenCode,
  Codex, Cursor) and humans, or says "запиши в заметки", "добавь задачу", "посмотри Tact".
---

# Tact — Shared Workspace for Humans & AI Agents

**Tact** is a local desktop workspace with an embedded Streamable HTTP MCP server at **`http://127.0.0.1:4321/mcp`**. Every connected coding agent and the user share the same live SQLite-backed workspace with real-time UI updates.

## Mental Model

- **Folders (`folders`)**: Top-level workspaces (e.g. `general`, `backend`, `Дизайн`). Folder names preserve casing (including Cyrillic) and are matched case-insensitively.
  - Each folder has **exactly one todolist** (3-column Kanban board: `todo`, `in_progress`, `done`).
  - Each folder has **any number of notes** (`NOTE-1`, `NOTE-2`, ...).
- **Tasks (`REL-1`, `REL-2`, ...)**:
  - `project`: Folder name the task belongs to (auto-creates the folder if it does not exist).
  - `status`: `'todo'`, `'in_progress'`, or `'done'`.
  - `priority`: `'low'`, `'medium'` (default), or `'high'`.
  - `assignee_type`:
    - `'agent'` — for AI agents only.
    - `'human'` — for humans only (do **not** execute unless explicitly instructed by the user).
    - `'any'` — either humans or AI agents can pick it up.
  - `comments`: Chronological handoff thread attributed to `user` or specific agents (`claude-code`, `opencode`, `antigravity`, `codex`, `cursor`, etc.).
- **Notes (`NOTE-1`, `NOTE-2`, ...)**:
  - Belong to a folder and record `author` + `updated_by`.
  - Can be written in clean **Markdown** (headings `#` / `##` / `###`, bold/italic, bullet/numbered lists, checklists `- [ ]` / `- [x]`, blockquotes `> `, fenced code blocks) or HTML — Tact's Apple Notes-style rich editor renders Markdown automatically and preserves all rich formatting.

## MCP Tools Reference

### Folders
- **`list_folders()`** — List all folders with `task_count` and `note_count`. Call this first when exploring the workspace.
- **`create_folder(name)`** — Create a new folder (automatically gives it its own todolist and notes section).

### Tasks (Folder Todolists)
- **`list_tasks(project?, status?, assignee_type?)`** — List tasks filtered by folder (`project`), status (`todo` / `in_progress` / `done`), and/or audience (`agent` / `human` / `any`).
- **`get_task(id)`** — Read full task description and all comments/handoffs left by the user or other agents.
- **`create_task(title, description?, project?, priority?, assignee_type?)`** — Create a task in a folder's todolist.
- **`update_task(id, status, summary?, agent_name?, assignee_type?)`** — Move status, optionally change `assignee_type`, and log a summary comment attributed to `agent_name`.
- **`add_comment(task_id, text, agent_name?)`** — Add progress notes, blockers, or handoff context to a task.

### Notes
- **`list_notes(folder?, author?)`** — List notes filtered by folder (name or ID) and/or author.
- **`get_note(id)`** — Read the full content and attribution (`author`, `updated_by`) of a note (e.g. `NOTE-1`).
- **`create_note(title, content?, folder?, author?, agent_name?)`** — Write a new note in a folder on behalf of yourself (`agent_name`) or a specific `author`. Auto-creates `folder` if missing.
- **`update_note(id, title?, content?, folder?, agent_name?, author?)`** — Edit an existing note's title, content, or folder; records `updated_by` from `agent_name`.
- **`delete_note(id)`** — Delete a note by ID.

## Recommended Agent Workflows

### 1. Picking up work from Tact
1. Call `list_folders` to see active folders and where tasks/notes live.
2. Call `list_tasks` with `status: "todo"` (or inspect `in_progress`) and check `assignee_type` — prioritize `'agent'` and `'any'` tasks; skip `'human'` tasks unless asked.
3. Call `get_task(id)` and `list_notes(folder)` to read existing specs, decisions, and prior agent comments before touching code.
4. Claim the task with `update_task(id, status: "in_progress", summary: "Starting work...", agent_name: "<your-agent-name>")`.

### 2. Completing or handing off a task
- **Done**: Call `update_task(id, status: "done", summary: "<what changed, files touched, tests run>", agent_name: "<your-agent-name>")`.
- **Needs human review/input**: Keep status as `in_progress` (or `todo`), set `assignee_type: "human"`, and explain what the user needs to check in `summary`.
- **Handoff to another agent**: Leave concrete file paths, branch/test status, and remaining steps via `add_comment` or `update_task` with your `agent_name`.

### 3. Writing persistent specs & notes
- Use `create_note` for architecture notes, meeting summaries, investigation findings, release checklists, or research that outlives a single task.
- Always pass `agent_name` (e.g. `"antigravity"`, `"claude-code"`, `"opencode"`, `"codex"`, `"cursor"`) and choose the matching `folder` so notes stay organized alongside that folder's todolist.
- When updating an existing note written by the user or another agent, call `get_note(id)` first so you preserve existing content instead of overwriting it blindly.

## Troubleshooting

- If MCP tool calls fail with connection refused on `127.0.0.1:4321`, the **Tact** desktop app is not running. Ask the user to launch Tact (or check `http://127.0.0.1:4321/health`), then retry.
