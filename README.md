<p align="center">
  <img src="assets/logo.svg" width="84" height="84" alt="Tact Logo" />
</p>

<h1 align="center">Tact</h1>

<p align="center">
  <strong>Локальное рабочее пространство для людей и ИИ-агентов.</strong><br />
  Папки, канбан-тудулисты и заметки в стиле Apple Notes со встроенным MCP-сервером (Streamable HTTP).
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Tauri-2.9-24C8DB?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/MCP-Streamable_HTTP-5E6AD2?style=flat-square" alt="MCP Streamable HTTP" />
  <img src="https://img.shields.io/badge/SQLite-Local--First-0F80CC?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite Local-First" />
  <img src="https://img.shields.io/badge/License-MIT-22C55E?style=flat-square" alt="MIT License" />
</p>

---

**Tact** объединяет вас и всех ваших кодинг-агентов (**Antigravity**, **Claude Code**, **OpenCode**, **OpenAI Codex CLI**, **Cursor**, **Windsurf**, **Gemini CLI**) в одном быстром локальном приложении.

Никакого облака и аккаунтов — всё хранится в локальной SQLite, а встроенный MCP-сервер на `http://127.0.0.1:4321/mcp` позволяет агентам читать контекст, брать задачи в работу, оставлять хендоффы друг другу и писать структурированные заметки в реальном времени.

## Зачем нужен Tact

Когда вы работаете параллельно в нескольких агентных средах (например, архитектуру обсуждаете в **Antigravity**, код пишете в **Claude Code**, ревью или мелкие правки гоняете в **OpenCode** / **Codex**), контекст постоянно теряется между чатами.

Tact решает это через единую общую точку правды:

```mermaid
flowchart LR
  User["👤 Пользователь<br/>(Tact Desktop App)"] <--> DB[("SQLite + Realtime UI")]
  DB <--> MCP["Tact MCP Server<br/>http://127.0.0.1:4321/mcp"]
  MCP <--> A1["Antigravity"]
  MCP <--> A2["Claude Code"]
  MCP <--> A3["OpenCode"]
  MCP <--> A4["Codex / Cursor"]
```

## Возможности

- **Папки как рабочие пространства**:
  - Левая навигация с созданием, переименованием и удалением папок (полная поддержка кириллицы).
  - Внутри каждой папки — **ровно один Тудулист** (канбан-доска: `К выполнению` / `В работе` / `Готово`) и произвольное количество **Заметок**.
  - Общий вид **«Все задачи»** для обзора всего рабочего пространства.
- **Разделение задач между людьми и агентами (`assignee_type`)**:
  - `Для агентов` (`agent`) — задачи для ИИ-агентов.
  - `Для людей` (`human`) — задачи на проверку или ручное действие (агенты не трогают их без явной команды и сами переводят задачу в `human`, когда нужно ваше участие).
  - `Для людей или агентов` (`any`) — общие задачи.
- **Мульти-агентные хендоффы**:
  - Комментарии к задачам и заметки подписываются именем автора (`user`, `claude-code`, `opencode`, `antigravity`, `codex`, `cursor` или произвольный автор).
  - Цветные бейджи авторов и мгновенное обновление UI при любых действиях агентов через MCP.
- **Редактор заметок в стиле Apple Notes (macOS)**:
  - Плавающая панель `Aa`: **B** / *I* / <u>U</u> / ~~S~~, маркер выделения (5 цветов), **Название**, **Заголовок**, **Подзаголовок**, **Основной текст**, **Моноширинный шрифт**, маркированный список (`•`), список с тире (`—`), нумерованный список (`1.`) и блок цитаты (`|`).
  - Интерактивные круглые чеклисты (`⇧⌘L`), вложение изображений и тихое фоновое автосохранение.
  - Заметки, написанные агентами в Markdown через MCP, автоматически отображаются как форматированный документ.
- **Нативный macOS-опыт**:
  - Работает в системном трее (закрытие окна сворачивает приложение в трей, MCP-сервер продолжает работать).
  - Упакован как кросс-агентный плагин (MCP + `AGENTS.md` + `SKILL.md`).

---

## Быстрый старт

### Требования

- **Node.js** 18+
- **Rust** (stable toolchain) — для сборки Tauri-приложения
- **macOS** (основная платформа; также совместимо с Linux/Windows через Tauri)

### 1. Клонирование и запуск приложения

```bash
git clone https://github.com/qwertymypass/tact.git
cd tact
npm install
npm run tauri:dev
```

Для сборки готового десктопного приложения (`.app` / `.dmg`):

```bash
npm run tauri:build
```

После запуска Tact автоматически поднимает локальный MCP-сервер на **`http://127.0.0.1:4321/mcp`** (health-check: `http://127.0.0.1:4321/health`).

### 2. Установка плагина во все агентные среды (1 команда)

Чтобы агенты не просто видели MCP-инструменты, а сразу **понимали структуру папок, правила `assignee_type` и культуру хендоффов**, установите Tact как плагин:

```bash
npm run plugin:install
```

Скрипт `scripts/setup.mjs` автоматически обнаружит установленные среды, создаст `.bak`-бэкапы изменяемых конфигов и подключит **MCP + Rules + Skill**:

| Среда | Что настраивается |
| :--- | :--- |
| **Antigravity** | Регистрация нативного плагина в `~/.gemini/config/plugins.json` (MCP + `rules/AGENTS.md` + `skills/tact/SKILL.md`) |
| **Claude Code** | HTTP MCP в `~/.claude.json` + `~/.claude/skills/tact/SKILL.md` |
| **OpenCode** | Remote MCP в `~/.config/opencode/opencode.json` + `~/.config/opencode/skills/tact/SKILL.md` |
| **OpenAI Codex CLI** | `[mcp_servers.tact]` в `~/.codex/config.toml` + `~/.codex/skills/tact/SKILL.md` |
| **Cursor** | MCP в `~/.cursor/mcp.json` + `~/.cursor/skills/tact/SKILL.md` |
| **Windsurf** | MCP в `~/.codeium/windsurf/mcp_config.json` |
| **Gemini CLI** | MCP в `~/.gemini/settings.json` |
| **Universal Skills** | `~/.agents/skills/tact/SKILL.md` |

Полезные команды установщика:

```bash
node scripts/setup.mjs install --dry-run                      # предпросмотр без изменений
node scripts/setup.mjs install --only antigravity,claude-code # установка только в выбранные среды
npm run plugin:status                                         # статус MCP-сервера и найденных сред
npm run plugin:uninstall                                      # чистое удаление плагина из всех конфигов
```

#### Нативная установка плагина (Antigravity / Claude Code)

```bash
# Antigravity CLI (напрямую из GitHub или локально)
agy plugin install https://github.com/qwertymypass/tact

# Claude Code
claude --plugin-dir /path/to/tact
```

---

## MCP-инструменты

Встроенный сервер (`http://127.0.0.1:4321/mcp`, протокол MCP Streamable HTTP) предоставляет 12 инструментов:

| Инструмент | Параметры | Описание |
| :--- | :--- | :--- |
| `list_folders` | — | Список папок со счётчиками задач и заметок |
| `create_folder` | `name` | Создать папку (1 тудулист + заметки) |
| `list_tasks` | `project?`, `status?`, `assignee_type?` | Список задач с фильтрацией по папке, статусу и исполнителю |
| `get_task` | `id` | Карточка задачи и вся история комментариев/хендоффов |
| `create_task` | `title`, `description?`, `project?`, `priority?`, `assignee_type?` | Создать задачу в папке |
| `update_task` | `id`, `status`, `summary?`, `agent_name?`, `assignee_type?` | Сменить статус, перевести на человека/агента и записать итог |
| `add_comment` | `task_id`, `text`, `agent_name?` | Добавить комментарий или хендофф к задаче |
| `list_notes` | `folder?`, `author?` | Список заметок по папке и/или автору |
| `get_note` | `id` | Прочитать содержимое и метаданные заметки (`NOTE-1`) |
| `create_note` | `title`, `content?`, `folder?`, `author?`, `agent_name?` | Создать заметку в папке от имени агента или пользователя |
| `update_note` | `id`, `title?`, `content?`, `folder?`, `agent_name?`, `author?` | Обновить существующую заметку |
| `delete_note` | `id` | Удалить заметку по ID |

---

## Горячие клавиши

| Сочетание | Действие |
| :--- | :--- |
| `⌘ N` | Новая задача (в тудулисте) или новая заметка (в разделе заметок) |
| `⇧ ⌘ N` | Новая заметка из любого экрана |
| `⌘ ↵` | Подтвердить создание задачи / заметки / отправку комментария |
| `⌘ S` | Мгновенно сохранить заметку (помимо фонового автосохранения) |
| `⌘ B` / `⌘ I` / `⌘ U` | Жирный / курсив / подчёркнутый в редакторе заметок |
| `⇧ ⌘ X` | Зачёркнутый текст |
| `⇧ ⌘ L` | Вставить / переключить чеклист |
| `Esc` | Закрыть модальное окно или меню форматирования |

---

## Структура проекта

```text
tact/
├── src/                                # React 19 + TypeScript + Tailwind v4 + Tiptap UI
│   ├── components/                     # KanbanBoard, NoteEditor, SidebarNavigation, Modals
│   └── utils/                          # Конвертация Markdown <-> HTML для заметок
├── src-tauri/                          # Rust бэкенд (Tauri 2 + SQLite sqlx + Axum + rmcp)
│   └── src/
│       ├── db.rs                       # Миграции и CRUD для folders, tasks, comments, notes
│       ├── mcp.rs                      # Встроенный Streamable HTTP MCP-сервер + e2e-тесты
│       ├── commands.rs                 # Tauri IPC команды и realtime-события
│       └── models.rs                   # Доменные модели и нормализация
├── .antigravity-plugin/plugin.json     # Манифест плагина Antigravity
├── .claude-plugin/plugin.json          # Манифест плагина Claude Code
├── gemini-extension.json               # Манифест расширения Gemini CLI
├── mcp_config.json / .mcp.json         # Конфиги MCP для плагинов
├── rules/AGENTS.md                     # Always-on правила для агентов
├── skills/tact/SKILL.md                # Подробный скилл с воркфлоу и примерами
├── scripts/setup.mjs                   # Универсальный установщик / удалятор плагина
└── assets/logo.svg                     # Логотип Tact
```

## Тестирование

```bash
# Проверка TypeScript и сборка фронтенда
npm run build

# End-to-end тесты Rust + SQLite + Streamable HTTP MCP-сервера
cd src-tauri && cargo test
```

## Лицензия

[MIT](LICENSE)
