import { MessageSquare } from "lucide-react";
import type { DragEvent } from "react";
import type { Task, TaskStatus } from "../types";
import {
  AssigneeBadge,
  PRIORITY_META,
  PriorityIcon,
  STATUS_META,
  StatusIcon,
  formatRelativeTime,
} from "./Badges";

interface TaskCardProps {
  task: Task;
  onSelect: (task: Task) => void;
  onStatusChange: (taskId: string, nextStatus: TaskStatus) => void;
  onDragStart: (e: DragEvent<HTMLDivElement>, task: Task) => void;
  onDragEnd: () => void;
  isDragging: boolean;
}

const STATUS_CYCLE: Record<TaskStatus, TaskStatus> = {
  todo: "in_progress",
  in_progress: "done",
  done: "todo",
};

export function TaskCard({
  task,
  onSelect,
  onStatusChange,
  onDragStart,
  onDragEnd,
  isDragging,
}: TaskCardProps) {
  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, task)}
      onDragEnd={onDragEnd}
      onClick={() => onSelect(task)}
      className={`group rounded-lg bg-[#15171C] hover:bg-[#191B22] border border-white/[0.07] hover:border-white/[0.15] px-3.5 py-3 transition-all cursor-pointer select-none ${
        isDragging ? "opacity-40 scale-[0.98]" : "opacity-100"
      }`}
    >
      {/* Top Row: ID + quick status toggle + priority */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            title={`Переместить в «${STATUS_META[STATUS_CYCLE[task.status]].label}»`}
            onClick={(e) => {
              e.stopPropagation();
              onStatusChange(task.id, STATUS_CYCLE[task.status]);
            }}
            className="p-0.5 -m-0.5 rounded hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
          >
            <StatusIcon status={task.status} className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono text-[#7C828D] tracking-tight">
            {task.id}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Inline status selector revealed on hover */}
          <select
            aria-label="Изменить статус"
            value={task.status}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              e.stopPropagation();
              onStatusChange(task.id, e.target.value as TaskStatus);
            }}
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 bg-[#101216] border border-white/[0.1] rounded px-1.5 py-0.5 text-[10.5px] text-[#B4B9C2] focus:outline-none focus:border-[#5E6AD2] transition-opacity cursor-pointer"
          >
            <option value="todo">{STATUS_META.todo.label}</option>
            <option value="in_progress">{STATUS_META.in_progress.label}</option>
            <option value="done">{STATUS_META.done.label}</option>
          </select>

          <span title={`Приоритет: ${PRIORITY_META[task.priority].label}`} className="shrink-0">
            <PriorityIcon priority={task.priority} className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>

      {/* Title */}
      <h3 className="text-[13.5px] font-medium leading-[1.38] text-[#ECEEF2] line-clamp-2 mb-2.5">
        {task.title}
      </h3>

      {/* Footer: Project Badge + Assignee Badge + Comment Count + Updated */}
      <div className="flex items-center justify-between gap-2 text-[11px] text-[#7A808B]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.06] text-[#9BA1AC] font-medium truncate max-w-[100px]">
            {task.project}
          </span>
          <AssigneeBadge assigneeType={task.assignee_type} compact />
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {task.comment_count > 0 && (
            <span
              className="inline-flex items-center gap-1 text-[#A4AAB4]"
              title={`Комментариев: ${task.comment_count}`}
            >
              <MessageSquare className="w-3 h-3 text-[#7A808B]" />
              <span className="tabular-nums">{task.comment_count}</span>
            </span>
          )}
          <span className="text-[10.5px] text-[#5E636D]">
            {formatRelativeTime(task.updated_at)}
          </span>
        </div>
      </div>
    </div>
  );
}
