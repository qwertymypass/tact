use std::path::Path;
use std::str::FromStr;
use std::time::Duration;

use chrono::Utc;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions, SqliteSynchronous};
use sqlx::{QueryBuilder, Sqlite, SqlitePool};
use thiserror::Error;
use uuid::Uuid;

use crate::models::{
    Comment, CreateNoteInput, CreateTaskInput, Folder, Note, Task, TaskDetail, UpdateNoteInput,
    UpdateTaskInput, normalize_assignee_type, normalize_priority, normalize_project,
    normalize_status,
};

#[derive(Debug, Error)]
pub enum DbError {
    #[error("Database error: {0}")]
    Sqlx(#[from] sqlx::Error),
    #[error("Not found: {0}")]
    NotFound(String),
    #[error("Validation error: {0}")]
    Validation(String),
}

#[derive(Debug, Clone)]
pub struct Database {
    pool: SqlitePool,
}

impl Database {
    pub async fn connect(db_path: &Path) -> Result<Self, DbError> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| {
                DbError::Validation(format!("Failed to create app data directory: {e}"))
            })?;
        }

        let options = SqliteConnectOptions::from_str(&format!("sqlite://{}", db_path.display()))?
            .create_if_missing(true)
            .journal_mode(SqliteJournalMode::Wal)
            .synchronous(SqliteSynchronous::Normal)
            .foreign_keys(true)
            .busy_timeout(Duration::from_secs(5));

        let pool = SqlitePoolOptions::new()
            .max_connections(8)
            .connect_with(options)
            .await?;

        let db = Self { pool };
        db.migrate().await?;
        Ok(db)
    }

    async fn migrate(&self) -> Result<(), DbError> {
        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS meta (
                key TEXT PRIMARY KEY,
                value INTEGER NOT NULL
            );
            "#,
        )
        .execute(&self.pool)
        .await?;

        sqlx::query(
            r#"
            INSERT OR IGNORE INTO meta (key, value) VALUES ('task_seq', 0);
            "#,
        )
        .execute(&self.pool)
        .await?;

        sqlx::query(
            r#"
            INSERT OR IGNORE INTO meta (key, value) VALUES ('note_seq', 0);
            "#,
        )
        .execute(&self.pool)
        .await?;

        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS folders (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL UNIQUE COLLATE NOCASE,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            "#,
        )
        .execute(&self.pool)
        .await?;

        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                project TEXT NOT NULL DEFAULT 'general',
                status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
                priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
                assignee_type TEXT NOT NULL DEFAULT 'any' CHECK (assignee_type IN ('agent', 'human', 'any')),
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            "#,
        )
        .execute(&self.pool)
        .await?;

        // Auto-migrate existing databases created before assignee_type existed
        let columns: Vec<(i64, String, String, i64, Option<String>, i64)> =
            sqlx::query_as("PRAGMA table_info(tasks);")
                .fetch_all(&self.pool)
                .await?;
        let has_assignee_type = columns.iter().any(|(_, name, ..)| name == "assignee_type");
        if !has_assignee_type {
            sqlx::query(
                "ALTER TABLE tasks ADD COLUMN assignee_type TEXT NOT NULL DEFAULT 'any' CHECK (assignee_type IN ('agent', 'human', 'any'));",
            )
            .execute(&self.pool)
            .await?;
        }

        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS comments (
                id TEXT PRIMARY KEY,
                task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
                author TEXT NOT NULL,
                body TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            "#,
        )
        .execute(&self.pool)
        .await?;

        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS notes (
                id TEXT PRIMARY KEY,
                folder_id TEXT NOT NULL REFERENCES folders(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                content TEXT NOT NULL DEFAULT '',
                author TEXT NOT NULL DEFAULT 'user',
                updated_by TEXT NOT NULL DEFAULT 'user',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            "#,
        )
        .execute(&self.pool)
        .await?;

        sqlx::query("CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project);")
            .execute(&self.pool)
            .await?;
        sqlx::query("CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);")
            .execute(&self.pool)
            .await?;
        sqlx::query("CREATE INDEX IF NOT EXISTS idx_tasks_assignee_type ON tasks(assignee_type);")
            .execute(&self.pool)
            .await?;
        sqlx::query(
            "CREATE INDEX IF NOT EXISTS idx_comments_task_created ON comments(task_id, created_at);",
        )
        .execute(&self.pool)
        .await?;
        sqlx::query(
            "CREATE INDEX IF NOT EXISTS idx_notes_folder_updated ON notes(folder_id, updated_at DESC);",
        )
        .execute(&self.pool)
        .await?;
        sqlx::query("CREATE INDEX IF NOT EXISTS idx_notes_author ON notes(author);")
            .execute(&self.pool)
            .await?;

        // Backfill folders from existing task projects and ensure at least 'general' exists
        let now = Utc::now().to_rfc3339();
        let existing_projects: Vec<(String,)> =
            sqlx::query_as("SELECT DISTINCT project FROM tasks WHERE TRIM(project) != ''")
                .fetch_all(&self.pool)
                .await?;
        for (proj,) in existing_projects {
            let trimmed = proj.trim();
            if !trimmed.is_empty() {
                let folder_id = Uuid::new_v4().to_string();
                sqlx::query(
                    "INSERT OR IGNORE INTO folders (id, name, created_at, updated_at) VALUES (?1, ?2, ?3, ?4)",
                )
                .bind(&folder_id)
                .bind(trimmed)
                .bind(&now)
                .bind(&now)
                .execute(&self.pool)
                .await?;
            }
        }

        let (folder_count,): (i64,) = sqlx::query_as("SELECT COUNT(*) FROM folders")
            .fetch_one(&self.pool)
            .await?;
        if folder_count == 0 {
            let folder_id = Uuid::new_v4().to_string();
            sqlx::query(
                "INSERT OR IGNORE INTO folders (id, name, created_at, updated_at) VALUES (?1, 'general', ?2, ?3)",
            )
            .bind(&folder_id)
            .bind(&now)
            .bind(&now)
            .execute(&self.pool)
            .await?;
        }

        Ok(())
    }

    pub async fn list_tasks(
        &self,
        project: Option<String>,
        status: Option<String>,
        assignee_type: Option<String>,
    ) -> Result<Vec<Task>, DbError> {
        let normalized_status = match status {
            Some(s) if !s.trim().is_empty() && s.trim().to_lowercase() != "all" => {
                Some(normalize_status(&s).map_err(DbError::Validation)?)
            }
            _ => None,
        };

        let normalized_project = match project {
            Some(p) if !p.trim().is_empty() && !p.trim().eq_ignore_ascii_case("all") => {
                Some(p.trim().to_string())
            }
            _ => None,
        };

        let normalized_assignee = match assignee_type {
            Some(a) if !a.trim().is_empty() && a.trim().to_lowercase() != "all" => {
                Some(normalize_assignee_type(&a).map_err(DbError::Validation)?)
            }
            _ => None,
        };

        let mut qb: QueryBuilder<Sqlite> = QueryBuilder::new(
            r#"
            SELECT
                t.id,
                t.title,
                t.description,
                t.project,
                t.status,
                t.priority,
                t.assignee_type,
                t.created_at,
                t.updated_at,
                (SELECT COUNT(*) FROM comments c WHERE c.task_id = t.id) AS comment_count
            FROM tasks t
            WHERE 1 = 1
            "#,
        );

        if let Some(proj) = normalized_project {
            qb.push(" AND (t.project = ")
                .push_bind(proj.clone())
                .push(" OR LOWER(t.project) = LOWER(")
                .push_bind(proj)
                .push("))");
        }

        if let Some(st) = normalized_status {
            qb.push(" AND t.status = ").push_bind(st);
        }

        if let Some(at) = normalized_assignee {
            if at == "agent" || at == "human" {
                qb.push(" AND t.assignee_type IN (")
                    .push_bind(at)
                    .push(", 'any')");
            } else {
                qb.push(" AND t.assignee_type = ").push_bind(at);
            }
        }

        qb.push(
            r#"
            ORDER BY
                CASE t.priority
                    WHEN 'high' THEN 0
                    WHEN 'medium' THEN 1
                    ELSE 2
                END ASC,
                t.updated_at DESC
            "#,
        );

        let tasks = qb.build_query_as::<Task>().fetch_all(&self.pool).await?;
        Ok(tasks)
    }

    pub async fn get_task(&self, id: &str) -> Result<Task, DbError> {
        let task_id = id.trim();
        let task = sqlx::query_as::<_, Task>(
            r#"
            SELECT
                t.id,
                t.title,
                t.description,
                t.project,
                t.status,
                t.priority,
                t.assignee_type,
                t.created_at,
                t.updated_at,
                (SELECT COUNT(*) FROM comments c WHERE c.task_id = t.id) AS comment_count
            FROM tasks t
            WHERE UPPER(t.id) = UPPER(?1)
            "#,
        )
        .bind(task_id)
        .fetch_optional(&self.pool)
        .await?
        .ok_or_else(|| DbError::NotFound(format!("Task '{task_id}' not found")))?;

        Ok(task)
    }

    pub async fn get_task_detail(&self, id: &str) -> Result<TaskDetail, DbError> {
        let task = self.get_task(id).await?;
        let comments = sqlx::query_as::<_, Comment>(
            r#"
            SELECT id, task_id, author, body, created_at
            FROM comments
            WHERE task_id = ?1
            ORDER BY created_at ASC
            "#,
        )
        .bind(&task.id)
        .fetch_all(&self.pool)
        .await?;

        Ok(TaskDetail { task, comments })
    }

    pub async fn create_task(&self, input: CreateTaskInput) -> Result<Task, DbError> {
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err(DbError::Validation("Task title cannot be empty".into()));
        }

        let description = input.description.unwrap_or_default().trim().to_string();
        let folder = self.ensure_folder(input.project).await?;
        let project = folder.name;
        let priority = match input.priority {
            Some(p) if !p.trim().is_empty() => normalize_priority(&p).map_err(DbError::Validation)?,
            _ => "medium".to_string(),
        };
        let assignee_type = match input.assignee_type {
            Some(a) if !a.trim().is_empty() => {
                normalize_assignee_type(&a).map_err(DbError::Validation)?
            }
            _ => "any".to_string(),
        };

        let now = Utc::now().to_rfc3339();
        let mut tx = self.pool.begin().await?;

        sqlx::query("UPDATE meta SET value = value + 1 WHERE key = 'task_seq'")
            .execute(&mut *tx)
            .await?;

        let (seq,): (i64,) = sqlx::query_as("SELECT value FROM meta WHERE key = 'task_seq'")
            .fetch_one(&mut *tx)
            .await?;

        let id = format!("REL-{seq}");

        sqlx::query(
            r#"
            INSERT INTO tasks (id, title, description, project, status, priority, assignee_type, created_at, updated_at)
            VALUES (?1, ?2, ?3, ?4, 'todo', ?5, ?6, ?7, ?8)
            "#,
        )
        .bind(&id)
        .bind(&title)
        .bind(&description)
        .bind(&project)
        .bind(&priority)
        .bind(&assignee_type)
        .bind(&now)
        .bind(&now)
        .execute(&mut *tx)
        .await?;

        tx.commit().await?;

        Ok(Task {
            id,
            title,
            description,
            project,
            status: "todo".to_string(),
            priority,
            assignee_type,
            created_at: now.clone(),
            updated_at: now,
            comment_count: 0,
        })
    }

    pub async fn update_task_status_with_summary(
        &self,
        id: &str,
        status: &str,
        summary: Option<String>,
        agent_name: Option<String>,
        assignee_type: Option<String>,
    ) -> Result<TaskDetail, DbError> {
        let existing = self.get_task(id).await?;
        let next_status = normalize_status(status).map_err(DbError::Validation)?;
        let next_assignee = match assignee_type {
            Some(a) if !a.trim().is_empty() => {
                normalize_assignee_type(&a).map_err(DbError::Validation)?
            }
            _ => existing.assignee_type.clone(),
        };
        let now = Utc::now().to_rfc3339();

        let mut tx = self.pool.begin().await?;

        sqlx::query(
            "UPDATE tasks SET status = ?1, assignee_type = ?2, updated_at = ?3 WHERE id = ?4",
        )
        .bind(&next_status)
        .bind(&next_assignee)
        .bind(&now)
        .bind(&existing.id)
        .execute(&mut *tx)
        .await?;

        if let Some(text) = summary {
            let trimmed = text.trim();
            if !trimmed.is_empty() {
                let author = normalize_author(agent_name, "agent");
                let comment_id = Uuid::new_v4().to_string();
                sqlx::query(
                    r#"
                    INSERT INTO comments (id, task_id, author, body, created_at)
                    VALUES (?1, ?2, ?3, ?4, ?5)
                    "#,
                )
                .bind(&comment_id)
                .bind(&existing.id)
                .bind(&author)
                .bind(trimmed)
                .bind(&now)
                .execute(&mut *tx)
                .await?;
            }
        }

        tx.commit().await?;
        self.get_task_detail(&existing.id).await
    }

    pub async fn update_task(&self, id: &str, input: UpdateTaskInput) -> Result<Task, DbError> {
        let existing = self.get_task(id).await?;

        let title = match input.title {
            Some(t) => {
                let trimmed = t.trim().to_string();
                if trimmed.is_empty() {
                    return Err(DbError::Validation("Task title cannot be empty".into()));
                }
                trimmed
            }
            None => existing.title,
        };

        let description = input
            .description
            .map(|d| d.trim().to_string())
            .unwrap_or(existing.description);

        let project = match input.project {
            Some(p) => self.ensure_folder(Some(p)).await?.name,
            None => existing.project,
        };

        let status = match input.status {
            Some(s) => normalize_status(&s).map_err(DbError::Validation)?,
            None => existing.status,
        };

        let priority = match input.priority {
            Some(p) => normalize_priority(&p).map_err(DbError::Validation)?,
            None => existing.priority,
        };

        let assignee_type = match input.assignee_type {
            Some(a) => normalize_assignee_type(&a).map_err(DbError::Validation)?,
            None => existing.assignee_type,
        };

        let now = Utc::now().to_rfc3339();

        sqlx::query(
            r#"
            UPDATE tasks
            SET title = ?1, description = ?2, project = ?3, status = ?4, priority = ?5, assignee_type = ?6, updated_at = ?7
            WHERE id = ?8
            "#,
        )
        .bind(&title)
        .bind(&description)
        .bind(&project)
        .bind(&status)
        .bind(&priority)
        .bind(&assignee_type)
        .bind(&now)
        .bind(&existing.id)
        .execute(&self.pool)
        .await?;

        self.get_task(&existing.id).await
    }

    pub async fn delete_task(&self, id: &str) -> Result<(), DbError> {
        let existing = self.get_task(id).await?;
        sqlx::query("DELETE FROM tasks WHERE id = ?1")
            .bind(&existing.id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    pub async fn add_comment(
        &self,
        task_id: &str,
        body: &str,
        author: Option<String>,
        default_author: &str,
    ) -> Result<Comment, DbError> {
        let existing = self.get_task(task_id).await?;
        let trimmed = body.trim();
        if trimmed.is_empty() {
            return Err(DbError::Validation("Comment body cannot be empty".into()));
        }

        let author_name = normalize_author(author, default_author);
        let comment_id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();

        let mut tx = self.pool.begin().await?;

        sqlx::query(
            r#"
            INSERT INTO comments (id, task_id, author, body, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5)
            "#,
        )
        .bind(&comment_id)
        .bind(&existing.id)
        .bind(&author_name)
        .bind(trimmed)
        .bind(&now)
        .execute(&mut *tx)
        .await?;

        sqlx::query("UPDATE tasks SET updated_at = ?1 WHERE id = ?2")
            .bind(&now)
            .bind(&existing.id)
            .execute(&mut *tx)
            .await?;

        tx.commit().await?;

        Ok(Comment {
            id: comment_id,
            task_id: existing.id,
            author: author_name,
            body: trimmed.to_string(),
            created_at: now,
        })
    }

    pub async fn list_projects(&self) -> Result<Vec<String>, DbError> {
        let rows: Vec<(String,)> = sqlx::query_as(
            r#"
            SELECT name FROM folders
            ORDER BY
                CASE WHEN LOWER(name) = 'general' THEN 0 ELSE 1 END ASC,
                LOWER(name) ASC
            "#,
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(|(p,)| p).collect())
    }

    pub async fn ensure_folder(&self, name_or_id: Option<String>) -> Result<Folder, DbError> {
        let key = normalize_project(name_or_id);
        if let Some(existing) = sqlx::query_as::<_, Folder>(
            r#"
            SELECT
                f.id,
                f.name,
                f.created_at,
                f.updated_at,
                (SELECT COUNT(*) FROM tasks t WHERE t.project = f.name OR LOWER(t.project) = LOWER(f.name)) AS task_count,
                (SELECT COUNT(*) FROM notes n WHERE n.folder_id = f.id) AS note_count
            FROM folders f
            WHERE f.id = ?1 OR f.name = ?1 OR LOWER(f.name) = LOWER(?1)
            LIMIT 1
            "#,
        )
        .bind(&key)
        .fetch_optional(&self.pool)
        .await?
        {
            return Ok(existing);
        }

        let now = Utc::now().to_rfc3339();
        let id = Uuid::new_v4().to_string();
        sqlx::query(
            "INSERT OR IGNORE INTO folders (id, name, created_at, updated_at) VALUES (?1, ?2, ?3, ?4)",
        )
        .bind(&id)
        .bind(&key)
        .bind(&now)
        .bind(&now)
        .execute(&self.pool)
        .await?;

        sqlx::query_as::<_, Folder>(
            r#"
            SELECT
                f.id,
                f.name,
                f.created_at,
                f.updated_at,
                (SELECT COUNT(*) FROM tasks t WHERE t.project = f.name OR LOWER(t.project) = LOWER(f.name)) AS task_count,
                (SELECT COUNT(*) FROM notes n WHERE n.folder_id = f.id) AS note_count
            FROM folders f
            WHERE f.id = ?1 OR f.name = ?2 OR LOWER(f.name) = LOWER(?2)
            LIMIT 1
            "#,
        )
        .bind(&id)
        .bind(&key)
        .fetch_one(&self.pool)
        .await
        .map_err(DbError::from)
    }

    pub async fn list_folders(&self) -> Result<Vec<Folder>, DbError> {
        let folders = sqlx::query_as::<_, Folder>(
            r#"
            SELECT
                f.id,
                f.name,
                f.created_at,
                f.updated_at,
                (SELECT COUNT(*) FROM tasks t WHERE t.project = f.name OR LOWER(t.project) = LOWER(f.name)) AS task_count,
                (SELECT COUNT(*) FROM notes n WHERE n.folder_id = f.id) AS note_count
            FROM folders f
            ORDER BY
                CASE WHEN LOWER(f.name) = 'general' THEN 0 ELSE 1 END ASC,
                LOWER(f.name) ASC
            "#,
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(folders)
    }

    pub async fn get_folder(&self, id_or_name: &str) -> Result<Folder, DbError> {
        let key = id_or_name.trim();
        sqlx::query_as::<_, Folder>(
            r#"
            SELECT
                f.id,
                f.name,
                f.created_at,
                f.updated_at,
                (SELECT COUNT(*) FROM tasks t WHERE t.project = f.name OR LOWER(t.project) = LOWER(f.name)) AS task_count,
                (SELECT COUNT(*) FROM notes n WHERE n.folder_id = f.id) AS note_count
            FROM folders f
            WHERE f.id = ?1 OR f.name = ?1 OR LOWER(f.name) = LOWER(?1)
            LIMIT 1
            "#,
        )
        .bind(key)
        .fetch_optional(&self.pool)
        .await?
        .ok_or_else(|| DbError::NotFound(format!("Folder '{key}' not found")))
    }

    pub async fn create_folder(&self, name: &str) -> Result<Folder, DbError> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Err(DbError::Validation("Folder name cannot be empty".into()));
        }
        if trimmed.eq_ignore_ascii_case("all") {
            return Err(DbError::Validation(
                "Folder name 'all' is reserved".into(),
            ));
        }

        let existing_names: Vec<(String,)> = sqlx::query_as("SELECT name FROM folders")
            .fetch_all(&self.pool)
            .await?;
        let trimmed_lower = trimmed.to_lowercase();
        if existing_names
            .iter()
            .any(|(n,)| n.to_lowercase() == trimmed_lower)
        {
            return Err(DbError::Validation(format!(
                "Folder '{trimmed}' already exists"
            )));
        }

        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();

        sqlx::query(
            "INSERT INTO folders (id, name, created_at, updated_at) VALUES (?1, ?2, ?3, ?4)",
        )
        .bind(&id)
        .bind(trimmed)
        .bind(&now)
        .bind(&now)
        .execute(&self.pool)
        .await?;

        Ok(Folder {
            id,
            name: trimmed.to_string(),
            created_at: now.clone(),
            updated_at: now,
            task_count: 0,
            note_count: 0,
        })
    }

    pub async fn rename_folder(&self, id: &str, new_name: &str) -> Result<Folder, DbError> {
        let existing = self.get_folder(id).await?;
        let trimmed = new_name.trim();
        if trimmed.is_empty() {
            return Err(DbError::Validation("Folder name cannot be empty".into()));
        }
        if trimmed.eq_ignore_ascii_case("all") {
            return Err(DbError::Validation(
                "Folder name 'all' is reserved".into(),
            ));
        }

        let existing_others: Vec<(String,)> =
            sqlx::query_as("SELECT name FROM folders WHERE id != ?1")
                .bind(&existing.id)
                .fetch_all(&self.pool)
                .await?;
        let trimmed_lower = trimmed.to_lowercase();
        if existing_others
            .iter()
            .any(|(n,)| n.to_lowercase() == trimmed_lower)
        {
            return Err(DbError::Validation(format!(
                "Folder '{trimmed}' already exists"
            )));
        }

        let now = Utc::now().to_rfc3339();
        let mut tx = self.pool.begin().await?;

        sqlx::query("UPDATE folders SET name = ?1, updated_at = ?2 WHERE id = ?3")
            .bind(trimmed)
            .bind(&now)
            .bind(&existing.id)
            .execute(&mut *tx)
            .await?;

        sqlx::query("UPDATE tasks SET project = ?1, updated_at = ?2 WHERE project = ?3 OR LOWER(project) = LOWER(?3)")
            .bind(trimmed)
            .bind(&now)
            .bind(&existing.name)
            .execute(&mut *tx)
            .await?;

        tx.commit().await?;
        self.get_folder(&existing.id).await
    }

    pub async fn delete_folder(&self, id: &str) -> Result<(), DbError> {
        let existing = self.get_folder(id).await?;
        let mut tx = self.pool.begin().await?;

        sqlx::query("DELETE FROM tasks WHERE project = ?1 OR LOWER(project) = LOWER(?1)")
            .bind(&existing.name)
            .execute(&mut *tx)
            .await?;

        sqlx::query("DELETE FROM folders WHERE id = ?1")
            .bind(&existing.id)
            .execute(&mut *tx)
            .await?;

        tx.commit().await?;
        Ok(())
    }

    pub async fn list_notes(
        &self,
        folder: Option<String>,
        author: Option<String>,
    ) -> Result<Vec<Note>, DbError> {
        let folder_filter = match folder {
            Some(f) if !f.trim().is_empty() && !f.trim().eq_ignore_ascii_case("all") => {
                Some(f.trim().to_string())
            }
            _ => None,
        };

        let author_filter = match author {
            Some(a) if !a.trim().is_empty() && !a.trim().eq_ignore_ascii_case("all") => {
                Some(a.trim().to_string())
            }
            _ => None,
        };

        let mut qb: QueryBuilder<Sqlite> = QueryBuilder::new(
            r#"
            SELECT
                n.id,
                n.folder_id,
                f.name AS folder,
                n.title,
                n.content,
                n.author,
                n.updated_by,
                n.created_at,
                n.updated_at
            FROM notes n
            INNER JOIN folders f ON f.id = n.folder_id
            WHERE 1 = 1
            "#,
        );

        if let Some(f) = folder_filter {
            qb.push(" AND (f.id = ")
                .push_bind(f.clone())
                .push(" OR f.name = ")
                .push_bind(f.clone())
                .push(" OR LOWER(f.name) = LOWER(")
                .push_bind(f)
                .push("))");
        }

        if let Some(a) = author_filter {
            qb.push(" AND (n.author = ")
                .push_bind(a.clone())
                .push(" OR LOWER(n.author) = LOWER(")
                .push_bind(a)
                .push("))");
        }

        qb.push(" ORDER BY n.updated_at DESC, n.created_at DESC");

        let notes = qb.build_query_as::<Note>().fetch_all(&self.pool).await?;
        Ok(notes)
    }

    pub async fn get_note(&self, id: &str) -> Result<Note, DbError> {
        let note_id = id.trim();
        sqlx::query_as::<_, Note>(
            r#"
            SELECT
                n.id,
                n.folder_id,
                f.name AS folder,
                n.title,
                n.content,
                n.author,
                n.updated_by,
                n.created_at,
                n.updated_at
            FROM notes n
            INNER JOIN folders f ON f.id = n.folder_id
            WHERE UPPER(n.id) = UPPER(?1)
            "#,
        )
        .bind(note_id)
        .fetch_optional(&self.pool)
        .await?
        .ok_or_else(|| DbError::NotFound(format!("Note '{note_id}' not found")))
    }

    pub async fn create_note(
        &self,
        input: CreateNoteInput,
        default_author: &str,
    ) -> Result<Note, DbError> {
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err(DbError::Validation("Note title cannot be empty".into()));
        }

        let content = input.content.unwrap_or_default();
        let folder = self.ensure_folder(input.folder).await?;
        let author = normalize_author(input.author, default_author);
        let now = Utc::now().to_rfc3339();

        let mut tx = self.pool.begin().await?;

        sqlx::query("UPDATE meta SET value = value + 1 WHERE key = 'note_seq'")
            .execute(&mut *tx)
            .await?;

        let (seq,): (i64,) = sqlx::query_as("SELECT value FROM meta WHERE key = 'note_seq'")
            .fetch_one(&mut *tx)
            .await?;

        let id = format!("NOTE-{seq}");

        sqlx::query(
            r#"
            INSERT INTO notes (id, folder_id, title, content, author, updated_by, created_at, updated_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
            "#,
        )
        .bind(&id)
        .bind(&folder.id)
        .bind(&title)
        .bind(&content)
        .bind(&author)
        .bind(&author)
        .bind(&now)
        .bind(&now)
        .execute(&mut *tx)
        .await?;

        tx.commit().await?;

        Ok(Note {
            id,
            folder_id: folder.id,
            folder: folder.name,
            title,
            content,
            author: author.clone(),
            updated_by: author,
            created_at: now.clone(),
            updated_at: now,
        })
    }

    pub async fn update_note(
        &self,
        id: &str,
        input: UpdateNoteInput,
        default_editor: Option<&str>,
    ) -> Result<Note, DbError> {
        let existing = self.get_note(id).await?;

        let title = match input.title {
            Some(t) => {
                let trimmed = t.trim().to_string();
                if trimmed.is_empty() {
                    return Err(DbError::Validation("Note title cannot be empty".into()));
                }
                trimmed
            }
            None => existing.title,
        };

        let content = input.content.unwrap_or(existing.content);

        let folder_id = match input.folder {
            Some(f) if !f.trim().is_empty() => self.ensure_folder(Some(f)).await?.id,
            _ => existing.folder_id,
        };

        let author = match input.author {
            Some(a) if !a.trim().is_empty() => a.trim().to_string(),
            _ => existing.author,
        };

        let updated_by = match input.updated_by {
            Some(u) if !u.trim().is_empty() => u.trim().to_string(),
            _ => match default_editor {
                Some(ed) if !ed.trim().is_empty() => ed.trim().to_string(),
                _ => author.clone(),
            },
        };

        let now = Utc::now().to_rfc3339();

        sqlx::query(
            r#"
            UPDATE notes
            SET folder_id = ?1, title = ?2, content = ?3, author = ?4, updated_by = ?5, updated_at = ?6
            WHERE id = ?7
            "#,
        )
        .bind(&folder_id)
        .bind(&title)
        .bind(&content)
        .bind(&author)
        .bind(&updated_by)
        .bind(&now)
        .bind(&existing.id)
        .execute(&self.pool)
        .await?;

        self.get_note(&existing.id).await
    }

    pub async fn delete_note(&self, id: &str) -> Result<(), DbError> {
        let existing = self.get_note(id).await?;
        sqlx::query("DELETE FROM notes WHERE id = ?1")
            .bind(&existing.id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }
}

fn normalize_author(author: Option<String>, fallback: &str) -> String {
    match author {
        Some(a) => {
            let trimmed = a.trim();
            if trimmed.is_empty() {
                fallback.to_string()
            } else {
                trimmed.to_string()
            }
        }
        None => fallback.to_string(),
    }
}
