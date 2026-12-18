import { Check, Copy, Plug, Terminal, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { McpStatus } from "../types";

interface ConnectAgentsModalProps {
  open: boolean;
  mcpStatus: McpStatus | null;
  onClose: () => void;
}

type AgentTab = "plugin" | "claude-code" | "opencode" | "antigravity";

export function ConnectAgentsModal({ open, mcpStatus, onClose }: ConnectAgentsModalProps) {
  const [activeTab, setActiveTab] = useState<AgentTab>("plugin");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const endpoint = mcpStatus?.url ?? "http://127.0.0.1:4321/mcp";

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      // Fallback copy if clipboard API unavailable
      const el = document.createElement("textarea");
      el.value = value;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    }
  };

  const pluginInstallCmd = "npm run plugin:install";
  const claudeCli = `claude mcp add --transport http tact ${endpoint}`;
  const claudeJson = JSON.stringify(
    {
      mcpServers: {
        tact: {
          type: "http",
          url: endpoint,
        },
      },
    },
    null,
    2
  );

  const opencodeJson = JSON.stringify(
    {
      $schema: "https://opencode.ai/config.json",
      mcp: {
        tact: {
          type: "remote",
          url: endpoint,
          enabled: true,
        },
      },
    },
    null,
    2
  );

  const antigravityJson = JSON.stringify(
    {
      mcpServers: {
        tact: {
          url: endpoint,
        },
      },
    },
    null,
    2
  );

  const tools = [
    { name: "list_folders", args: "", desc: "Список папок со счётчиками задач и заметок" },
    { name: "create_folder", args: "name", desc: "Создать папку (1 тудулист + заметки внутри)" },
    { name: "list_tasks", args: "project?, status?, assignee_type?", desc: "Список задач по папке, статусу или исполнителю" },
    { name: "get_task", args: "id", desc: "Полная карточка задачи и комментарии агентов" },
    { name: "create_task", args: "title, description?, project?, priority?, assignee_type?", desc: "Создать задачу ('agent' | 'human' | 'any')" },
    { name: "update_task", args: "id, status, summary?, agent_name?, assignee_type?", desc: "Сменить статус, исполнителя и добавить итог" },
    { name: "add_comment", args: "task_id, text, agent_name?", desc: "Оставить комментарий и контекст по задаче" },
    { name: "list_notes", args: "folder?, author?", desc: "Список заметок по папке и/или автору" },
    { name: "get_note", args: "id", desc: "Прочитать содержимое и метаданные заметки" },
    { name: "create_note", args: "title, content?, folder?, author?, agent_name?", desc: "Создать заметку в папке от имени агента или пользователя" },
    { name: "update_note", args: "id, title?, content?, folder?, agent_name?", desc: "Обновить существующую заметку" },
    { name: "delete_note", args: "id", desc: "Удалить заметку по ID" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl bg-[#14161B] border border-white/[0.1] shadow-[0_24px_80px_rgba(0,0,0,0.7)] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#5E6AD2]/15 border border-[#5E6AD2]/30 flex items-center justify-center">
              <Plug className="w-3.5 h-3.5 text-[#8792F0]" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold text-[#ECEEF2]">Подключение ИИ-агентов</h2>
              <p className="text-[12px] text-[#7A808B]">
                Локальный MCP-сервер (Streamable HTTP), общий для всех ваших агентов
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#6E7480] hover:text-[#ECEEF2] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          {/* Endpoint Banner */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/[0.07]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  mcpStatus?.running ? "bg-emerald-400" : "bg-red-400"
                }`}
              />
              <code className="text-[12.5px] font-mono text-[#D5D9E1] truncate">
                {endpoint}
              </code>
            </div>
            <button
              type="button"
              onClick={() => void copyText("endpoint", endpoint)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium bg-white/[0.05] hover:bg-white/[0.1] text-[#D2D6DE] border border-white/[0.08] transition-colors cursor-pointer shrink-0"
            >
              {copiedKey === "endpoint" ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-300">Скопировано</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Копировать URL</span>
                </>
              )}
            </button>
          </div>

          {mcpStatus?.error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-500/10 border border-red-500/25 text-[12px] text-red-300">
              {mcpStatus.error}
            </div>
          )}

          {/* Tabs */}
          <div className="flex items-center gap-1 border-b border-white/[0.07] pb-2 flex-wrap">
            {(
              [
                { id: "plugin", label: "Плагин (1 команда)" },
                { id: "claude-code", label: "Claude Code" },
                { id: "opencode", label: "OpenCode" },
                { id: "antigravity", label: "Antigravity" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-white/[0.09] text-[#ECEEF2]"
                    : "text-[#8A8F98] hover:text-[#D2D6DE] hover:bg-white/[0.04]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          {activeTab === "plugin" && (
            <div className="space-y-3">
              <p className="text-[12.5px] leading-relaxed text-[#A4AAB4]">
                Установщик автоматически найдёт установленные агентные среды (Antigravity, Claude Code,
                OpenCode, Codex, Cursor, Windsurf, Gemini CLI) и подключит{" "}
                <strong className="text-[#ECEEF2]">MCP-сервер + правила (AGENTS.md) + навык (SKILL.md)</strong>,
                чтобы агенты сразу понимали структуру папок, тудулистов и заметок.
              </p>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#A4AAB4]">
                    <Terminal className="w-3.5 h-3.5" />
                    Установить плагин во все среды (из папки Tact)
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText("plugin-install", pluginInstallCmd)}
                    className="inline-flex items-center gap-1 text-[11.5px] text-[#8A8F98] hover:text-[#ECEEF2] cursor-pointer"
                  >
                    {copiedKey === "plugin-install" ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-300">Скопировано</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Копировать</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-[#0B0C0F] border border-white/[0.07] text-[12px] font-mono text-[#D5D9E1] overflow-x-auto">
                  {pluginInstallCmd}
                </pre>
              </div>

              <div className="rounded-lg bg-white/[0.02] border border-white/[0.06] px-3.5 py-2.5 text-[11.5px] text-[#8A8F98] space-y-1">
                <div>
                  <code className="text-[#C5C9D2]">node scripts/setup.mjs install --dry-run</code> — предпросмотр без изменений
                </div>
                <div>
                  <code className="text-[#C5C9D2]">npm run plugin:status</code> — проверить статус MCP и сред
                </div>
                <div>
                  <code className="text-[#C5C9D2]">npm run plugin:uninstall</code> — удалить плагин из конфигов
                </div>
              </div>
            </div>
          )}

          {activeTab === "claude-code" && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#A4AAB4]">
                    <Terminal className="w-3.5 h-3.5" />
                    Быстрая установка через CLI
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText("claude-cli", claudeCli)}
                    className="inline-flex items-center gap-1 text-[11.5px] text-[#8A8F98] hover:text-[#ECEEF2] cursor-pointer"
                  >
                    {copiedKey === "claude-cli" ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-300">Скопировано</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Копировать</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-[#0B0C0F] border border-white/[0.07] text-[12px] font-mono text-[#D5D9E1] overflow-x-auto">
                  {claudeCli}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#A4AAB4]">
                    Или добавьте в <code className="text-[#C5C9D2]">.mcp.json</code> /{" "}
                    <code className="text-[#C5C9D2]">~/.claude.json</code>
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText("claude-json", claudeJson)}
                    className="inline-flex items-center gap-1 text-[11.5px] text-[#8A8F98] hover:text-[#ECEEF2] cursor-pointer"
                  >
                    {copiedKey === "claude-json" ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-300">Скопировано</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Копировать JSON</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-[#0B0C0F] border border-white/[0.07] text-[12px] font-mono text-[#D5D9E1] overflow-x-auto">
                  {claudeJson}
                </pre>
              </div>
            </div>
          )}

          {activeTab === "opencode" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-[#A4AAB4]">
                  Добавьте в <code className="text-[#C5C9D2]">opencode.json</code> или{" "}
                  <code className="text-[#C5C9D2]">~/.config/opencode/opencode.json</code>
                </span>
                <button
                  type="button"
                  onClick={() => void copyText("opencode-json", opencodeJson)}
                  className="inline-flex items-center gap-1 text-[11.5px] text-[#8A8F98] hover:text-[#ECEEF2] cursor-pointer"
                >
                  {copiedKey === "opencode-json" ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-300">Скопировано</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Копировать JSON</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3 rounded-lg bg-[#0B0C0F] border border-white/[0.07] text-[12px] font-mono text-[#D5D9E1] overflow-x-auto">
                {opencodeJson}
              </pre>
            </div>
          )}

          {activeTab === "antigravity" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-[#A4AAB4]">
                  Добавьте в <code className="text-[#C5C9D2]">~/.gemini/config/mcp_config.json</code>
                </span>
                <button
                  type="button"
                  onClick={() => void copyText("antigravity-json", antigravityJson)}
                  className="inline-flex items-center gap-1 text-[11.5px] text-[#8A8F98] hover:text-[#ECEEF2] cursor-pointer"
                >
                  {copiedKey === "antigravity-json" ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-300">Скопировано</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Копировать JSON</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3 rounded-lg bg-[#0B0C0F] border border-white/[0.07] text-[12px] font-mono text-[#D5D9E1] overflow-x-auto">
                {antigravityJson}
              </pre>
            </div>
          )}

          {/* Available MCP Tools */}
          <div className="pt-2 border-t border-white/[0.07] space-y-2">
            <span className="text-[11.5px] font-medium uppercase tracking-wider text-[#6E7480]">
              Доступные MCP-инструменты
            </span>
            <div className="grid grid-cols-1 gap-1.5">
              {tools.map((t) => (
                <div
                  key={t.name}
                  className="flex items-baseline justify-between gap-3 px-3 py-1.5 rounded-md bg-white/[0.02] border border-white/[0.05] text-[12px]"
                >
                  <code className="font-mono text-[#A6B0FA] shrink-0">
                    {t.name}
                    <span className="text-[#6E7480]">({t.args})</span>
                  </code>
                  <span className="text-[#7A808B] text-right truncate">{t.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
