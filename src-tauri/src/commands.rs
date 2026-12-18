use std::sync::RwLock;

use tauri::{AppHandle, Emitter, State};

use crate::db::Database;
use crate::models::{
    Comment, CreateNoteInput, CreateTaskInput, Folder, McpStatus, Note, Task, TaskDetail,
    TasksUpdatedEvent, UpdateNoteInput, UpdateTaskInput,
};

pub struct AppState {
    pub db: Database,
    pub mcp_status: RwLock<McpStatus>,
}

fn emit_tasks_updated(app: &AppHandle, reason: &str, task_id: Option<String>) {
    let _ = app.emit(
        "tasks-updated",
        TasksUpdatedEvent {
            reason: reason.to_string(),
            task_id,
        },
    );
}

#[tauri::command]
pub async fn get_tasks(
    state: State<'_, AppState>,
    project: Option<String>,
    status: Option<String>,
    assignee_type: Option<String>,
) -> Result<Vec<Task>, String> {
    state
        .db
        .list_tasks(project, status, assignee_type)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_task_detail(
    state: State<'_, AppState>,
    id: String,
) -> Result<TaskDetail, String> {
    state
        .db
        .get_task_detail(&id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_task(
    app: AppHandle,
    state: State<'_, AppState>,
    input: CreateTaskInput,
) -> Result<Task, String> {
    let task = state
        .db
        .create_task(input)
        .await
        .map_err(|e| e.to_string())?;
    emit_tasks_updated(&app, "ui:create_task", Some(task.id.clone()));
    Ok(task)
}

#[tauri::command]
pub async fn update_task_status(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    status: String,
) -> Result<Task, String> {
    let detail = state
        .db
        .update_task_status_with_summary(&id, &status, None, None, None)
        .await
        .map_err(|e| e.to_string())?;
    emit_tasks_updated(&app, "ui:update_task_status", Some(detail.task.id.clone()));
    Ok(detail.task)
}

#[tauri::command]
pub async fn update_task(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    input: UpdateTaskInput,
) -> Result<Task, String> {
    let task = state
        .db
        .update_task(&id, input)
        .await
        .map_err(|e| e.to_string())?;
    emit_tasks_updated(&app, "ui:update_task", Some(task.id.clone()));
    Ok(task)
}

#[tauri::command]
pub async fn delete_task(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    state
        .db
        .delete_task(&id)
        .await
        .map_err(|e| e.to_string())?;
    emit_tasks_updated(&app, "ui:delete_task", Some(id));
    Ok(())
}

#[tauri::command]
pub async fn add_comment(
    app: AppHandle,
    state: State<'_, AppState>,
    task_id: String,
    body: String,
    author: Option<String>,
) -> Result<Comment, String> {
    let comment = state
        .db
        .add_comment(&task_id, &body, author, "user")
        .await
        .map_err(|e| e.to_string())?;
    emit_tasks_updated(&app, "ui:add_comment", Some(comment.task_id.clone()));
    Ok(comment)
}

#[tauri::command]
pub async fn get_projects(state: State<'_, AppState>) -> Result<Vec<String>, String> {
    state
        .db
        .list_projects()
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_folders(state: State<'_, AppState>) -> Result<Vec<Folder>, String> {
    state
        .db
        .list_folders()
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
) -> Result<Folder, String> {
    let folder = state
        .db
        .create_folder(&name)
        .await
        .map_err(|e| e.to_string())?;
    emit_tasks_updated(&app, "ui:create_folder", Some(folder.id.clone()));
    Ok(folder)
}

#[tauri::command]
pub async fn rename_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    name: String,
) -> Result<Folder, String> {
    let folder = state
        .db
        .rename_folder(&id, &name)
        .await
        .map_err(|e| e.to_string())?;
    emit_tasks_updated(&app, "ui:rename_folder", Some(folder.id.clone()));
    Ok(folder)
}

#[tauri::command]
pub async fn delete_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    state
        .db
        .delete_folder(&id)
        .await
        .map_err(|e| e.to_string())?;
    emit_tasks_updated(&app, "ui:delete_folder", Some(id));
    Ok(())
}

#[tauri::command]
pub async fn get_notes(
    state: State<'_, AppState>,
    folder: Option<String>,
    author: Option<String>,
) -> Result<Vec<Note>, String> {
    state
        .db
        .list_notes(folder, author)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_note(state: State<'_, AppState>, id: String) -> Result<Note, String> {
    state
        .db
        .get_note(&id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_note(
    app: AppHandle,
    state: State<'_, AppState>,
    input: CreateNoteInput,
) -> Result<Note, String> {
    let note = state
        .db
        .create_note(input, "user")
        .await
        .map_err(|e| e.to_string())?;
    emit_tasks_updated(&app, "ui:create_note", Some(note.id.clone()));
    Ok(note)
}

#[tauri::command]
pub async fn update_note(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    input: UpdateNoteInput,
) -> Result<Note, String> {
    let note = state
        .db
        .update_note(&id, input, None)
        .await
        .map_err(|e| e.to_string())?;
    emit_tasks_updated(&app, "ui:update_note", Some(note.id.clone()));
    Ok(note)
}

#[tauri::command]
pub async fn delete_note(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    state
        .db
        .delete_note(&id)
        .await
        .map_err(|e| e.to_string())?;
    emit_tasks_updated(&app, "ui:delete_note", Some(id));
    Ok(())
}

#[tauri::command]
pub fn get_mcp_status(state: State<'_, AppState>) -> Result<McpStatus, String> {
    state
        .mcp_status
        .read()
        .map(|s| s.clone())
        .map_err(|_| "Failed to read MCP status".to_string())
}
