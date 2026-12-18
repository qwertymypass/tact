import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import { BulletList } from "@tiptap/extension-list";
import Placeholder from "@tiptap/extension-placeholder";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  ArrowLeft,
  Check,
  Highlighter,
  Paperclip,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import type { Note, UpdateNoteInput } from "../types";
import { noteContentToHtml } from "../utils/noteContent";
import { AuthorSelector } from "./AuthorSelector";
import { AuthorBadge } from "./Badges";

interface NoteEditorProps {
  note: Note;
  onBack: () => void;
  onUpdate: (id: string, input: UpdateNoteInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const HIGHLIGHT_COLORS = [
  { id: "teal", label: "Бирюзовый", dot: "#2DD4BF", bg: "rgba(45, 212, 191, 0.26)" },
  { id: "purple", label: "Фиолетовый", dot: "#A78BFA", bg: "rgba(167, 139, 250, 0.28)" },
  { id: "pink", label: "Розовый", dot: "#F472B6", bg: "rgba(244, 114, 182, 0.26)" },
  { id: "orange", label: "Оранжевый", dot: "#FB923C", bg: "rgba(251, 146, 60, 0.26)" },
  { id: "yellow", label: "Жёлтый", dot: "#FACC15", bg: "rgba(250, 204, 21, 0.24)" },
] as const;

const NotesBulletList = BulletList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      listStyle: {
        default: "disc",
        parseHTML: (element: HTMLElement) =>
          element.getAttribute("data-list-style") || "disc",
        renderHTML: (attributes: Record<string, unknown>) => ({
          "data-list-style": (attributes.listStyle as string) || "disc",
        }),
      },
    };
  },
});

function ChecklistIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className}>
      <circle cx="5.2" cy="6.2" r="2.7" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M4.1 6.2l0.8 0.8 1.5-1.6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.2 6.2h6.8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="5.2" cy="13.8" r="2.7" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M10.2 13.8h6.8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function formatRussianDate(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "";
  return new Date(ts).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function NoteEditor({
  note,
  onBack,
  onUpdate,
  onDelete,
}: NoteEditorProps) {
  // Component is keyed by note.id, so noteId is immutable for this instance
  const noteId = note.id;

  const [title, setTitle] = useState(note.title);
  const [author, setAuthor] = useState(note.author);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [highlightColor, setHighlightColor] = useState<(typeof HIGHLIGHT_COLORS)[number]>(
    HIGHLIGHT_COLORS[0]
  );
  // Trigger toolbar re-render on selection / transaction updates
  const [, setEditorTick] = useState(0);

  const formatMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHydratingRef = useRef(false);
  const inFlightSavesRef = useRef(0);

  const dirtyRef = useRef(false);
  const titleRef = useRef(note.title);
  titleRef.current = title;
  const authorRef = useRef(note.author);
  authorRef.current = author;
  const latestHtmlRef = useRef(noteContentToHtml(note.content));

  const saveChangesRef = useRef<(force?: boolean) => Promise<void>>(async () => {});

  const scheduleAutosave = useCallback(() => {
    dirtyRef.current = true;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      void saveChangesRef.current();
    }, 600);
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        bulletList: false,
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          HTMLAttributes: {
            rel: "noopener noreferrer",
            target: "_blank",
          },
        },
      }),
      NotesBulletList,
      Highlight.configure({ multicolor: true }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Image.configure({
        allowBase64: true,
        HTMLAttributes: {
          class: "tact-note-image",
        },
      }),
      Placeholder.configure({
        placeholder: "Начните писать заметку...",
      }),
    ],
    content: noteContentToHtml(note.content),
    editorProps: {
      attributes: {
        class: "tact-notes-editor focus:outline-none min-h-[420px] pb-16",
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (isHydratingRef.current) return;
      latestHtmlRef.current = ed.isEmpty ? "" : ed.getHTML();
      scheduleAutosave();
      setEditorTick((t) => t + 1);
    },
    onSelectionUpdate: () => {
      setEditorTick((t) => t + 1);
    },
  });

  const editorRef = useRef(editor);
  editorRef.current = editor;

  const saveChanges = useCallback(
    async (force = false) => {
      if (!force && !dirtyRef.current) return;

      const trimmedTitle = titleRef.current.trim();
      if (!trimmedTitle) return;

      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }

      const currentEditor = editorRef.current;
      const html =
        currentEditor && !currentEditor.isDestroyed
          ? currentEditor.isEmpty
            ? ""
            : currentEditor.getHTML()
          : latestHtmlRef.current;
      latestHtmlRef.current = html;
      const normalizedAuthor = authorRef.current.trim() || "user";

      dirtyRef.current = false;
      inFlightSavesRef.current += 1;
      try {
        await onUpdate(noteId, {
          title: trimmedTitle,
          content: html,
          author: normalizedAuthor,
          updated_by: normalizedAuthor,
        });
      } finally {
        inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      }
    },
    [noteId, onUpdate]
  );
  saveChangesRef.current = saveChanges;

  // Sync external updates (e.g., from AI agents over MCP) only when idle with no local/in-flight edits
  useEffect(() => {
    if (!dirtyRef.current && inFlightSavesRef.current === 0) {
      setTitle(note.title);
      titleRef.current = note.title;
      setAuthor(note.author);
      authorRef.current = note.author;
      if (editor && !editor.isDestroyed) {
        const nextHtml = noteContentToHtml(note.content);
        latestHtmlRef.current = nextHtml;
        if (editor.getHTML() !== nextHtml) {
          isHydratingRef.current = true;
          editor.commands.setContent(nextHtml, { emitUpdate: false });
          isHydratingRef.current = false;
        }
      }
    }
  }, [note.updated_at, note.title, note.content, note.author, editor]);

  // Flush unsaved changes to THIS noteId on unmount
  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      if (dirtyRef.current) {
        void saveChangesRef.current();
      }
    };
  }, []);

  // Close Aa popover on outside click or Escape
  useEffect(() => {
    if (!formatMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        formatMenuRef.current &&
        !formatMenuRef.current.contains(e.target as Node)
      ) {
        setFormatMenuOpen(false);
        setColorPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFormatMenuOpen(false);
        setColorPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [formatMenuOpen]);

  // Cmd+S / Ctrl+S manual save + Shift+Cmd+L checklist shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveChanges(true);
      } else if (
        (e.metaKey || e.ctrlKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === "l"
      ) {
        e.preventDefault();
        editorRef.current?.chain().focus().toggleTaskList().run();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [saveChanges]);

  const handleAttachImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !editor) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        editor.chain().focus().setImage({ src: reader.result, alt: file.name }).run();
      }
    };
    reader.readAsDataURL(file);
  };

  const applyBulletListStyle = (style: "disc" | "dash") => {
    if (!editor) return;
    const isBullet = editor.isActive("bulletList");
    const currentStyle =
      (editor.getAttributes("bulletList").listStyle as string) || "disc";

    if (isBullet && currentStyle === style) {
      editor.chain().focus().toggleBulletList().run();
    } else if (isBullet) {
      editor.chain().focus().updateAttributes("bulletList", { listStyle: style }).run();
    } else {
      editor
        .chain()
        .focus()
        .toggleBulletList()
        .updateAttributes("bulletList", { listStyle: style })
        .run();
    }
  };

  const applyParagraphStyle = () => {
    if (!editor) return;
    if (editor.isActive("codeBlock")) {
      editor.chain().focus().toggleCodeBlock().run();
    } else if (editor.isActive("bulletList")) {
      editor.chain().focus().toggleBulletList().run();
    } else if (editor.isActive("orderedList")) {
      editor.chain().focus().toggleOrderedList().run();
    } else if (editor.isActive("taskList")) {
      editor.chain().focus().toggleTaskList().run();
    } else {
      editor.chain().focus().setParagraph().run();
    }
  };

  const isTitle = editor?.isActive("heading", { level: 1 }) ?? false;
  const isHeading = editor?.isActive("heading", { level: 2 }) ?? false;
  const isSubheading = editor?.isActive("heading", { level: 3 }) ?? false;
  const isMono = editor?.isActive("codeBlock") ?? false;
  const isDiscList =
    (editor?.isActive("bulletList") ?? false) &&
    ((editor?.getAttributes("bulletList").listStyle as string) || "disc") === "disc";
  const isDashList =
    (editor?.isActive("bulletList") ?? false) &&
    editor?.getAttributes("bulletList").listStyle === "dash";
  const isOrderedList = editor?.isActive("orderedList") ?? false;
  const isTaskList = editor?.isActive("taskList") ?? false;
  const isBlockquote = editor?.isActive("blockquote") ?? false;
  const isBodyText =
    !isTitle &&
    !isHeading &&
    !isSubheading &&
    !isMono &&
    !isDiscList &&
    !isDashList &&
    !isOrderedList &&
    !isTaskList;

  const isBold = editor?.isActive("bold") ?? false;
  const isItalic = editor?.isActive("italic") ?? false;
  const isUnderline = editor?.isActive("underline") ?? false;
  const isStrike = editor?.isActive("strike") ?? false;
  const isHighlight = editor?.isActive("highlight") ?? false;

  return (
    <main className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#0B0C0E]">
      {/* Hidden file picker for paperclip image attachment */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleAttachImage}
        className="hidden"
      />

      {/* macOS Notes-inspired Toolbar */}
      <div className="px-4 py-2 border-b border-white/[0.07] bg-[#0E1015]/85 flex flex-wrap items-center justify-between gap-2 shrink-0 select-none">
        {/* Left: Back */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              void saveChanges().then(onBack);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] text-[#8A8F98] hover:text-[#ECEEF2] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Заметки</span>
          </button>
        </div>

        {/* Center: Apple Notes Pill (Aa + Checklist + Attachment; Tables skipped) */}
        <div ref={formatMenuRef} className="relative flex items-center">
          <div className="inline-flex items-center gap-0.5 rounded-full bg-[#181A20] border border-white/[0.12] p-0.5 shadow-[0_2px_10px_rgba(0,0,0,0.35)]">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setFormatMenuOpen((v) => !v);
                setColorPickerOpen(false);
              }}
              title="Форматирование текста"
              className={`h-7 px-2.5 rounded-full text-[13px] font-medium tracking-[-0.01em] transition-colors cursor-pointer ${
                formatMenuOpen
                  ? "bg-white/[0.16] text-white"
                  : "text-[#D5D9E1] hover:bg-white/[0.08] hover:text-white"
              }`}
            >
              Aa
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleTaskList().run()}
              title="Чеклист (⇧⌘L)"
              className={`h-7 w-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isTaskList
                  ? "bg-[#5E6AD2]/30 text-[#B4BCFA]"
                  : "text-[#C5C9D2] hover:bg-white/[0.08] hover:text-white"
              }`}
            >
              <ChecklistIcon className="w-[17px] h-[17px]" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => fileInputRef.current?.click()}
              title="Прикрепить изображение"
              className="h-7 w-8 rounded-full flex items-center justify-center text-[#C5C9D2] hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
            >
              <Paperclip className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Apple Notes Aa Floating Popover */}
          {formatMenuOpen && (
            <div className="absolute left-1/2 -translate-x-1/2 top-[calc(100%+10px)] z-40 w-[264px] rounded-2xl bg-[#1A1C21]/98 backdrop-blur-xl border border-white/[0.14] shadow-[0_20px_60px_rgba(0,0,0,0.75)] py-2.5 text-[#ECEEF2]">
              {/* Top caret */}
              <div className="w-3 h-3 bg-[#1A1C21] border-l border-t border-white/[0.14] rotate-45 absolute -top-[7px] left-1/2 -translate-x-1/2" />

              {/* Row 1: B I U S | Highlight + Color dot */}
              <div className="px-3 pb-2.5 flex items-center justify-between gap-1">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => editor?.chain().focus().toggleBold().run()}
                    title="Жирный (⌘B)"
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-[15px] font-bold transition-colors cursor-pointer ${
                      isBold
                        ? "bg-white/[0.16] text-white"
                        : "text-[#D5D9E1] hover:bg-white/[0.08]"
                    }`}
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => editor?.chain().focus().toggleItalic().run()}
                    title="Курсив (⌘I)"
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-[15px] italic font-serif transition-colors cursor-pointer ${
                      isItalic
                        ? "bg-white/[0.16] text-white"
                        : "text-[#D5D9E1] hover:bg-white/[0.08]"
                    }`}
                  >
                    I
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => editor?.chain().focus().toggleUnderline().run()}
                    title="Подчёркнутый (⌘U)"
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-[15px] underline underline-offset-2 transition-colors cursor-pointer ${
                      isUnderline
                        ? "bg-white/[0.16] text-white"
                        : "text-[#D5D9E1] hover:bg-white/[0.08]"
                    }`}
                  >
                    U
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => editor?.chain().focus().toggleStrike().run()}
                    title="Зачёркнутый (⇧⌘X)"
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-[15px] line-through transition-colors cursor-pointer ${
                      isStrike
                        ? "bg-white/[0.16] text-white"
                        : "text-[#D5D9E1] hover:bg-white/[0.08]"
                    }`}
                  >
                    S
                  </button>
                </div>

                <div className="h-5 w-px bg-white/[0.12] mx-0.5" />

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() =>
                      editor
                        ?.chain()
                        .focus()
                        .toggleHighlight({ color: highlightColor.bg })
                        .run()
                    }
                    title={`Выделение (${highlightColor.label})`}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                      isHighlight
                        ? "bg-white/[0.16] text-white"
                        : "text-[#D5D9E1] hover:bg-white/[0.08]"
                    }`}
                  >
                    <Highlighter className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setColorPickerOpen((v) => !v)}
                    title="Цвет выделения"
                    className="w-6 h-8 rounded-lg flex items-center justify-center hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full ring-2 ring-white/15"
                      style={{ backgroundColor: highlightColor.dot }}
                    />
                  </button>
                </div>
              </div>

              {/* Optional highlight color palette strip */}
              {colorPickerOpen && (
                <div className="mx-3 mb-2 px-2.5 py-1.5 rounded-xl bg-black/30 border border-white/[0.08] flex items-center justify-between gap-1.5">
                  {HIGHLIGHT_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setHighlightColor(c);
                        setColorPickerOpen(false);
                        editor?.chain().focus().setHighlight({ color: c.bg }).run();
                      }}
                      title={c.label}
                      className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer ${
                        highlightColor.id === c.id ? "ring-2 ring-white/70" : ""
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full"
                        style={{ backgroundColor: c.dot }}
                      />
                    </button>
                  ))}
                </div>
              )}

              <div className="h-px bg-white/[0.1] mx-3 mb-1.5" />

              {/* Row 2: Block & List styles */}
              <div className="px-1.5 space-y-0.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().toggleHeading({ level: 1 }).run();
                    setFormatMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left cursor-pointer"
                >
                  <span className="w-4 flex items-center justify-center shrink-0">
                    {isTitle && <Check className="w-3.5 h-3.5 text-[#ECEEF2]" />}
                  </span>
                  <span className="text-[19px] font-bold tracking-[-0.02em] leading-tight">
                    Название
                  </span>
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().toggleHeading({ level: 2 }).run();
                    setFormatMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left cursor-pointer"
                >
                  <span className="w-4 flex items-center justify-center shrink-0">
                    {isHeading && <Check className="w-3.5 h-3.5 text-[#ECEEF2]" />}
                  </span>
                  <span className="text-[15.5px] font-bold tracking-[-0.01em] leading-tight">
                    Заголовок
                  </span>
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().toggleHeading({ level: 3 }).run();
                    setFormatMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left cursor-pointer"
                >
                  <span className="w-4 flex items-center justify-center shrink-0">
                    {isSubheading && <Check className="w-3.5 h-3.5 text-[#ECEEF2]" />}
                  </span>
                  <span className="text-[13.5px] font-semibold leading-tight">
                    Подзаголовок
                  </span>
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    applyParagraphStyle();
                    setFormatMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left cursor-pointer"
                >
                  <span className="w-4 flex items-center justify-center shrink-0">
                    {isBodyText && <Check className="w-3.5 h-3.5 text-[#ECEEF2]" />}
                  </span>
                  <span className="text-[13.5px] font-normal text-[#E2E5EC]">
                    Основной текст
                  </span>
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().toggleCodeBlock().run();
                    setFormatMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left cursor-pointer"
                >
                  <span className="w-4 flex items-center justify-center shrink-0">
                    {isMono && <Check className="w-3.5 h-3.5 text-[#ECEEF2]" />}
                  </span>
                  <span className="text-[12.5px] font-mono text-[#D5D9E1]">
                    Моноширинный шрифт
                  </span>
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    applyBulletListStyle("disc");
                    setFormatMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left cursor-pointer"
                >
                  <span className="w-4 flex items-center justify-center shrink-0">
                    {isDiscList && <Check className="w-3.5 h-3.5 text-[#ECEEF2]" />}
                  </span>
                  <span className="text-[13.5px] text-[#E2E5EC]">
                    • Маркированный список
                  </span>
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    applyBulletListStyle("dash");
                    setFormatMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left cursor-pointer"
                >
                  <span className="w-4 flex items-center justify-center shrink-0">
                    {isDashList && <Check className="w-3.5 h-3.5 text-[#ECEEF2]" />}
                  </span>
                  <span className="text-[13.5px] text-[#E2E5EC]">
                    — Список с тире
                  </span>
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().toggleOrderedList().run();
                    setFormatMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left cursor-pointer"
                >
                  <span className="w-4 flex items-center justify-center shrink-0">
                    {isOrderedList && <Check className="w-3.5 h-3.5 text-[#ECEEF2]" />}
                  </span>
                  <span className="text-[13.5px] text-[#E2E5EC]">
                    1. Нумерованный список
                  </span>
                </button>
              </div>

              <div className="h-px bg-white/[0.1] mx-3 my-1.5" />

              {/* Row 3: Blockquote */}
              <div className="px-1.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().toggleBlockquote().run();
                    setFormatMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left cursor-pointer"
                >
                  <span className="w-4 flex items-center justify-center shrink-0">
                    {isBlockquote && <Check className="w-3.5 h-3.5 text-[#ECEEF2]" />}
                  </span>
                  <span className="inline-flex items-center gap-2 text-[13.5px] text-[#E2E5EC]">
                    <span className="w-[2px] h-3.5 rounded-full bg-[#8A8F98]" />
                    <span>Блок цитаты</span>
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Author + Delete (stable layout, silent background autosave) */}
        <div className="flex items-center gap-2 shrink-0">
          <AuthorSelector
            value={author}
            onChange={(next) => {
              setAuthor(next);
              authorRef.current = next;
              scheduleAutosave();
            }}
            label="От имени"
            compact
          />

          {confirmDelete ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => void onDelete(note.id)}
                className="px-2 py-1 rounded-md text-[11.5px] font-medium bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/30 transition-colors cursor-pointer"
              >
                Удалить
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-1.5 py-1 rounded-md text-[11.5px] text-[#8A8F98] hover:text-[#ECEEF2] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Удалить заметку"
              className="p-1.5 rounded-md text-[#6E7480] hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Apple Notes-like Writing Surface */}
      <div className="flex-1 min-h-0 overflow-y-auto px-8 py-5">
        <div className="max-w-3xl mx-auto">
          {/* Date + Author Meta Bar (matching macOS Notes subtle date header) */}
          <div className="flex items-center justify-between gap-3 mb-3 text-[12px] text-[#6E7480]">
            <div className="flex items-center gap-2">
              <AuthorBadge author={author || note.author} />
              {note.updated_by &&
                note.updated_by.toLowerCase() !==
                  (author || note.author).toLowerCase() && (
                  <span className="inline-flex items-center gap-1.5 text-[11px]">
                    <span>· ред.</span>
                    <AuthorBadge author={note.updated_by} />
                  </span>
                )}
            </div>
            <span className="tabular-nums text-[#7A808B]">
              {formatRussianDate(note.updated_at)}
            </span>
          </div>

          {/* Note Title */}
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              titleRef.current = e.target.value;
              scheduleAutosave();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                editor?.commands.focus("start");
              }
            }}
            onBlur={() => void saveChanges()}
            placeholder="Название заметки"
            className="w-full bg-transparent text-[26px] font-bold tracking-[-0.025em] text-[#F3F5F8] placeholder:text-[#484D57] focus:outline-none mb-3"
          />

          {/* WYSIWYG Rich-Text Editor */}
          <EditorContent editor={editor} />
        </div>
      </div>
    </main>
  );
}
