export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high";
export type AssigneeType = "agent" | "human" | "any";

export interface Task {
  id: string;
  title: string;
  description: string;
  project: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee_type: AssigneeType;
  created_at: string;
  updated_at: string;
  comment_count: number;
}

export interface Comment {
  id: string;
  task_id: string;
  author: string;
  body: string;
  created_at: string;
}

export interface TaskDetail {
  task: Task;
  comments: Comment[];
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  project?: string;
  priority?: TaskPriority;
  assignee_type?: AssigneeType;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  project?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assignee_type?: AssigneeType;
}

export interface Folder {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  task_count: number;
  note_count: number;
}

export interface Note {
  id: string;
  folder_id: string;
  folder: string;
  title: string;
  content: string;
  author: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface CreateNoteInput {
  title: string;
  content?: string;
  folder?: string;
  author?: string;
}

export interface UpdateNoteInput {
  title?: string;
  content?: string;
  folder?: string;
  author?: string;
  updated_by?: string;
}

export type ActiveView =
  | { kind: "all_tasks" }
  | { kind: "folder_tasks"; folderId: string }
  | { kind: "folder_notes"; folderId: string }
  | { kind: "note"; folderId: string; noteId: string };

export interface McpStatus {
  running: boolean;
  url: string;
  port: number;
  error: string | null;
}

export interface TasksUpdatedPayload {
  reason: string;
  task_id: string | null;
}
