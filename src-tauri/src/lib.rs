pub mod commands;
pub mod db;
pub mod mcp;
pub mod models;

use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use std::time::Duration;

use tauri::{
    AppHandle, Emitter, Manager, RunEvent, WindowEvent,
    image::Image,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio_util::sync::CancellationToken;

use crate::commands::AppState;
use crate::db::Database;
use crate::mcp::{MCP_HOST, MCP_PORT, NotifyCallback, start_mcp_server};
use crate::models::{McpStatus, TasksUpdatedEvent};

struct ShutdownToken(CancellationToken);

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "show", "Показать Tact", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Выйти", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&show_item, &separator, &quit_item])?;

    let tray_icon = Image::from_bytes(include_bytes!("../icons/tray-icon.png"))?;

    TrayIconBuilder::with_id("tact-tray")
        .icon_templated(tray_icon)
        .tooltip(format!("Tact — MCP http://{MCP_HOST}:{MCP_PORT}/mcp"))
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main_window(app),
            "quit" => {
                if let Some(token) = app.try_state::<ShutdownToken>() {
                    token.0.cancel();
                }
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(())
}

fn default_db_path() -> PathBuf {
    #[cfg(target_os = "macos")]
    if let Ok(home) = std::env::var("HOME") {
        return PathBuf::from(home)
            .join("Library")
            .join("Application Support")
            .join("com.tact.app")
            .join("relay.sqlite");
    }

    #[cfg(not(target_os = "macos"))]
    {
        if let Ok(xdg) = std::env::var("XDG_DATA_HOME") {
            return PathBuf::from(xdg).join("com.tact.app").join("relay.sqlite");
        }
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home)
                .join(".local")
                .join("share")
                .join("com.tact.app")
                .join("relay.sqlite");
        }
    }

    PathBuf::from("relay.sqlite")
}

async fn http_get_local_json(path: &str, timeout: Duration) -> Option<serde_json::Value> {
    let addr = format!("{MCP_HOST}:{MCP_PORT}");
    let mut stream = tokio::time::timeout(Duration::from_secs(2), TcpStream::connect(&addr))
        .await
        .ok()?
        .ok()?;
    let req = format!(
        "GET {path} HTTP/1.1\r\nHost: {addr}\r\nAccept: application/json\r\nConnection: close\r\n\r\n"
    );
    stream.write_all(req.as_bytes()).await.ok()?;

    let mut raw = Vec::new();
    tokio::time::timeout(timeout, stream.read_to_end(&mut raw))
        .await
        .ok()?
        .ok()?;

    let resp = String::from_utf8_lossy(&raw);
    let (headers, body) = resp.split_once("\r\n\r\n")?;
    let status = headers
        .lines()
        .next()?
        .split_whitespace()
        .nth(1)?
        .parse::<u16>()
        .ok()?;
    if status != 200 {
        return None;
    }

    // Handle chunked transfer encoding if present
    let is_chunked = headers
        .lines()
        .any(|l| l.to_ascii_lowercase().contains("transfer-encoding: chunked"));
    let json_body = if is_chunked {
        decode_chunked_body(body)
    } else {
        body.to_string()
    };

    serde_json::from_str::<serde_json::Value>(json_body.trim()).ok()
}

fn decode_chunked_body(input: &str) -> String {
    let mut out = String::new();
    let mut rest = input;
    while let Some((size_line, after_size)) = rest.split_once("\r\n") {
        let size = usize::from_str_radix(size_line.trim(), 16).unwrap_or(0);
        if size == 0 {
            break;
        }
        if after_size.len() < size {
            out.push_str(after_size);
            break;
        }
        out.push_str(&after_size[..size]);
        rest = after_size[size..].strip_prefix("\r\n").unwrap_or("");
    }
    out
}

fn spawn_daemon_change_subscriber(
    app_handle: AppHandle,
    initial_seq: u64,
    cancel_token: CancellationToken,
) {
    tauri::async_runtime::spawn(async move {
        let mut seq = initial_seq;
        loop {
            if cancel_token.is_cancelled() {
                break;
            }
            let path = format!("/changes?since={seq}");
            let poll = tokio::select! {
                _ = cancel_token.cancelled() => break,
                res = http_get_local_json(&path, Duration::from_secs(30)) => res,
            };

            match poll {
                Some(json) => {
                    if let Some(next_seq) = json.get("seq").and_then(|v| v.as_u64()) {
                        seq = next_seq;
                    }
                    let changed = json
                        .get("changed")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(false);
                    if changed {
                        let event = json
                            .get("event")
                            .and_then(|v| serde_json::from_value::<TasksUpdatedEvent>(v.clone()).ok())
                            .unwrap_or_else(|| TasksUpdatedEvent {
                                reason: "mcp:update".to_string(),
                                task_id: None,
                            });
                        let _ = app_handle.emit("tasks-updated", event);
                    }
                }
                None => {
                    tokio::select! {
                        _ = cancel_token.cancelled() => break,
                        _ = tokio::time::sleep(Duration::from_secs(2)) => {}
                    }
                }
            }
        }
    });
}

/// Runs Tact's MCP server headlessly (no GUI, no Dock icon, no tray) so AI agents
/// can always reach http://127.0.0.1:4321/mcp even when the Tact UI is closed.
pub fn run_mcp_daemon(db_path_override: Option<PathBuf>) {
    let _ = tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "tact_lib=info,rmcp=warn".into()),
        )
        .try_init();

    let db_path = db_path_override.unwrap_or_else(default_db_path);
    let rt = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .expect("Failed to create Tokio runtime for Tact MCP daemon");

    rt.block_on(async move {
        let db = match Database::connect(&db_path).await {
            Ok(db) => db,
            Err(e) => {
                tracing::error!(
                    "Failed to initialize SQLite at {}: {e}",
                    db_path.display()
                );
                std::process::exit(1);
            }
        };

        let cancel_token = CancellationToken::new();
        let on_change: NotifyCallback = Arc::new(|reason, id| {
            tracing::info!("MCP change: {reason} ({:?})", id);
        });

        let handle = match start_mcp_server(db, on_change, cancel_token.clone()).await {
            Ok(h) => h,
            Err(err) => {
                tracing::error!("{err}");
                std::process::exit(1);
            }
        };

        tracing::info!(
            "Tact MCP daemon running headlessly with DB at {}",
            db_path.display()
        );

        #[cfg(unix)]
        {
            use tokio::signal::unix::{SignalKind, signal};
            let mut sigterm = signal(SignalKind::terminate()).expect("SIGTERM handler");
            tokio::select! {
                _ = tokio::signal::ctrl_c() => {}
                _ = sigterm.recv() => {}
            }
        }
        #[cfg(not(unix))]
        {
            let _ = tokio::signal::ctrl_c().await;
        }

        tracing::info!("Shutting down Tact MCP daemon...");
        cancel_token.cancel();
        let _ = handle.await;
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let _ = tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "tact_lib=info,rmcp=warn".into()),
        )
        .try_init();

    let cancel_token = CancellationToken::new();
    let cancel_token_for_setup = cancel_token.clone();

    let app = tauri::Builder::default()
        .manage(ShutdownToken(cancel_token))
        .invoke_handler(tauri::generate_handler![
            commands::get_tasks,
            commands::get_task_detail,
            commands::create_task,
            commands::update_task_status,
            commands::update_task,
            commands::delete_task,
            commands::add_comment,
            commands::get_projects,
            commands::get_folders,
            commands::create_folder,
            commands::rename_folder,
            commands::delete_folder,
            commands::get_notes,
            commands::get_note,
            commands::create_note,
            commands::update_note,
            commands::delete_note,
            commands::get_mcp_status,
        ])
        .setup(move |app| {
            let app_data_dir = app.path().app_data_dir()?;
            let db_path = app_data_dir.join("relay.sqlite");

            let db = tauri::async_runtime::block_on(Database::connect(&db_path))
                .map_err(|e| format!("Failed to initialize SQLite at {}: {e}", db_path.display()))?;

            let app_handle = app.handle().clone();
            let on_change: NotifyCallback = Arc::new(move |reason, task_id| {
                let _ = app_handle.emit(
                    "tasks-updated",
                    TasksUpdatedEvent {
                        reason: reason.to_string(),
                        task_id,
                    },
                );
            });

            let mcp_url = format!("http://{MCP_HOST}:{MCP_PORT}/mcp");
            let app_handle_for_daemon = app.handle().clone();
            let mcp_result = tauri::async_runtime::block_on(start_mcp_server(
                db.clone(),
                on_change,
                cancel_token_for_setup.clone(),
            ));

            let mcp_status = match mcp_result {
                Ok(_handle) => McpStatus {
                    running: true,
                    url: mcp_url,
                    port: MCP_PORT,
                    error: None,
                },
                Err(err) => {
                    // Check if the always-on Tact MCP background daemon is already serving this port
                    let health = tauri::async_runtime::block_on(http_get_local_json(
                        "/health",
                        Duration::from_secs(2),
                    ));
                    let is_tact_daemon = health
                        .as_ref()
                        .and_then(|v| v.get("service"))
                        .and_then(|v| v.as_str())
                        == Some("tact-mcp");

                    if is_tact_daemon {
                        let initial_seq = health
                            .as_ref()
                            .and_then(|v| v.get("seq"))
                            .and_then(|v| v.as_u64())
                            .unwrap_or(0);
                        tracing::info!(
                            "Connected to running Tact MCP background daemon at {mcp_url}"
                        );
                        spawn_daemon_change_subscriber(
                            app_handle_for_daemon,
                            initial_seq,
                            cancel_token_for_setup.clone(),
                        );
                        McpStatus {
                            running: true,
                            url: mcp_url,
                            port: MCP_PORT,
                            error: None,
                        }
                    } else {
                        tracing::error!("{err}");
                        McpStatus {
                            running: false,
                            url: mcp_url,
                            port: MCP_PORT,
                            error: Some(err),
                        }
                    }
                }
            };

            app.manage(AppState {
                db,
                mcp_status: RwLock::new(mcp_status),
            });

            setup_tray(app.handle())?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building Tact Tauri application");

    app.run(|app_handle, event| {
        #[cfg(target_os = "macos")]
        if let RunEvent::Reopen {
            has_visible_windows,
            ..
        } = event
        {
            if !has_visible_windows {
                show_main_window(app_handle);
            }
        }
        if let RunEvent::ExitRequested { .. } = event {
            if let Some(token) = app_handle.try_state::<ShutdownToken>() {
                token.0.cancel();
            }
        }
    });
}
