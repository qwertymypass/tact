import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AssigneeType, CreateTaskInput, TaskPriority } from "../types";
import { ASSIGNEE_META, AssigneeIcon, PRIORITY_META, PriorityIcon } from "./Badges";

interface CreateTaskModalProps {
  open: boolean;
  defaultProject: string;
  defaultAssignee?: AssigneeType;
  projects: string[];
  onClose: () => void;
  onCreate: (input: CreateTaskInput) => Promise<void>;
}

const PRIORITIES: TaskPriority[] = ["low", "medium", "high"];
const ASSIGNEE_TYPES: AssigneeType[] = ["agent", "human", "any"];

export function CreateTaskModal({
  open,
  defaultProject,
  defaultAssignee = "any",
  projects,
  onClose,
  onCreate,
}: CreateTaskModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [project, setProject] = useState(defaultProject);
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [assigneeType, setAssigneeType] = useState<AssigneeType>(defaultAssignee);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTitle("");
      setDescription("");
      setProject(defaultProject === "all" ? "general" : defaultProject);
      setPriority("medium");
      setAssigneeType(defaultAssignee);
      setError(null);
      requestAnimationFrame(() => titleRef.current?.focus());
    }
  }, [open, defaultProject, defaultAssignee]);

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
      setError("Введите название задачи");
      titleRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        title: trimmed,
        description: description.trim() || undefined,
        project: project.trim() || "general",
        priority,
        assignee_type: assigneeType,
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

  const projectSuggestions = Array.from(new Set(["general", ...projects]));

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/65 backdrop-blur-[2px] px-4"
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
        className="w-full max-w-lg rounded-xl bg-[#14161B] border border-white/[0.1] shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
          <span className="text-[12.5px] font-medium text-[#A4AAB4]">Новая задача</span>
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
            placeholder="Название задачи..."
            className="w-full bg-transparent text-[15px] font-medium text-[#ECEEF2] placeholder:text-[#555A64] focus:outline-none"
          />

          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Добавьте контекст, критерии готовности или заметки для агентов..."
            rows={4}
            className="w-full bg-transparent text-[13px] leading-relaxed text-[#C5C9D2] placeholder:text-[#555A64] focus:outline-none resize-none"
          />

          {/* Assignee Type Selector */}
          <div className="pt-1 flex items-center gap-1.5 flex-wrap">
            {ASSIGNEE_TYPES.map((at) => (
              <button
                key={at}
                type="button"
                onClick={() => setAssigneeType(at)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium border transition-colors cursor-pointer ${
                  assigneeType === at
                    ? ASSIGNEE_META[at].badgeClass
                    : "bg-white/[0.02] border-white/[0.07] text-[#7A808B] hover:text-[#D2D6DE] hover:border-white/[0.14]"
                }`}
              >
                <AssigneeIcon assigneeType={at} className="w-3.5 h-3.5" />
                <span>{ASSIGNEE_META[at].label}</span>
              </button>
            ))}
          </div>

          {error && (
            <p className="text-[12px] text-red-400 bg-red-500/10 border border-red-500/20 rounded-md px-2.5 py-1.5">
              {error}
            </p>
          )}
        </div>

        <div className="px-4 py-3 border-t border-white/[0.06] bg-[#101216] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {/* Project input */}
            <div className="relative">
              <input
                list="tact-projects-list"
                value={project}
                onChange={(e) => setProject(e.target.value)}
                placeholder="general"
                className="w-32 px-2.5 py-1 rounded-md bg-white/[0.04] border border-white/[0.08] text-[12px] text-[#D2D6DE] placeholder:text-[#666C76] focus:outline-none focus:border-[#5E6AD2]"
              />
              <datalist id="tact-projects-list">
                {projectSuggestions.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>

            {/* Priority pills */}
            <div className="flex items-center rounded-md bg-white/[0.03] border border-white/[0.08] p-0.5">
              {PRIORITIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11.5px] font-medium transition-colors cursor-pointer ${
                    priority === p
                      ? "bg-white/[0.1] text-[#ECEEF2]"
                      : "text-[#7A808B] hover:text-[#C5C9D2]"
                  }`}
                >
                  <PriorityIcon priority={p} className="w-3 h-3" />
                  <span>{PRIORITY_META[p].label}</span>
                </button>
              ))}
            </div>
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
              <span>{submitting ? "Создание..." : "Создать задачу"}</span>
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
