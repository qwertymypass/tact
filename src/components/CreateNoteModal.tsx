import { Folder as FolderIcon, StickyNote, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { CreateNoteInput, Folder } from "../types";
import { AuthorSelector } from "./AuthorSelector";

interface CreateNoteModalProps {
  open: boolean;
  folders: Folder[];
  defaultFolderId: string | null;
  onClose: () => void;
  onCreate: (input: CreateNoteInput) => Promise<void>;
}

export function CreateNoteModal({
  open,
  folders,
  defaultFolderId,
  onClose,
  onCreate,
}: CreateNoteModalProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [folderId, setFolderId] = useState("");
  const [author, setAuthor] = useState("user");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTitle("");
      setContent("");
      const fallbackFolder =
        folders.find((f) => f.id === defaultFolderId)?.id ?? folders[0]?.id ?? "";
      setFolderId(fallbackFolder);
      setAuthor("user");
      setError(null);
      requestAnimationFrame(() => titleRef.current?.focus());
    }
  }, [open, defaultFolderId, folders]);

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

  const submit = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setError("Введите заголовок заметки");
      titleRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        title: trimmed,
        content,
        folder: folderId || undefined,
        author: author.trim() || "user",
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/65 backdrop-blur-[2px] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            void submit();
          }
        }}
        className="w-full max-w-xl rounded-xl bg-[#14161B] border border-white/[0.1] shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#A4AAB4]">
            <StickyNote className="w-3.5 h-3.5 text-[#8792F0]" />
            <span>Новая заметка</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#6E7480] hover:text-[#ECEEF2] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <input
            ref={titleRef}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Заголовок заметки..."
            className="w-full bg-transparent text-[16px] font-semibold text-[#ECEEF2] placeholder:text-[#555A64] focus:outline-none"
          />

          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Напишите заметку, спецификацию, решение или контекст для агентов..."
            rows={7}
            className="w-full bg-transparent text-[13px] leading-relaxed text-[#C5C9D2] placeholder:text-[#555A64] focus:outline-none resize-none font-normal"
          />

          {error && (
            <p className="text-[12px] text-red-400 bg-red-500/10 border border-red-500/20 rounded-md px-2.5 py-1.5">
              {error}
            </p>
          )}
        </div>

        <div className="px-4 py-3 border-t border-white/[0.06] bg-[#101216] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-3">
            {/* Folder picker */}
            <div className="inline-flex items-center gap-1.5 text-[11.5px] text-[#7A808B]">
              <FolderIcon className="w-3.5 h-3.5 text-[#6E7480]" />
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="bg-white/[0.04] border border-white/[0.08] hover:border-white/[0.15] rounded px-2 py-1 text-[11.5px] text-[#D2D6DE] focus:outline-none focus:border-[#5E6AD2] cursor-pointer"
              >
                {folders.length === 0 ? (
                  <option value="general">general</option>
                ) : (
                  folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <AuthorSelector value={author} onChange={setAuthor} />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 rounded-md text-[12px] text-[#8A8F98] hover:text-[#ECEEF2] hover:bg-white/[0.05] transition-colors cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] font-medium text-white bg-[#5E6AD2] hover:bg-[#6B77E0] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <span>{submitting ? "Создание..." : "Создать"}</span>
              <kbd className="text-[10px] font-mono text-white/70 bg-black/20 px-1 rounded">
                ⌘↵
              </kbd>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
