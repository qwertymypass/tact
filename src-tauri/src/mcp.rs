use std::sync::{
    Arc, RwLock,
    atomic::{AtomicU64, Ordering},
};
use std::time::Duration;

use axum::{
    Json, Router,
    extract::{Query, State},
    routing::get,
};
use rmcp::{
    ErrorData, ServerHandler,
    handler::server::{router::tool::ToolRouter, wrapper::Parameters},
    model::{CallToolResult, ContentBlock, Implementation, ServerCapabilities, ServerConfig},
    schemars, tool, tool_handler, tool_router,
    transport::streamable_http_server::{
        StreamableHttpServerConfig, StreamableHttpService, session::local::LocalSessionManager,
    },
};
use serde::Deserialize;
use serde_json::json;
use tokio::sync::Notify;
use tokio_util::sync::CancellationToken;

use crate::db::Database;
use crate::models::{CreateNoteInput, CreateTaskInput, TasksUpdatedEvent, UpdateNoteInput};

pub const MCP_HOST: &str = "127.0.0.1";
pub const MCP_PORT: u16 = 4321;

pub type NotifyCallback = Arc<dyn Fn(&str, Option<String>) + Send + Sync>;

#[derive(Debug, Deserialize, schemars::JsonSchema)]
pub struct ListTasksParams {
    #[schemars(description = "Optional project name filter (e.g. 'general', 'backend', 'ui')")]
    pub project: Option<String>,
    #[schemars(description = "Optional status filter: 'todo', 'in_progress', or 'done'")]
    pub status: Option<String>,
    #[schemars(
        description = "Optional audience filter: 'agent' (matches 'agent' + 'any'), 'human' (matches 'human' + 'any'), or 'any' (only 'any')"
    )]
    pub assignee_type: Option<String>,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
pub struct GetTaskParams {
    #[schemars(description = "Task ID, e.g. 'REL-1'")]
    pub id: String,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
pub struct CreateTaskParams {
    #[schemars(description = "Short, clear task title")]
    pub title: String,
    #[schemars(description = "Optional detailed description, acceptance criteria, or context")]
    pub description: Option<String>,
    #[schemars(description = "Project tag (defaults to 'general')")]
    pub project: Option<String>,
    #[schemars(description = "Priority level: 'low', 'medium' (default), or 'high'")]
    pub priority: Option<String>,
    #[schemars(
        description = "Who the task is for: 'agent' (AI agents only), 'human' (humans only), or 'any' (humans or agents, default)"
    )]
    pub assignee_type: Option<String>,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
pub struct UpdateTaskParams {
    #[schemars(description = "Task ID, e.g. 'REL-1'")]
    pub id: String,
    #[schemars(description = "New status: 'todo', 'in_progress', or 'done'")]
    pub status: String,
    #[schemars(
        description = "Optional short summary or handoff note recorded as a comment on the task"
    )]
    pub summary: Option<String>,
    #[schemars(
        description = "Your agent identifier, e.g. 'claude-code', 'opencode', 'antigravity'"
    )]
    pub agent_name: Option<String>,
    #[schemars(
        description = "Optional updated audience: 'agent' (for AI agents), 'human' (for humans), or 'any' (for humans or agents)"
    )]
    pub assignee_type: Option<String>,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
pub struct AddCommentParams {
    #[schemars(description = "Task ID, e.g. 'REL-1'")]
    pub task_id: String,
    #[schemars(description = "Comment text, progress note, or handoff context for another agent")]
    pub text: String,
    #[schemars(
        description = "Your agent identifier, e.g. 'claude-code', 'opencode', 'antigravity'"
    )]
    pub agent_name: Option<String>,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
pub struct CreateFolderParams {
    #[schemars(description = "Folder name (e.g. 'backend', 'design', 'ideas'). Each folder has one todolist and a collection of notes.")]
    pub name: String,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
pub struct ListNotesParams {
    #[schemars(description = "Optional folder name or ID filter")]
    pub folder: Option<String>,
    #[schemars(description = "Optional author filter (e.g. 'user', 'claude-code', 'opencode', 'antigravity')")]
    pub author: Option<String>,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
pub struct GetNoteParams {
    #[schemars(description = "Note ID, e.g. 'NOTE-1'")]
    pub id: String,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
pub struct CreateNoteParams {
    #[schemars(description = "Note title")]
    pub title: String,
    #[schemars(description = "Markdown or plain text note content")]
    pub content: Option<String>,
    #[schemars(description = "Folder name or ID (defaults to 'general'; created automatically if missing)")]
    pub folder: Option<String>,
    #[schemars(
        description = "Author identifier, e.g. 'claude-code', 'opencode', 'antigravity', or 'user'"
    )]
    pub author: Option<String>,
    #[schemars(
        description = "Alias for author — your agent identifier, e.g. 'claude-code', 'opencode', 'antigravity'"
    )]
    pub agent_name: Option<String>,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
pub struct UpdateNoteParams {
    #[schemars(description = "Note ID, e.g. 'NOTE-1'")]
    pub id: String,
    #[schemars(description = "Optional updated note title")]
    pub title: Option<String>,
    #[schemars(description = "Optional updated markdown/text content")]
    pub content: Option<String>,
    #[schemars(description = "Optional new folder name or ID")]
    pub folder: Option<String>,
    #[schemars(
        description = "Optional editor/agent identifier, e.g. 'claude-code', 'opencode', 'antigravity', or 'user'"
    )]
    pub agent_name: Option<String>,
    #[schemars(description = "Optional new author attribution")]
    pub author: Option<String>,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
pub struct DeleteNoteParams {
    #[schemars(description = "Note ID to delete, e.g. 'NOTE-1'")]
    pub id: String,
}

#[derive(Clone)]
pub struct TactMcpServer {
    db: Database,
    on_change: NotifyCallback,
    tool_router: ToolRouter<Self>,
}

impl TactMcpServer {
    pub fn new(db: Database, on_change: NotifyCallback) -> Self {
        Self {
            db,
            on_change,
            tool_router: Self::tool_router(),
        }
    }

    fn json_result<T: serde::Serialize>(value: &T) -> Result<CallToolResult, ErrorData> {
        let text = serde_json::to_string_pretty(value)
            .map_err(|e| ErrorData::internal_error(format!("Serialization error: {e}"), None))?;
        Ok(CallToolResult::success(vec![ContentBlock::text(text)]))
    }

    fn tool_error(msg: impl Into<String>) -> CallToolResult {
        CallToolResult::error(vec![ContentBlock::text(msg.into())])
    }
}

#[tool_router]
impl TactMcpServer {
    #[tool(
        name = "list_tasks",
        description = "List tasks from the shared local Tact tracker, optionally filtered by project, status ('todo', 'in_progress', 'done'), and/or assignee_type ('agent', 'human', 'any')."
    )]
    async fn list_tasks(
        &self,
        Parameters(params): Parameters<ListTasksParams>,
    ) -> Result<CallToolResult, ErrorData> {
        match self
            .db
            .list_tasks(params.project, params.status, params.assignee_type)
            .await
        {
            Ok(tasks) => Self::json_result(&tasks),
            Err(e) => Ok(Self::tool_error(e.to_string())),
        }
    }

    #[tool(
        name = "get_task",
        description = "Get full details for a specific task by ID (e.g. 'REL-1'), including all user and AI agent handoff comments."
    )]
    async fn get_task(
        &self,
        Parameters(params): Parameters<GetTaskParams>,
    ) -> Result<CallToolResult, ErrorData> {
        match self.db.get_task_detail(&params.id).await {
            Ok(detail) => Self::json_result(&detail),
            Err(e) => Ok(Self::tool_error(e.to_string())),
        }
    }

    #[tool(
        name = "create_task",
        description = "Create a new task in Tact. Defaults: project='general', priority='medium', assignee_type='any', status='todo'."
    )]
    async fn create_task(
        &self,
        Parameters(params): Parameters<CreateTaskParams>,
    ) -> Result<CallToolResult, ErrorData> {
        let input = CreateTaskInput {
            title: params.title,
            description: params.description,
            project: params.project,
            priority: params.priority,
            assignee_type: params.assignee_type,
        };
        match self.db.create_task(input).await {
            Ok(task) => {
                (self.on_change)("mcp:create_task", Some(task.id.clone()));
                Self::json_result(&task)
            }
            Err(e) => Ok(Self::tool_error(e.to_string())),
        }
    }

    #[tool(
        name = "update_task",
        description = "Update a task's status ('todo', 'in_progress', 'done'), optionally update assignee_type ('agent', 'human', 'any'), and optionally append a summary/handoff comment attributed to your agent_name."
    )]
    async fn update_task(
        &self,
        Parameters(params): Parameters<UpdateTaskParams>,
    ) -> Result<CallToolResult, ErrorData> {
        match self
            .db
            .update_task_status_with_summary(
                &params.id,
                &params.status,
                params.summary,
                params.agent_name,
                params.assignee_type,
            )
            .await
        {
            Ok(detail) => {
                (self.on_change)("mcp:update_task", Some(detail.task.id.clone()));
                Self::json_result(&detail)
            }
            Err(e) => Ok(Self::tool_error(e.to_string())),
        }
    }

    #[tool(
        name = "add_comment",
        description = "Add a progress note or handoff comment to a task so the user or another AI agent can pick up seamlessly."
    )]
    async fn add_comment(
        &self,
        Parameters(params): Parameters<AddCommentParams>,
    ) -> Result<CallToolResult, ErrorData> {
        match self
            .db
            .add_comment(&params.task_id, &params.text, params.agent_name, "agent")
            .await
        {
            Ok(comment) => {
                (self.on_change)("mcp:add_comment", Some(comment.task_id.clone()));
                Self::json_result(&comment)
            }
            Err(e) => Ok(Self::tool_error(e.to_string())),
        }
    }

    #[tool(
        name = "list_folders",
        description = "List all workspace folders in Tact along with their task (todolist) count and note count."
    )]
    async fn list_folders(&self) -> Result<CallToolResult, ErrorData> {
        match self.db.list_folders().await {
            Ok(folders) => Self::json_result(&folders),
            Err(e) => Ok(Self::tool_error(e.to_string())),
        }
    }

    #[tool(
        name = "create_folder",
        description = "Create a new folder in Tact. Each folder holds one todolist (tasks) and any number of notes."
    )]
    async fn create_folder(
        &self,
        Parameters(params): Parameters<CreateFolderParams>,
    ) -> Result<CallToolResult, ErrorData> {
        match self.db.create_folder(&params.name).await {
            Ok(folder) => {
                (self.on_change)("mcp:create_folder", Some(folder.id.clone()));
                Self::json_result(&folder)
            }
            Err(e) => Ok(Self::tool_error(e.to_string())),
        }
    }

    #[tool(
        name = "list_notes",
        description = "List notes in Tact, optionally filtered by folder (name or ID) and/or author (e.g. 'user', 'claude-code', 'opencode', 'antigravity')."
    )]
    async fn list_notes(
        &self,
        Parameters(params): Parameters<ListNotesParams>,
    ) -> Result<CallToolResult, ErrorData> {
        match self.db.list_notes(params.folder, params.author).await {
            Ok(notes) => Self::json_result(&notes),
            Err(e) => Ok(Self::tool_error(e.to_string())),
        }
    }

    #[tool(
        name = "get_note",
        description = "Get full content and metadata of a specific note by ID (e.g. 'NOTE-1')."
    )]
    async fn get_note(
        &self,
        Parameters(params): Parameters<GetNoteParams>,
    ) -> Result<CallToolResult, ErrorData> {
        match self.db.get_note(&params.id).await {
            Ok(note) => Self::json_result(&note),
            Err(e) => Ok(Self::tool_error(e.to_string())),
        }
    }

    #[tool(
        name = "create_note",
        description = "Create a new note inside a folder on behalf of an AI agent or user. Defaults: folder='general', author='agent'."
    )]
    async fn create_note(
        &self,
        Parameters(params): Parameters<CreateNoteParams>,
    ) -> Result<CallToolResult, ErrorData> {
        let input = CreateNoteInput {
            title: params.title,
            content: params.content,
            folder: params.folder,
            author: params.author.or(params.agent_name),
        };
        match self.db.create_note(input, "agent").await {
            Ok(note) => {
                (self.on_change)("mcp:create_note", Some(note.id.clone()));
                Self::json_result(&note)
            }
            Err(e) => Ok(Self::tool_error(e.to_string())),
        }
    }

    #[tool(
        name = "update_note",
        description = "Update an existing note's title, content, folder, or attribution. Always pass agent_name when editing as an AI agent."
    )]
    async fn update_note(
        &self,
        Parameters(params): Parameters<UpdateNoteParams>,
    ) -> Result<CallToolResult, ErrorData> {
        let editor = params.agent_name.clone();
        let input = UpdateNoteInput {
            title: params.title,
            content: params.content,
            folder: params.folder,
            author: params.author,
            updated_by: editor.clone(),
        };
        match self
            .db
            .update_note(&params.id, input, editor.as_deref().or(Some("agent")))
            .await
        {
            Ok(note) => {
                (self.on_change)("mcp:update_note", Some(note.id.clone()));
                Self::json_result(&note)
            }
            Err(e) => Ok(Self::tool_error(e.to_string())),
        }
    }

    #[tool(
        name = "delete_note",
        description = "Delete a note by ID (e.g. 'NOTE-1')."
    )]
    async fn delete_note(
        &self,
        Parameters(params): Parameters<DeleteNoteParams>,
    ) -> Result<CallToolResult, ErrorData> {
        match self.db.delete_note(&params.id).await {
            Ok(()) => {
                (self.on_change)("mcp:delete_note", Some(params.id.clone()));
                Self::json_result(&json!({ "deleted": true, "id": params.id }))
            }
            Err(e) => Ok(Self::tool_error(e.to_string())),
        }
    }
}

#[tool_handler(router = self.tool_router)]
impl ServerHandler for TactMcpServer {
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(ServerCapabilities::builder().enable_tools().build())
            .with_server_info(Implementation::new("tact", env!("CARGO_PKG_VERSION")))
            .with_instructions(
                "Tact is a shared local workspace uniting multiple AI agents (Claude Code, OpenCode, Antigravity, etc.) and the user. \
                Workspace items are organized into folders; each folder has one todolist (tasks) and any number of shared notes. \
                Every task has an assignee_type: 'agent' (for AI agents), 'human' (for humans), or 'any' (for humans or agents). \
                Do not pick up 'human' tasks unless explicitly instructed by the user; if a task requires human review or action, set assignee_type='human'. \
                Before starting work on a task, call get_task to inspect existing context and comments left by previous agents. \
                Use list_folders, list_notes, get_note, create_note, and update_note to read or write persistent specs, decisions, and handoff docs in folders. \
                When updating tasks, commenting, or writing notes, always pass your agent_name (for example: 'claude-code', 'opencode', 'antigravity').",
            )
    }
}

struct ChangeHub {
    seq: AtomicU64,
    last_event: RwLock<Option<TasksUpdatedEvent>>,
    notify: Notify,
}

impl ChangeHub {
    fn new() -> Self {
        Self {
            seq: AtomicU64::new(0),
            last_event: RwLock::new(None),
            notify: Notify::new(),
        }
    }

    fn publish(&self, reason: &str, task_id: Option<String>) {
        if let Ok(mut guard) = self.last_event.write() {
            *guard = Some(TasksUpdatedEvent {
                reason: reason.to_string(),
                task_id,
            });
        }
        self.seq.fetch_add(1, Ordering::SeqCst);
        self.notify.notify_waiters();
    }

    fn current_seq(&self) -> u64 {
        self.seq.load(Ordering::SeqCst)
    }

    fn last_event(&self) -> Option<TasksUpdatedEvent> {
        self.last_event.read().ok().and_then(|g| g.clone())
    }
}

#[derive(Debug, Deserialize)]
struct ChangesQuery {
    since: Option<u64>,
}

async fn health_handler(State(hub): State<Arc<ChangeHub>>) -> Json<serde_json::Value> {
    Json(json!({
        "status": "ok",
        "service": "tact-mcp",
        "endpoint": format!("http://{MCP_HOST}:{MCP_PORT}/mcp"),
        "seq": hub.current_seq()
    }))
}

async fn changes_handler(
    State(hub): State<Arc<ChangeHub>>,
    Query(query): Query<ChangesQuery>,
) -> Json<serde_json::Value> {
    let since = query.since.unwrap_or(0);
    let current = hub.current_seq();
    if current > since {
        return Json(json!({
            "seq": current,
            "changed": true,
            "event": hub.last_event()
        }));
    }

    let notified = hub.notify.notified();
    let _ = tokio::time::timeout(Duration::from_secs(25), notified).await;

    let next_seq = hub.current_seq();
    let changed = next_seq > since;
    Json(json!({
        "seq": next_seq,
        "changed": changed,
        "event": if changed { hub.last_event() } else { None }
    }))
}

pub async fn start_mcp_server(
    db: Database,
    on_change: NotifyCallback,
    cancel_token: CancellationToken,
) -> Result<tokio::task::JoinHandle<()>, String> {
    let addr = format!("{MCP_HOST}:{MCP_PORT}");
    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .map_err(|e| format!("Failed to bind MCP server to {addr}: {e}"))?;

    let hub = Arc::new(ChangeHub::new());
    let hub_for_callback = hub.clone();
    let combined_on_change: NotifyCallback = Arc::new(move |reason, task_id| {
        hub_for_callback.publish(reason, task_id.clone());
        on_change(reason, task_id);
    });

    let mut config = StreamableHttpServerConfig::default();
    config.cancellation_token = cancel_token.clone();

    let service: StreamableHttpService<TactMcpServer, LocalSessionManager> =
        StreamableHttpService::new(
            move || Ok(TactMcpServer::new(db.clone(), combined_on_change.clone())),
            Arc::new(LocalSessionManager::default()),
            config,
        );

    let router = Router::new()
        .route("/health", get(health_handler))
        .route("/changes", get(changes_handler))
        .with_state(hub)
        .route_service("/mcp", service);

    tracing::info!("Tact MCP server listening on http://{addr}/mcp");

    let handle = tokio::spawn(async move {
        if let Err(err) = axum::serve(listener, router)
            .with_graceful_shutdown(async move {
                cancel_token.cancelled().await;
            })
            .await
        {
            tracing::error!("MCP HTTP server terminated with error: {err}");
        }
    });

    Ok(handle)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpStream;

    async fn http_post(
        addr: std::net::SocketAddr,
        path: &str,
        session_id: Option<&str>,
        body: &str,
    ) -> (u16, String, String) {
        let mut stream = TcpStream::connect(addr).await.unwrap();
        let mut req = format!(
            "POST {path} HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nContent-Type: application/json\r\nAccept: application/json, text/event-stream\r\nContent-Length: {}\r\nConnection: close\r\n",
            addr.port(),
            body.len()
        );
        if let Some(sid) = session_id {
            req.push_str(&format!("Mcp-Session-Id: {sid}\r\n"));
        }
        req.push_str("\r\n");
        req.push_str(body);
        stream.write_all(req.as_bytes()).await.unwrap();

        let mut resp = String::new();
        stream.read_to_string(&mut resp).await.unwrap();
        let (headers, body_part) = resp.split_once("\r\n\r\n").unwrap_or((&resp, ""));
        let status = headers
            .lines()
            .next()
            .and_then(|l| l.split_whitespace().nth(1))
            .and_then(|s| s.parse::<u16>().ok())
            .unwrap_or(0);
        (status, headers.to_string(), body_part.to_string())
    }

    #[tokio::test]
    async fn mcp_streamable_http_end_to_end() {
        let tmp_dir = std::env::temp_dir().join(format!("tact-test-{}", uuid::Uuid::new_v4()));
        let db_path = tmp_dir.join("relay.sqlite");
        let db = Database::connect(&db_path).await.unwrap();

        let notify_count = Arc::new(AtomicUsize::new(0));
        let notify_clone = notify_count.clone();
        let on_change: NotifyCallback = Arc::new(move |_reason, _task_id| {
            notify_clone.fetch_add(1, Ordering::SeqCst);
        });

        let cancel = CancellationToken::new();
        let mut config = StreamableHttpServerConfig::default();
        config.cancellation_token = cancel.clone();

        let hub = Arc::new(ChangeHub::new());
        let service: StreamableHttpService<TactMcpServer, LocalSessionManager> =
            StreamableHttpService::new(
                move || Ok(TactMcpServer::new(db.clone(), on_change.clone())),
                Arc::new(LocalSessionManager::default()),
                config,
            );
        let router = Router::new()
            .route("/health", get(health_handler))
            .route("/changes", get(changes_handler))
            .with_state(hub)
            .route_service("/mcp", service);

        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let cancel_srv = cancel.clone();
        tokio::spawn(async move {
            let _ = axum::serve(listener, router)
                .with_graceful_shutdown(async move { cancel_srv.cancelled().await })
                .await;
        });

        // 1. Initialize MCP session
        let init_req = r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test-agent","version":"1.0"}}}"#;
        let (status, headers, body) = http_post(addr, "/mcp", None, init_req).await;
        assert_eq!(status, 200, "initialize failed: {headers}\n{body}");
        assert!(body.contains("\"tact\""));
        assert!(body.contains("agent_name"));

        let session_id = headers
            .lines()
            .find_map(|line| {
                let (k, v) = line.split_once(':')?;
                if k.eq_ignore_ascii_case("mcp-session-id") {
                    Some(v.trim().to_string())
                } else {
                    None
                }
            })
            .expect("Mcp-Session-Id header missing");

        // 2. Send notifications/initialized
        let notif = r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#;
        let (status, _, _) = http_post(addr, "/mcp", Some(&session_id), notif).await;
        assert!(status == 200 || status == 202);

        // 3. List tools
        let list_tools = r#"{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}"#;
        let (status, _, body) = http_post(addr, "/mcp", Some(&session_id), list_tools).await;
        assert_eq!(status, 200);
        for tool in [
            "list_tasks",
            "get_task",
            "create_task",
            "update_task",
            "add_comment",
            "list_folders",
            "create_folder",
            "list_notes",
            "get_note",
            "create_note",
            "update_note",
            "delete_note",
        ] {
            assert!(body.contains(tool), "missing tool {tool} in {body}");
        }

        // 4. Create task via MCP with assignee_type='agent'
        let create_req = r#"{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"create_task","arguments":{"title":"Ship Tact MCP","project":"tact","priority":"high","assignee_type":"agent"}}}"#;
        let (status, _, body) = http_post(addr, "/mcp", Some(&session_id), create_req).await;
        assert_eq!(status, 200);
        assert!(body.contains("REL-1"), "expected REL-1 in {body}");
        assert!(body.contains("\\\"assignee_type\\\": \\\"agent\\\"") || body.contains("\"assignee_type\""));

        // 5. Update task with summary + agent_name + handoff to human
        let update_req = r#"{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"update_task","arguments":{"id":"REL-1","status":"in_progress","summary":"Started implementing","agent_name":"claude-code","assignee_type":"human"}}}"#;
        let (status, _, body) = http_post(addr, "/mcp", Some(&session_id), update_req).await;
        assert_eq!(status, 200);
        assert!(body.contains("in_progress"));
        assert!(body.contains("claude-code"));
        assert!(body.contains("human"));

        // 6. Add handoff comment
        let comment_req = r#"{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"add_comment","arguments":{"task_id":"REL-1","text":"Handing off UI review","agent_name":"opencode"}}}"#;
        let (status, _, body) = http_post(addr, "/mcp", Some(&session_id), comment_req).await;
        assert_eq!(status, 200);
        assert!(body.contains("opencode"));

        // 7. Get task with all comments
        let get_req = r#"{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"get_task","arguments":{"id":"REL-1"}}}"#;
        let (status, _, body) = http_post(addr, "/mcp", Some(&session_id), get_req).await;
        assert_eq!(status, 200);
        assert!(body.contains("Started implementing"));
        assert!(body.contains("Handing off UI review"));

        // 8. Create folder + note via MCP
        let folder_req = r#"{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"create_folder","arguments":{"name":"Архитектура"}}}"#;
        let (status, _, body) = http_post(addr, "/mcp", Some(&session_id), folder_req).await;
        assert_eq!(status, 200);
        assert!(body.contains("Архитектура"));

        let note_req = r#"{"jsonrpc":"2.0","id":8,"method":"tools/call","params":{"name":"create_note","arguments":{"title":"MCP Notes Spec","content":"Shared agent notes","folder":"Архитектура","agent_name":"antigravity"}}}"#;
        let (status, _, body) = http_post(addr, "/mcp", Some(&session_id), note_req).await;
        assert_eq!(status, 200);
        assert!(body.contains("NOTE-1"));
        assert!(body.contains("antigravity"));

        // 9. Update note as another agent
        let update_note_req = r#"{"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"update_note","arguments":{"id":"NOTE-1","content":"Updated by claude-code","agent_name":"claude-code"}}}"#;
        let (status, _, body) = http_post(addr, "/mcp", Some(&session_id), update_note_req).await;
        assert_eq!(status, 200);
        assert!(body.contains("Updated by claude-code"));
        assert!(body.contains("claude-code"));

        // 10. List notes by folder
        let list_notes_req = r#"{"jsonrpc":"2.0","id":10,"method":"tools/call","params":{"name":"list_notes","arguments":{"folder":"Архитектура"}}}"#;
        let (status, _, body) = http_post(addr, "/mcp", Some(&session_id), list_notes_req).await;
        assert_eq!(status, 200);
        assert!(body.contains("NOTE-1"));

        // 11. Verify 'any' tasks appear under both 'agent' and 'human' filters
        let create_any_req = r#"{"jsonrpc":"2.0","id":11,"method":"tools/call","params":{"name":"create_task","arguments":{"title":"Shared task","project":"tact","assignee_type":"any"}}}"#;
        let (status, _, body) = http_post(addr, "/mcp", Some(&session_id), create_any_req).await;
        assert_eq!(status, 200);
        assert!(body.contains("REL-2"));

        let list_agent_req = r#"{"jsonrpc":"2.0","id":12,"method":"tools/call","params":{"name":"list_tasks","arguments":{"assignee_type":"agent"}}}"#;
        let (status, _, body) = http_post(addr, "/mcp", Some(&session_id), list_agent_req).await;
        assert_eq!(status, 200);
        assert!(body.contains("REL-2"), "expected 'any' task REL-2 under 'agent' filter: {body}");
        assert!(!body.contains("REL-1"), "did not expect 'human' task REL-1 under 'agent' filter: {body}");

        let list_human_req = r#"{"jsonrpc":"2.0","id":13,"method":"tools/call","params":{"name":"list_tasks","arguments":{"assignee_type":"human"}}}"#;
        let (status, _, body) = http_post(addr, "/mcp", Some(&session_id), list_human_req).await;
        assert_eq!(status, 200);
        assert!(body.contains("REL-1"), "expected 'human' task REL-1 under 'human' filter: {body}");
        assert!(body.contains("REL-2"), "expected 'any' task REL-2 under 'human' filter: {body}");

        assert_eq!(notify_count.load(Ordering::SeqCst), 7);

        cancel.cancel();
        let _ = std::fs::remove_dir_all(&tmp_dir);
    }
}
