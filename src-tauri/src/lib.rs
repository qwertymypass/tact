pub mod commands;
pub mod db;
pub mod mcp;
pub mod models;

use std::sync::{Arc, RwLock};

use tauri::{
    AppHandle, Emitter, Manager, RunEvent, WindowEvent,
    image::Image,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};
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
                    tracing::error!("{err}");
                    McpStatus {
                        running: false,
                        url: mcp_url,
                        port: MCP_PORT,
                        error: Some(err),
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
