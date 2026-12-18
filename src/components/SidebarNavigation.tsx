import {
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder as FolderIcon,
  FolderOpen,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { ActiveView, Folder, Note } from "../types";
import { getAuthorStyle } from "./Badges";

interface SidebarNavigationProps {
  folders: Folder[];
  notes: Note[];
  totalTaskCount: number;
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  onCreateFolder: (name: string) => Promise<Folder>;
  onRenameFolder: (id: string, name: string) => Promise<void>;
  onDeleteFolder: (id: string) => Promise<void>;
  onOpenNewNote: (folderId: string) => void;
}

export function SidebarNavigation({
  folders,
  notes,
  totalTaskCount,
  activeView,
  onSelectView,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onOpenNewNote,
}: SidebarNavigationProps) {
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [folderError, setFolderError] = useState<string | null>(null);
  const [submittingFolder, setSubmittingFolder] = useState(false);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const newFolderInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (creatingFolder) {
      requestAnimationFrame(() => newFolderInputRef.current?.focus());
    }
  }, [creatingFolder]);

  useEffect(() => {
    if (renamingId) {
      requestAnimationFrame(() => {
        renameInputRef.current?.focus();
        renameInputRef.current?.select();
      });
    }
  }, [renamingId]);

  // Ensure the active folder stays expanded when navigated to
  useEffect(() => {
    if (activeView.kind !== "all_tasks") {
      setCollapsedFolders((prev) =>
        prev[activeView.folderId] ? { ...prev, [activeView.folderId]: false } : prev
      );
    }
  }, [activeView]);

  const notesByFolder = useMemo(() => {
    const map = new Map<string, Note[]>();
    for (const note of notes) {
      const list = map.get(note.folder_id);
      if (list) {
        list.push(note);
      } else {
        map.set(note.folder_id, [note]);
      }
    }
    return map;
  }, [notes]);

  const toggleFolder = (folderId: string) => {
    setCollapsedFolders((prev) => ({ ...prev, [folderId]: !prev[folderId] }));
  };

  const handleCreateFolderSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setFolderError("Введите название папки");
      newFolderInputRef.current?.focus();
      return;
    }
    setSubmittingFolder(true);
    setFolderError(null);
    try {
      const created = await onCreateFolder(trimmed);
      setNewFolderName("");
      setCreatingFolder(false);
      setCollapsedFolders((prev) => ({ ...prev, [created.id]: false }));
      onSelectView({ kind: "folder_tasks", folderId: created.id });
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmittingFolder(false);
    }
  };

  const handleRenameSubmit = async (folderId: string) => {
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenamingId(null);
      return;
    }
    try {
      await onRenameFolder(folderId, trimmed);
      setRenamingId(null);
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteConfirm = async (folderId: string) => {
    try {
      await onDeleteFolder(folderId);
      setConfirmDeleteId(null);
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <aside className="w-[272px] shrink-0 border-r border-white/[0.07] bg-[#0D0E12] flex flex-col min-h-0 select-none">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6E7480]">
          Навигация
        </span>
        <button
          type="button"
          onClick={() => {
            setCreatingFolder((v) => !v);
            setFolderError(null);
            setNewFolderName("");
          }}
          title="Создать папку"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium text-[#C5C9D2] bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] hover:border-white/[0.14] transition-colors cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5 text-[#8792F0]" />
          <span>Папка</span>
        </button>
      </div>

      {/* Inline Create Folder Form */}
      {creatingFolder && (
        <form
          onSubmit={handleCreateFolderSubmit}
          className="px-3 py-2.5 border-b border-white/[0.06] bg-[#12141B] space-y-2 shrink-0"
        >
          <div className="flex items-center gap-1.5">
            <input
              ref={newFolderInputRef}
              type="text"
              value={newFolderName}
              onChange={(e) => {
                setNewFolderName(e.target.value);
                setFolderError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setCreatingFolder(false);
                  setFolderError(null);
                }
              }}
              placeholder="Название папки..."
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-[#5E6AD2] text-[12.5px] text-[#ECEEF2] placeholder:text-[#565B65] focus:outline-none"
            />
            <button
              type="submit"
              disabled={submittingFolder}
              title="Создать"
              className="p-1.5 rounded-md bg-[#5E6AD2] hover:bg-[#6B77E0] text-white disabled:opacity-50 transition-colors cursor-pointer shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingFolder(false);
                setFolderError(null);
              }}
              title="Отмена"
              className="p-1.5 rounded-md text-[#7A808B] hover:text-[#ECEEF2] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {folderError && (
            <p className="text-[11px] text-red-400 leading-snug">{folderError}</p>
          )}
        </form>
      )}

      {!creatingFolder && folderError && (
        <div className="mx-3 mt-2 px-2.5 py-1.5 rounded-md bg-red-500/10 border border-red-500/20 flex items-center justify-between gap-2 text-[11px] text-red-300">
          <span className="truncate">{folderError}</span>
          <button
            type="button"
            onClick={() => setFolderError(null)}
            className="text-red-300/70 hover:text-red-200 cursor-pointer shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Scrollable Tree */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-3">
        {/* Global overview */}
        <div>
          <button
            type="button"
            onClick={() => onSelectView({ kind: "all_tasks" })}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer ${
              activeView.kind === "all_tasks"
                ? "bg-white/[0.09] text-[#ECEEF2] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                : "text-[#9BA1AC] hover:text-[#ECEEF2] hover:bg-white/[0.04]"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Layers className="w-3.5 h-3.5 text-[#8792F0] shrink-0" />
              <span className="truncate">Все задачи</span>
            </span>
            <span className="text-[11px] font-mono text-[#6E7480] tabular-nums">
              {totalTaskCount}
            </span>
          </button>
        </div>

        {/* Folders list */}
        <div className="space-y-1">
          <div className="px-2 pb-1 flex items-center justify-between">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#5B606B]">
              Папки ({folders.length})
            </span>
          </div>

          {folders.length === 0 ? (
            <div className="mx-1 rounded-lg border border-dashed border-white/[0.07] px-3 py-5 text-center space-y-2">
              <p className="text-[12px] text-[#666C76]">Папок пока нет</p>
              <button
                type="button"
                onClick={() => setCreatingFolder(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-medium bg-white/[0.05] hover:bg-white/[0.1] text-[#D2D6DE] transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Создать папку</span>
              </button>
            </div>
          ) : (
            folders.map((folder) => {
              const isExpanded = !collapsedFolders[folder.id];
              const folderNotes = notesByFolder.get(folder.id) ?? [];
              const isFolderActive =
                activeView.kind !== "all_tasks" && activeView.folderId === folder.id;
              const isTasksActive =
                activeView.kind === "folder_tasks" && activeView.folderId === folder.id;
              const isNotesOverviewActive =
                activeView.kind === "folder_notes" && activeView.folderId === folder.id;
              const isRenaming = renamingId === folder.id;
              const isConfirmingDelete = confirmDeleteId === folder.id;

              return (
                <div
                  key={folder.id}
                  className={`rounded-lg transition-colors ${
                    isFolderActive ? "bg-white/[0.02]" : ""
                  }`}
                >
                  {/* Folder Row */}
                  <div className="group flex items-center gap-1 px-1.5 py-1.5 rounded-lg hover:bg-white/[0.04] transition-colors">
                    <button
                      type="button"
                      onClick={() => toggleFolder(folder.id)}
                      className="p-0.5 rounded text-[#666C76] hover:text-[#D2D6DE] cursor-pointer shrink-0"
                      aria-label={isExpanded ? "Свернуть папку" : "Развернуть папку"}
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameSubmit(folder.id);
                        }}
                        className="flex-1 flex items-center gap-1 min-w-0"
                      >
                        <input
                          ref={renameInputRef}
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onBlur={() => void handleRenameSubmit(folder.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              setRenamingId(null);
                            }
                          }}
                          className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-[#0B0C0F] border border-[#5E6AD2] text-[12.5px] text-[#ECEEF2] focus:outline-none"
                        />
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (!isExpanded) toggleFolder(folder.id);
                          onSelectView({ kind: "folder_tasks", folderId: folder.id });
                        }}
                        onDoubleClick={() => {
                          setRenamingId(folder.id);
                          setRenameValue(folder.name);
                          setConfirmDeleteId(null);
                        }}
                        className="flex-1 flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
                      >
                        {isExpanded ? (
                          <FolderOpen className="w-3.5 h-3.5 text-[#8792F0] shrink-0" />
                        ) : (
                          <FolderIcon className="w-3.5 h-3.5 text-[#7A808B] shrink-0" />
                        )}
                        <span
                          className={`text-[12.5px] font-medium truncate ${
                            isFolderActive ? "text-[#ECEEF2]" : "text-[#C5C9D2]"
                          }`}
                        >
                          {folder.name}
                        </span>
                      </button>
                    )}

                    {/* Hover Actions */}
                    {!isRenaming && !isConfirmingDelete && (
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCollapsedFolders((prev) => ({ ...prev, [folder.id]: false }));
                            onOpenNewNote(folder.id);
                          }}
                          title="Новая заметка в папке"
                          className="p-1 rounded text-[#7A808B] hover:text-[#ECEEF2] hover:bg-white/[0.08] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRenamingId(folder.id);
                            setRenameValue(folder.name);
                            setConfirmDeleteId(null);
                          }}
                          title="Переименовать папку"
                          className="p-1 rounded text-[#7A808B] hover:text-[#ECEEF2] hover:bg-white/[0.08] cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(folder.id);
                          }}
                          title="Удалить папку"
                          className="p-1 rounded text-[#7A808B] hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Delete Confirmation Bar */}
                  {isConfirmingDelete && (
                    <div className="mx-2 mb-1.5 px-2.5 py-2 rounded-md bg-red-500/10 border border-red-500/25 space-y-1.5">
                      <p className="text-[11px] text-red-200 leading-snug">
                        Удалить «{folder.name}»
                        {folder.task_count > 0 || folder.note_count > 0
                          ? ` (${folder.task_count} задач, ${folder.note_count} заметок)`
                          : ""}
                        ?
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeleteConfirm(folder.id)}
                          className="px-2 py-0.5 rounded text-[11px] font-medium bg-red-500/25 hover:bg-red-500/35 text-red-200 border border-red-500/40 cursor-pointer"
                        >
                          Удалить
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-0.5 rounded text-[11px] text-[#9BA1AC] hover:text-[#ECEEF2] hover:bg-white/[0.06] cursor-pointer"
                        >
                          Отмена
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Folder Contents: 1 Todolist + Notes */}
                  {isExpanded && (
                    <div className="pl-4 pr-1 pb-1.5 space-y-0.5 border-l border-white/[0.06] ml-3">
                      {/* Single Todolist per folder */}
                      <button
                        type="button"
                        onClick={() =>
                          onSelectView({ kind: "folder_tasks", folderId: folder.id })
                        }
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
                          isTasksActive
                            ? "bg-[#5E6AD2]/18 text-[#ECEEF2] border border-[#5E6AD2]/35"
                            : "text-[#9BA1AC] hover:text-[#ECEEF2] hover:bg-white/[0.04] border border-transparent"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <CheckSquare
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isTasksActive ? "text-[#8792F0]" : "text-[#6E7480]"
                            }`}
                          />
                          <span className="truncate">Тудулист</span>
                        </span>
                        <span className="text-[10.5px] font-mono text-[#6E7480] tabular-nums">
                          {folder.task_count}
                        </span>
                      </button>

                      {/* Notes group header */}
                      <div
                        className={`group/notes flex items-center justify-between gap-1 px-2 py-1.5 rounded-md transition-colors border ${
                          isNotesOverviewActive
                            ? "bg-[#5E6AD2]/18 text-[#ECEEF2] border-[#5E6AD2]/35"
                            : "text-[#9BA1AC] hover:text-[#ECEEF2] hover:bg-white/[0.04] border-transparent"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onSelectView({ kind: "folder_notes", folderId: folder.id })
                          }
                          className="flex-1 flex items-center gap-2 min-w-0 text-left text-[12px] font-medium cursor-pointer"
                        >
                          <StickyNote
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isNotesOverviewActive ? "text-[#8792F0]" : "text-[#6E7480]"
                            }`}
                          />
                          <span className="truncate">Заметки</span>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenNewNote(folder.id);
                            }}
                            title="Новая заметка"
                            className="p-0.5 rounded text-[#6E7480] hover:text-[#ECEEF2] hover:bg-white/[0.08] opacity-70 group-hover/notes:opacity-100 transition-opacity cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <span className="text-[10.5px] font-mono text-[#6E7480] tabular-nums min-w-[14px] text-right">
                            {folderNotes.length}
                          </span>
                        </div>
                      </div>

                      {/* Individual Notes inside this folder */}
                      {folderNotes.length > 0 && (
                        <div className="pl-2.5 space-y-0.5 pt-0.5">
                          {folderNotes.map((note) => {
                            const isNoteActive =
                              activeView.kind === "note" && activeView.noteId === note.id;
                            const authorStyle = getAuthorStyle(note.author);
                            return (
                              <button
                                key={note.id}
                                type="button"
                                onClick={() =>
                                  onSelectView({
                                    kind: "note",
                                    folderId: folder.id,
                                    noteId: note.id,
                                  })
                                }
                                title={`${note.title} — ${note.author}`}
                                className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md text-[12px] transition-colors cursor-pointer ${
                                  isNoteActive
                                    ? "bg-white/[0.1] text-[#ECEEF2]"
                                    : "text-[#8A8F98] hover:text-[#D5D9E1] hover:bg-white/[0.04]"
                                }`}
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <FileText className="w-3 h-3 text-[#5D636E] shrink-0" />
                                  <span className="truncate">{note.title}</span>
                                </span>
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${authorStyle.dot}`}
                                  title={`Автор: ${note.author}`}
                                />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
