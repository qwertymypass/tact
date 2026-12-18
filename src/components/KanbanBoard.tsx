import { Plus } from "lucide-react";
import { useState, type DragEvent } from "react";
import type { Task, TaskStatus } from "../types";
import { STATUS_META, StatusIcon } from "./Badges";
import { TaskCard } from "./TaskCard";

interface KanbanBoardProps {
  tasks: Task[];
  onSelectTask: (task: Task) => void;
  onStatusChange: (taskId: string, nextStatus: TaskStatus) => void;
  onQuickCreate: () => void;
}

const COLUMNS: TaskStatus[] = ["todo", "in_progress", "done"];

export function KanbanBoard({
  tasks,
  onSelectTask,
  onStatusChange,
  onQuickCreate,
}: KanbanBoardProps) {
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);

  const handleDragStart = (e: DragEvent<HTMLDivElement>, task: Task) => {
    setDraggingTaskId(task.id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", task.id);
  };

  const handleDragEnd = () => {
    setDraggingTaskId(null);
    setDragOverColumn(null);
  };

  const handleDragOver = (e: DragEvent<HTMLElement>, status: TaskStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverColumn !== status) {
      setDragOverColumn(status);
    }
  };

  const handleDrop = (e: DragEvent<HTMLElement>, targetStatus: TaskStatus) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData("text/plain") || draggingTaskId;
    setDraggingTaskId(null);
    setDragOverColumn(null);

    if (!taskId) return;
    const task = tasks.find((t) => t.id === taskId);
    if (task && task.status !== targetStatus) {
      onStatusChange(taskId, targetStatus);
    }
  };

  return (
    <main className="flex-1 min-h-0 overflow-hidden px-5 py-4">
      <div className="h-full grid grid-cols-3 gap-4">
        {COLUMNS.map((status) => {
          const columnTasks = tasks.filter((t) => t.status === status);
          const meta = STATUS_META[status];
          const isDropTarget = dragOverColumn === status;

          return (
            <section
              key={status}
              onDragOver={(e) => handleDragOver(e, status)}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDragOverColumn((curr) => (curr === status ? null : curr));
                }
              }}
              onDrop={(e) => handleDrop(e, status)}
              className={`flex flex-col min-h-0 rounded-xl border transition-colors ${
                isDropTarget
                  ? "bg-[#5E6AD2]/[0.05] border-[#5E6AD2]/45"
                  : "bg-[#101116]/70 border-white/[0.06]"
              }`}
            >
              {/* Column Header */}
              <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-white/[0.05] shrink-0">
                <div className="flex items-center gap-2">
                  <StatusIcon status={status} className="w-3.5 h-3.5" />
                  <h2 className="text-[12.5px] font-medium text-[#D8DCE3]">
                    {meta.label}
                  </h2>
                  <span className="text-[11px] font-mono text-[#6E7480] bg-white/[0.04] px-1.5 py-0.2 rounded tabular-nums">
                    {columnTasks.length}
                  </span>
                </div>
                {status === "todo" && (
                  <button
                    type="button"
                    onClick={onQuickCreate}
                    title="Новая задача (⌘N)"
                    className="p-1 rounded text-[#6E7480] hover:text-[#ECEEF2] hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Cards List */}
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                {columnTasks.length === 0 ? (
                  <div className="h-24 rounded-lg border border-dashed border-white/[0.06] flex items-center justify-center text-[12px] text-[#565B65]">
                    {isDropTarget ? "Перетащите сюда" : "Нет задач"}
                  </div>
                ) : (
                  columnTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onSelect={onSelectTask}
                      onStatusChange={onStatusChange}
                      onDragStart={handleDragStart}
                      onDragEnd={handleDragEnd}
                      isDragging={draggingTaskId === task.id}
                    />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
