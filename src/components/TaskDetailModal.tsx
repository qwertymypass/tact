import { Check, MessageSquare, Send, Trash2, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import type { AssigneeType, TaskDetail, TaskPriority, TaskStatus, UpdateTaskInput } from "../types";
import { AuthorSelector } from "./AuthorSelector";
import {
  ASSIGNEE_META,
  AssigneeIcon,
  AuthorBadge,
  PRIORITY_META,
  PriorityIcon,
  STATUS_META,
  StatusIcon,
  formatRelativeTime,
} from "./Badges";

interface TaskDetailModalProps {
  detail: TaskDetail | null;
  loading: boolean;
  onClose: () => void;
  onUpdate: (id: string, input: UpdateTaskInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onAddComment: (taskId: string, body: string, author: string) => Promise<void>;
}

const STATUSES: TaskStatus[] = ["todo", "in_progress", "done"];
const PRIORITIES: TaskPriority[] = ["low", "medium", "high"];
const ASSIGNEE_TYPES: AssigneeType[] = ["agent", "human", "any"];

export function TaskDetailModal({
  detail,
  loading,
  onClose,
  onUpdate,
  onDelete,
  onAddComment,
}: TaskDetailModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [project, setProject] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [commentBody, setCommentBody] = useState("");
  const [commentAuthor, setCommentAuthor] = useState("user");
  const [postingComment, setPostingComment] = useState(false);

  const task = detail?.task;

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setProject(task.project);
      setDirty(false);
      setConfirmDelete(false);
    }
  }, [task?.id, task?.updated_at]);

  useEffect(() => {
    if (!detail) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detail, onClose]);

  if (!detail && !loading) return null;

  const saveEdits = async () => {
    if (!task || !dirty) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;
    setSaving(true);
    try {
      await onUpdate(task.id, {
        title: trimmedTitle,
        description,
        project: project.trim() || "general",
      });
      setDirty(false);
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1400);
    } finally {
      setSaving(false);
    }
  };

  const handleCommentSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!task) return;
    const body = commentBody.trim();
    if (!body) return;
    setPostingComment(true);
    try {
      await onAddComment(task.id, body, commentAuthor);
      setCommentBody("");
    } finally {
      setPostingComment(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="w-full max-w-xl h-full bg-[#121318] border-l border-white/[0.08] shadow-[-20px_0_60px_rgba(0,0,0,0.65)] flex flex-col">
        {loading && !task ? (
          <div className="flex-1 flex items-center justify-center text-[13px] text-[#7A808B]">
            Загрузка задачи...
          </div>
        ) : task ? (
          <>
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="text-[12px] font-mono font-medium text-[#8A8F98] bg-white/[0.05] px-2 py-0.5 rounded border border-white/[0.07]">
                  {task.id}
                </span>
                <span className="text-[11.5px] text-[#5F6570]">
                  Обновлено {formatRelativeTime(task.updated_at)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => void onDelete(task.id)}
                    className="px-2 py-1 rounded-md text-[11.5px] font-medium bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/30 transition-colors cursor-pointer"
                  >
                    Удалить
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    title="Удалить задачу"
                    className="p-1.5 rounded-md text-[#6E7480] hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  title="Закрыть (Esc)"
                  className="p-1.5 rounded-md text-[#6E7480] hover:text-[#ECEEF2] hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {/* Status + Priority + Project Bar */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Status selector */}
                <div className="inline-flex items-center rounded-lg bg-white/[0.03] border border-white/[0.08] p-0.5">
                  {STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        if (task.status !== st) {
                          void onUpdate(task.id, { status: st });
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer ${
                        task.status === st
                          ? "bg-white/[0.1] text-[#ECEEF2]"
                          : "text-[#7A808B] hover:text-[#D2D6DE]"
                      }`}
                    >
                      <StatusIcon status={st} className="w-3 h-3" />
                      <span>{STATUS_META[st].label}</span>
                    </button>
                  ))}
                </div>

                {/* Priority selector */}
                <div className="inline-flex items-center rounded-lg bg-white/[0.03] border border-white/[0.08] p-0.5">
                  {PRIORITIES.map((pr) => (
                    <button
                      key={pr}
                      type="button"
                      onClick={() => {
                        if (task.priority !== pr) {
                          void onUpdate(task.id, { priority: pr });
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer ${
                        task.priority === pr
                          ? "bg-white/[0.1] text-[#ECEEF2]"
                          : "text-[#7A808B] hover:text-[#D2D6DE]"
                      }`}
                    >
                      <PriorityIcon priority={pr} className="w-3 h-3" />
                      <span>{PRIORITY_META[pr].label}</span>
                    </button>
                  ))}
                </div>

                {/* Project inline field */}
                <input
                  type="text"
                  value={project}
                  onChange={(e) => {
                    setProject(e.target.value);
                    setDirty(true);
                  }}
                  onBlur={() => void saveEdits()}
                  aria-label="Папка"
                  className="w-28 px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.08] text-[11.5px] text-[#C5C9D2] focus:outline-none focus:border-[#5E6AD2]"
                />
              </div>

              {/* Assignee Type Selector */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {ASSIGNEE_TYPES.map((at) => (
                  <button
                    key={at}
                    type="button"
                    onClick={() => {
                      if (task.assignee_type !== at) {
                        void onUpdate(task.id, { assignee_type: at });
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium border transition-colors cursor-pointer ${
                      task.assignee_type === at
                        ? ASSIGNEE_META[at].badgeClass
                        : "bg-white/[0.02] border-white/[0.07] text-[#7A808B] hover:text-[#D2D6DE] hover:border-white/[0.14]"
                    }`}
                  >
                    <AssigneeIcon assigneeType={at} className="w-3.5 h-3.5" />
                    <span>{ASSIGNEE_META[at].label}</span>
                  </button>
                ))}
              </div>

              {/* Editable Title & Description */}
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setDirty(true);
                  }}
                  onBlur={() => void saveEdits()}
                  className="w-full bg-transparent text-[17px] font-semibold tracking-[-0.015em] text-[#F1F3F6] focus:outline-none"
                />

                <textarea
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setDirty(true);
                  }}
                  onBlur={() => void saveEdits()}
                  placeholder="Добавьте описание..."
                  rows={4}
                  className="w-full rounded-lg bg-white/[0.02] border border-white/[0.06] focus:border-white/[0.16] p-3 text-[13px] leading-relaxed text-[#C5C9D2] placeholder:text-[#555A64] focus:outline-none resize-y"
                />

                {(dirty || savedFlash) && (
                  <div className="flex items-center justify-end gap-2">
                    {savedFlash ? (
                      <span className="inline-flex items-center gap-1 text-[11.5px] text-emerald-400">
                        <Check className="w-3.5 h-3.5" /> Сохранено
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void saveEdits()}
                        className="px-2.5 py-1 rounded-md text-[11.5px] font-medium bg-[#5E6AD2] hover:bg-[#6B77E0] text-white transition-colors cursor-pointer"
                      >
                        {saving ? "Сохранение..." : "Сохранить"}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Comments / Handoff Activity Feed */}
              <div className="pt-3 border-t border-white/[0.07] space-y-3">
                <div className="flex items-center gap-2 text-[12px] font-medium text-[#8A8F98]">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Комментарии и передача агентам</span>
                  <span className="font-mono text-[11px] text-[#666C76]">
                    ({detail?.comments.length ?? 0})
                  </span>
                </div>

                {detail && detail.comments.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-white/[0.07] px-4 py-5 text-center text-[12px] text-[#616773]">
                    Комментариев пока нет. Оставьте заметку или дайте Claude Code, OpenCode или Antigravity добавить обновление через MCP.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {detail?.comments.map((comment) => (
                      <div
                        key={comment.id}
                        className="rounded-lg bg-[#171920] border border-white/[0.06] px-3.5 py-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <AuthorBadge author={comment.author} />
                          <span
                            className="text-[11px] text-[#616773]"
                            title={new Date(comment.created_at).toLocaleString()}
                          >
                            {formatRelativeTime(comment.created_at)}
                          </span>
                        </div>
                        <p className="text-[13px] leading-relaxed text-[#D5D9E1] whitespace-pre-wrap break-words">
                          {comment.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Add Comment Composer */}
            <form
              onSubmit={handleCommentSubmit}
              className="p-4 border-t border-white/[0.07] bg-[#0F1015] space-y-2.5 shrink-0"
            >
              <textarea
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    void handleCommentSubmit();
                  }
                }}
                placeholder="Напишите комментарий или контекст для агента..."
                rows={2}
                className="w-full rounded-lg bg-[#16181F] border border-white/[0.08] focus:border-[#5E6AD2] px-3 py-2 text-[13px] text-[#ECEEF2] placeholder:text-[#5C616B] focus:outline-none resize-none"
              />
              <div className="flex items-center justify-between gap-2">
                <AuthorSelector
                  value={commentAuthor}
                  onChange={setCommentAuthor}
                  label="От имени"
                  compact
                />

                <button
                  type="submit"
                  disabled={postingComment || !commentBody.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium text-white bg-[#5E6AD2] hover:bg-[#6B77E0] disabled:opacity-45 transition-colors cursor-pointer"
                >
                  <Send className="w-3 h-3" />
                  <span>{postingComment ? "Отправка..." : "Отправить"}</span>
                  <kbd className="text-[10px] font-mono text-white/70 bg-black/20 px-1 rounded">
                    ⌘↵
                  </kbd>
                </button>
              </div>
            </form>
          </>
        ) : null}
      </aside>
    </div>
  );
}
