import { invoke } from "@tauri-apps/api/core";
import type {
  AssigneeType,
  Comment,
  CreateNoteInput,
  CreateTaskInput,
  Folder,
  McpStatus,
  Note,
  Task,
  TaskDetail,
  TaskStatus,
  UpdateNoteInput,
  UpdateTaskInput,
} from "./types";

export const api = {
  getTasks(
    project?: string | null,
    status?: TaskStatus | null,
    assigneeType?: AssigneeType | null
  ): Promise<Task[]> {
    return invoke<Task[]>("get_tasks", {
      project: project && project !== "all" ? project : null,
      status: status ?? null,
      assigneeType: assigneeType ?? null,
    });
  },

  getTaskDetail(id: string): Promise<TaskDetail> {
    return invoke<TaskDetail>("get_task_detail", { id });
  },

  createTask(input: CreateTaskInput): Promise<Task> {
    return invoke<Task>("create_task", { input });
  },

  updateTaskStatus(id: string, status: TaskStatus): Promise<Task> {
    return invoke<Task>("update_task_status", { id, status });
  },

  updateTask(id: string, input: UpdateTaskInput): Promise<Task> {
    return invoke<Task>("update_task", { id, input });
  },

  deleteTask(id: string): Promise<void> {
    return invoke<void>("delete_task", { id });
  },

  addComment(taskId: string, body: string, author?: string): Promise<Comment> {
    return invoke<Comment>("add_comment", {
      taskId,
      body,
      author: author ?? "user",
    });
  },

  getProjects(): Promise<string[]> {
    return invoke<string[]>("get_projects");
  },

  getFolders(): Promise<Folder[]> {
    return invoke<Folder[]>("get_folders");
  },

  createFolder(name: string): Promise<Folder> {
    return invoke<Folder>("create_folder", { name });
  },

  renameFolder(id: string, name: string): Promise<Folder> {
    return invoke<Folder>("rename_folder", { id, name });
  },

  deleteFolder(id: string): Promise<void> {
    return invoke<void>("delete_folder", { id });
  },

  getNotes(folder?: string | null, author?: string | null): Promise<Note[]> {
    return invoke<Note[]>("get_notes", {
      folder: folder && folder !== "all" ? folder : null,
      author: author && author !== "all" ? author : null,
    });
  },

  getNote(id: string): Promise<Note> {
    return invoke<Note>("get_note", { id });
  },

  createNote(input: CreateNoteInput): Promise<Note> {
    return invoke<Note>("create_note", { input });
  },

  updateNote(id: string, input: UpdateNoteInput): Promise<Note> {
    return invoke<Note>("update_note", { id, input });
  },

  deleteNote(id: string): Promise<void> {
    return invoke<void>("delete_note", { id });
  },

  getMcpStatus(): Promise<McpStatus> {
    return invoke<McpStatus>("get_mcp_status");
  },
};
