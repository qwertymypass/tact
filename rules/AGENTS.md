# Tact Guidelines

- **Tact** is the user's shared local task tracker and notes workspace running as a desktop app with an embedded Streamable HTTP MCP server at `http://127.0.0.1:4321/mcp`. Multiple AI agents (Antigravity, Claude Code, OpenCode, Codex, Cursor, etc.) and the user share the exact same live workspace.
- **Structure**: Work is organized into **folders**. Each folder contains **one todolist** (Kanban board: `todo`, `in_progress`, `done`) and any number of **shared notes** (`NOTE-1`, `NOTE-2`, ...).
- **When to use Tact**: Whenever the user mentions Tact, asks to check/add/update tasks or notes ("посмотри задачи", "добавь задачу", "запиши в заметки", "создай папку в Tact", "передай другому агенту"), or when handing off work between agents, use the `tact` MCP tools.
- **Audience (`assignee_type`) discipline**:
  - `agent` — tasks intended for AI agents.
  - `human` — tasks intended for humans. Do **not** pick up or complete `human` tasks unless the user explicitly asks you to. When a task requires human review, approval, or manual action, set `assignee_type: "human"`.
  - `any` — tasks either humans or agents can handle.
- **Attribution**: Always identify yourself by passing `agent_name` (e.g. `"antigravity"`, `"claude-code"`, `"opencode"`, `"codex"`, `"cursor"`) when updating tasks, adding comments, or creating/editing notes.
- **Handoffs & Context**: Call `get_task` (and `list_notes` / `get_note` for the relevant folder) before starting work so you don't miss decisions or progress left by previous agents. Leave a concise summary/comment when starting, pausing, finishing, or handing off a task.
- **If Tact is offline**: If MCP calls to `http://127.0.0.1:4321/mcp` fail to connect, tell the user to launch the **Tact** desktop app (which starts the embedded MCP server automatically).
