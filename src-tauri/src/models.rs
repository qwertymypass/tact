use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Task {
    pub id: String,
    pub title: String,
    pub description: String,
    pub project: String,
    pub status: String,
    pub priority: String,
    pub assignee_type: String,
    pub created_at: String,
    pub updated_at: String,
    #[sqlx(default)]
    pub comment_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Comment {
    pub id: String,
    pub task_id: String,
    pub author: String,
    pub body: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskDetail {
    pub task: Task,
    pub comments: Vec<Comment>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateTaskInput {
    pub title: String,
    pub description: Option<String>,
    pub project: Option<String>,
    pub priority: Option<String>,
    pub assignee_type: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateTaskInput {
    pub title: Option<String>,
    pub description: Option<String>,
    pub project: Option<String>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub assignee_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Folder {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
    #[sqlx(default)]
    pub task_count: i64,
    #[sqlx(default)]
    pub note_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Note {
    pub id: String,
    pub folder_id: String,
    pub folder: String,
    pub title: String,
    pub content: String,
    pub author: String,
    pub updated_by: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateNoteInput {
    pub title: String,
    pub content: Option<String>,
    pub folder: Option<String>,
    pub author: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateNoteInput {
    pub title: Option<String>,
    pub content: Option<String>,
    pub folder: Option<String>,
    pub author: Option<String>,
    pub updated_by: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpStatus {
    pub running: bool,
    pub url: String,
    pub port: u16,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TasksUpdatedEvent {
    pub reason: String,
    pub task_id: Option<String>,
}

pub fn normalize_status(status: &str) -> Result<String, String> {
    match status.trim().to_lowercase().as_str() {
        "todo" | "to_do" | "backlog" => Ok("todo".to_string()),
        "in_progress" | "in-progress" | "inprogress" | "doing" => Ok("in_progress".to_string()),
        "done" | "completed" | "complete" => Ok("done".to_string()),
        other => Err(format!(
            "Invalid status '{other}'. Expected one of: 'todo', 'in_progress', 'done'."
        )),
    }
}

pub fn normalize_priority(priority: &str) -> Result<String, String> {
    match priority.trim().to_lowercase().as_str() {
        "low" => Ok("low".to_string()),
        "medium" | "med" | "normal" => Ok("medium".to_string()),
        "high" | "urgent" => Ok("high".to_string()),
        other => Err(format!(
            "Invalid priority '{other}'. Expected one of: 'low', 'medium', 'high'."
        )),
    }
}

pub fn normalize_assignee_type(assignee_type: &str) -> Result<String, String> {
    match assignee_type.trim().to_lowercase().as_str() {
        "agent" | "agents" | "ai" | "bot" | "для агентов" => Ok("agent".to_string()),
        "human" | "humans" | "person" | "people" | "user" | "для людей" => {
            Ok("human".to_string())
        }
        "any"
        | "both"
        | "either"
        | "human_or_agent"
        | "agent_or_human"
        | "для людей или агентов" => Ok("any".to_string()),
        other => Err(format!(
            "Invalid assignee_type '{other}'. Expected one of: 'agent', 'human', 'any'."
        )),
    }
}

pub fn normalize_project(project: Option<String>) -> String {
    match project {
        Some(p) => {
            let trimmed = p.trim();
            if trimmed.is_empty() {
                "general".to_string()
            } else {
                trimmed.to_string()
            }
        }
        None => "general".to_string(),
    }
}
