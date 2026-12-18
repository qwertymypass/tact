import { FileText, Plus, Search, StickyNote } from "lucide-react";
import { useMemo, useState } from "react";
import type { Folder, Note } from "../types";
import { noteContentToPlainText } from "../utils/noteContent";
import { AuthorBadge, formatRelativeTime } from "./Badges";

interface NotesOverviewProps {
  folder: Folder;
  notes: Note[];
  onSelectNote: (note: Note) => void;
  onCreateNote: () => void;
}

export function NotesOverview({
  folder,
  notes,
  onSelectNote,
  onCreateNote,
}: NotesOverviewProps) {
  const [query, setQuery] = useState("");
  const [selectedAuthor, setSelectedAuthor] = useState<string>("all");

  const authors = useMemo(() => {
    const set = new Set<string>();
    for (const note of notes) {
      set.add(note.author);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((note) => {
      if (
        selectedAuthor !== "all" &&
        note.author.toLowerCase() !== selectedAuthor.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        note.title.toLowerCase().includes(q) ||
        noteContentToPlainText(note.content).toLowerCase().includes(q) ||
        note.author.toLowerCase().includes(q) ||
        note.id.toLowerCase().includes(q)
      );
    });
  }, [notes, query, selectedAuthor]);

  return (
    <main className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#5E6AD2]/15 border border-[#5E6AD2]/30 flex items-center justify-center">
              <StickyNote className="w-4 h-4 text-[#8792F0]" />
            </div>
            <div>
              <h1 className="text-[16px] font-semibold tracking-[-0.015em] text-[#ECEEF2]">
                Заметки · {folder.name}
              </h1>
              <p className="text-[12px] text-[#7A808B]">
                Общие заметки пользователя и ИИ-агентов в этой папке
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCreateNote}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium text-white bg-[#5E6AD2] hover:bg-[#6B77E0] active:bg-[#535EC0] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Новая заметка</span>
          </button>
        </div>

        {/* Search & Author Filters */}
        {notes.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[#666C76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Поиск по заметкам..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#12141A] border border-white/[0.08] focus:border-[#5E6AD2] text-[12.5px] text-[#ECEEF2] placeholder:text-[#5B606B] focus:outline-none"
              />
            </div>

            {authors.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSelectedAuthor("all")}
                  className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer ${
                    selectedAuthor === "all"
                      ? "bg-white/[0.1] text-[#ECEEF2]"
                      : "text-[#7A808B] hover:text-[#D2D6DE] hover:bg-white/[0.04]"
                  }`}
                >
                  Все ({notes.length})
                </button>
                {authors.map((author) => (
                  <button
                    key={author}
                    type="button"
                    onClick={() => setSelectedAuthor(author)}
                    className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer ${
                      selectedAuthor === author
                        ? "bg-white/[0.1] text-[#ECEEF2]"
                        : "text-[#7A808B] hover:text-[#D2D6DE] hover:bg-white/[0.04]"
                    }`}
                  >
                    {author}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Notes Grid or Empty State */}
        {notes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#101116]/60 px-6 py-16 text-center space-y-3">
            <div className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center mx-auto">
              <FileText className="w-5 h-5 text-[#6E7480]" />
            </div>
            <div className="space-y-1">
              <p className="text-[14px] font-medium text-[#D5D9E1]">
                В папке «{folder.name}» пока нет заметок
              </p>
              <p className="text-[12.5px] text-[#6E7480] max-w-md mx-auto">
                Создайте заметку от имени пользователя или агента, либо попросите Claude Code,
                OpenCode или Antigravity записать заметку через MCP.
              </p>
            </div>
            <button
              type="button"
              onClick={onCreateNote}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium text-white bg-[#5E6AD2] hover:bg-[#6B77E0] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Создать первую заметку</span>
            </button>
          </div>
        ) : filteredNotes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/[0.07] px-6 py-10 text-center text-[13px] text-[#6E7480]">
            Заметки по фильтру не найдены
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredNotes.map((note) => {
              const preview = noteContentToPlainText(note.content);

              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => onSelectNote(note)}
                  className="group text-left rounded-xl bg-[#13151B] hover:bg-[#171A22] border border-white/[0.07] hover:border-white/[0.15] p-4 flex flex-col justify-between gap-3 transition-all cursor-pointer min-h-[152px]"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-[#6E7480]">
                        {note.id}
                      </span>
                      <span className="text-[11px] text-[#5E636D]">
                        {formatRelativeTime(note.updated_at)}
                      </span>
                    </div>

                    <h2 className="text-[14px] font-semibold text-[#ECEEF2] group-hover:text-white line-clamp-2 leading-snug">
                      {note.title}
                    </h2>

                    <p className="text-[12.5px] text-[#8A8F98] line-clamp-3 leading-relaxed">
                      {preview || "Пустая заметка..."}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.05]">
                    <AuthorBadge author={note.author} />
                    {note.updated_by &&
                      note.updated_by.toLowerCase() !== note.author.toLowerCase() && (
                        <span className="text-[10.5px] text-[#666C76] truncate">
                          ред. {note.updated_by}
                        </span>
                      )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
