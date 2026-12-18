import {
  CheckSquare,
  ChevronRight,
  FileText,
  Folder as FolderIcon,
  Layers,
  PanelLeft,
  Plug,
  Plus,
  StickyNote,
} from "lucide-react";
import type { ActiveView, AssigneeType, Folder, McpStatus, Note } from "../types";
import { ASSIGNEE_META, AssigneeIcon } from "./Badges";

export type AssigneeFilter = "all" | AssigneeType;

interface TopBarProps {
  activeView: ActiveView;
  activeFolder: Folder | null;
  activeNote: Note | null;
  selectedAssignee: AssigneeFilter;
  onSelectAssignee: (assignee: AssigneeFilter) => void;
  mcpStatus: McpStatus | null;
  mcpPulse: boolean;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onSelectView: (view: ActiveView) => void;
  onOpenConnect: () => void;
  onOpenNewTask: () => void;
  onOpenNewNote: () => void;
}

const ASSIGNEE_FILTERS: { id: AssigneeFilter; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "agent", label: ASSIGNEE_META.agent.shortLabel },
  { id: "human", label: ASSIGNEE_META.human.shortLabel },
  { id: "any", label: ASSIGNEE_META.any.shortLabel },
];

export function TopBar({
  activeView,
  activeFolder,
  activeNote,
  selectedAssignee,
  onSelectAssignee,
  mcpStatus,
  mcpPulse,
  sidebarOpen,
  onToggleSidebar,
  onSelectView,
  onOpenConnect,
  onOpenNewTask,
  onOpenNewNote,
}: TopBarProps) {
  const isRunning = mcpStatus?.running ?? false;
  const port = mcpStatus?.port ?? 4321;
  const isTasksView =
    activeView.kind === "all_tasks" || activeView.kind === "folder_tasks";

  return (
    <header
      data-tauri-drag-region
      className="h-12 shrink-0 border-b border-white/[0.07] bg-[#0F1014]/95 backdrop-blur-md flex items-center justify-between pl-20 pr-3 gap-3 select-none"
    >
      {/* Left: Sidebar Toggle + Brand + Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarOpen ? "Скрыть навигацию" : "Показать навигацию"}
          className={`p-1.5 rounded-md border transition-colors cursor-pointer shrink-0 ${
            sidebarOpen
              ? "bg-white/[0.08] border-white/[0.12] text-[#ECEEF2]"
              : "bg-white/[0.03] border-white/[0.07] text-[#7A808B] hover:text-[#ECEEF2] hover:bg-white/[0.07]"
          }`}
        >
          <PanelLeft className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center gap-2 shrink-0" data-tauri-drag-region>
          <div className="w-5 h-5 rounded-[5px] bg-gradient-to-b from-[#232632] to-[#171922] border border-white/[0.12] flex items-center justify-center shadow-sm">
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
              <rect x="1.5" y="1.75" width="9" height="2" rx="0.6" fill="#ECEEF2" />
              <rect x="5" y="3.5" width="2" height="6.75" rx="0.6" fill="#ECEEF2" />
              <circle cx="9.25" cy="9" r="1.25" fill="#5E6AD2" />
            </svg>
          </div>
          <span className="text-[13px] font-semibold tracking-[-0.01em] text-[#ECEEF2]">
            Tact
          </span>
        </div>

        <div className="h-4 w-px bg-white/[0.08] shrink-0" />

        {/* Current Location Breadcrumb */}
        <div className="flex items-center gap-1.5 text-[12px] min-w-0">
          {activeView.kind === "all_tasks" ? (
            <span className="inline-flex items-center gap-1.5 text-[#D5D9E1] font-medium truncate">
              <Layers className="w-3.5 h-3.5 text-[#8792F0] shrink-0" />
              <span>Все задачи</span>
            </span>
          ) : activeFolder ? (
            <>
              <button
                type="button"
                onClick={() =>
                  onSelectView({ kind: "folder_tasks", folderId: activeFolder.id })
                }
                className="inline-flex items-center gap-1.5 text-[#9BA1AC] hover:text-[#ECEEF2] transition-colors cursor-pointer shrink-0"
              >
                <FolderIcon className="w-3.5 h-3.5 text-[#8792F0]" />
                <span className="truncate max-w-[140px]">{activeFolder.name}</span>
              </button>

              <ChevronRight className="w-3.5 h-3.5 text-[#555A64] shrink-0" />

              {activeView.kind === "folder_tasks" && (
                <span className="inline-flex items-center gap-1.5 text-[#ECEEF2] font-medium shrink-0">
                  <CheckSquare className="w-3.5 h-3.5 text-[#8A8F98]" />
                  <span>Тудулист</span>
                </span>
              )}

              {activeView.kind === "folder_notes" && (
                <span className="inline-flex items-center gap-1.5 text-[#ECEEF2] font-medium shrink-0">
                  <StickyNote className="w-3.5 h-3.5 text-[#8A8F98]" />
                  <span>Заметки</span>
                </span>
              )}

              {activeView.kind === "note" && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectView({ kind: "folder_notes", folderId: activeFolder.id })
                    }
                    className="text-[#9BA1AC] hover:text-[#ECEEF2] transition-colors cursor-pointer shrink-0"
                  >
                    Заметки
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-[#555A64] shrink-0" />
                  <span className="inline-flex items-center gap-1.5 text-[#ECEEF2] font-medium min-w-0">
                    <FileText className="w-3.5 h-3.5 text-[#8A8F98] shrink-0" />
                    <span className="truncate max-w-[200px]">
                      {activeNote?.title ?? activeView.noteId}
                    </span>
                  </span>
                </>
              )}
            </>
          ) : null}
        </div>
      </div>

      {/* Right: Assignee Filter (tasks) + MCP + Connect + New Note/Task + Sidebar Toggle */}
      <div className="flex items-center gap-2 shrink-0">
        {isTasksView && (
          <div
            className="flex items-center rounded-md bg-white/[0.03] border border-white/[0.08] p-0.5"
            title="Фильтр по исполнителю"
          >
            {ASSIGNEE_FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectAssignee(item.id)}
                title={
                  item.id === "all" ? "Показать все задачи" : ASSIGNEE_META[item.id].label
                }
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                  selectedAssignee === item.id
                    ? "bg-white/[0.1] text-[#ECEEF2]"
                    : "text-[#7A808B] hover:text-[#D2D6DE]"
                }`}
              >
                {item.id !== "all" && <AssigneeIcon assigneeType={item.id} className="w-3 h-3" />}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onOpenConnect}
          title={
            isRunning
              ? `MCP-сервер запущен: ${mcpStatus?.url}`
              : mcpStatus?.error ?? "MCP-сервер не запущен"
          }
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-mono border transition-all cursor-pointer ${
            isRunning
              ? mcpPulse
                ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
                : "bg-white/[0.03] border-white/[0.08] text-[#A4AAB4] hover:border-white/[0.16] hover:text-[#ECEEF2]"
              : "bg-red-500/10 border-red-500/30 text-red-300"
          }`}
        >
          <span className="relative flex h-2 w-2">
            {isRunning && (
              <span
                className={`absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 ${
                  mcpPulse ? "animate-ping" : ""
                }`}
              />
            )}
            <span
              className={`relative inline-flex rounded-full h-2 w-2 ${
                isRunning ? "bg-emerald-400" : "bg-red-400"
              }`}
            />
          </span>
          <span>MCP :{port}</span>
        </button>

        <button
          type="button"
          onClick={onOpenConnect}
          title="Подключить ИИ-агентов"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium text-[#C5C9D2] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-white/[0.15] transition-colors cursor-pointer"
        >
          <Plug className="w-3.5 h-3.5 text-[#8A8F98]" />
          <span className="hidden xl:inline">Агенты</span>
        </button>

        {isTasksView ? (
          <>
            <button
              type="button"
              onClick={onOpenNewNote}
              title="Новая заметка (⇧⌘N)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium text-[#C5C9D2] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-white/[0.15] transition-colors cursor-pointer"
            >
              <StickyNote className="w-3.5 h-3.5 text-[#8A8F98]" />
              <span>Заметка</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewTask}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium text-white bg-[#5E6AD2] hover:bg-[#6B77E0] active:bg-[#535EC0] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Задача</span>
              <kbd className="ml-0.5 text-[10px] font-mono text-white/70 bg-black/20 px-1 py-0.2 rounded">
                ⌘N
              </kbd>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onOpenNewTask}
              title="Новая задача"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium text-[#C5C9D2] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-white/[0.15] transition-colors cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5 text-[#8A8F98]" />
              <span>Задача</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewNote}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium text-white bg-[#5E6AD2] hover:bg-[#6B77E0] active:bg-[#535EC0] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Заметка</span>
              <kbd className="ml-0.5 text-[10px] font-mono text-white/70 bg-black/20 px-1 py-0.2 rounded">
                ⌘N
              </kbd>
            </button>
          </>
        )}
      </div>
    </header>
  );
}
