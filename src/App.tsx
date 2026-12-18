import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import { ConnectAgentsModal } from "./components/ConnectAgentsModal";
import { CreateNoteModal } from "./components/CreateNoteModal";
import { CreateTaskModal } from "./components/CreateTaskModal";
import { KanbanBoard } from "./components/KanbanBoard";
import { NoteEditor } from "./components/NoteEditor";
import { NotesOverview } from "./components/NotesOverview";
import { SidebarNavigation } from "./components/SidebarNavigation";
import { TaskDetailModal } from "./components/TaskDetailModal";
import { TopBar, type AssigneeFilter } from "./components/TopBar";
import type {
  ActiveView,
  CreateNoteInput,
  CreateTaskInput,
  Folder,
  McpStatus,
  Note,
  Task,
  TaskDetail,
  TaskStatus,
  TasksUpdatedPayload,
  UpdateNoteInput,
  UpdateTaskInput,
} from "./types";

export function App() {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activeView, setActiveView] = useState<ActiveView>({ kind: "all_tasks" });
  const initializedViewRef = useRef(false);

  const [selectedAssignee, setSelectedAssignee] = useState<AssigneeFilter>("all");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mcpStatus, setMcpStatus] = useState<McpStatus | null>(null);
  const [mcpPulse, setMcpPulse] = useState(false);

  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [createNoteOpen, setCreateNoteOpen] = useState(false);
  const [createNoteFolderId, setCreateNoteFolderId] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);

  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [activeDetail, setActiveDetail] = useState<TaskDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const activeTaskIdRef = useRef<string | null>(null);
  activeTaskIdRef.current = activeTaskId;
  const activeViewRef = useRef<ActiveView>(activeView);
  activeViewRef.current = activeView;
  const selectedAssigneeRef = useRef<AssigneeFilter>(selectedAssignee);
  selectedAssigneeRef.current = selectedAssignee;

  const activeFolder = useMemo(() => {
    if (activeView.kind === "all_tasks") return null;
    return folders.find((f) => f.id === activeView.folderId) ?? null;
  }, [activeView, folders]);

  const activeNote = useMemo(() => {
    if (activeView.kind !== "note") return null;
    return notes.find((n) => n.id === activeView.noteId) ?? null;
  }, [activeView, notes]);

  const totalTaskCount = useMemo(
    () => folders.reduce((sum, f) => sum + f.task_count, 0),
    [folders]
  );

  const projects = useMemo(() => folders.map((f) => f.name), [folders]);

  const refreshWorkspace = useCallback(
    async (viewOverride?: ActiveView, assigneeOverride?: AssigneeFilter) => {
      const view = viewOverride ?? activeViewRef.current;
      const assigneeToQuery = assigneeOverride ?? selectedAssigneeRef.current;
      try {
        const [fetchedFolders, fetchedNotes] = await Promise.all([
          api.getFolders(),
          api.getNotes(),
        ]);

        let effectiveView = view;
        if (!initializedViewRef.current) {
          initializedViewRef.current = true;
          if (fetchedFolders.length > 0 && view.kind === "all_tasks") {
            effectiveView = { kind: "folder_tasks", folderId: fetchedFolders[0].id };
            setActiveView(effectiveView);
          }
        } else if (view.kind !== "all_tasks") {
          const folderStillExists = fetchedFolders.some((f) => f.id === view.folderId);
          if (!folderStillExists) {
            effectiveView =
              fetchedFolders.length > 0
                ? { kind: "folder_tasks", folderId: fetchedFolders[0].id }
                : { kind: "all_tasks" };
            setActiveView(effectiveView);
          } else if (view.kind === "note") {
            const note = fetchedNotes.find((n) => n.id === view.noteId);
            if (!note) {
              effectiveView = { kind: "folder_notes", folderId: view.folderId };
              setActiveView(effectiveView);
            } else if (note.folder_id !== view.folderId) {
              effectiveView = {
                kind: "note",
                folderId: note.folder_id,
                noteId: note.id,
              };
              setActiveView(effectiveView);
            }
          }
        }

        const folderNameForTasks =
          effectiveView.kind === "folder_tasks"
            ? fetchedFolders.find((f) => f.id === effectiveView.folderId)?.name ?? null
            : null;

        const fetchedTasks = await api.getTasks(
          folderNameForTasks,
          null,
          assigneeToQuery === "all" ? null : assigneeToQuery
        );

        setFolders(fetchedFolders);
        setNotes(fetchedNotes);
        setTasks(fetchedTasks);
      } catch (err) {
        console.error("Failed to refresh workspace:", err);
      }
    },
    []
  );

  const refreshActiveDetail = useCallback(async (id: string) => {
    try {
      const detail = await api.getTaskDetail(id);
      if (activeTaskIdRef.current === id) {
        setActiveDetail(detail);
      }
    } catch {
      if (activeTaskIdRef.current === id) {
        setActiveTaskId(null);
        setActiveDetail(null);
      }
    }
  }, []);

  // Initial load & view/filter changes
  useEffect(() => {
    void refreshWorkspace(activeView, selectedAssignee);
  }, [activeView, selectedAssignee, refreshWorkspace]);

  useEffect(() => {
    api
      .getMcpStatus()
      .then(setMcpStatus)
      .catch((err) => console.error("Failed to get MCP status:", err));
  }, []);

  // Realtime Tauri event subscription
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let pulseTimer: ReturnType<typeof setTimeout> | undefined;

    listen<TasksUpdatedPayload>("tasks-updated", (event) => {
      void refreshWorkspace();
      if (activeTaskIdRef.current) {
        void refreshActiveDetail(activeTaskIdRef.current);
      }
      if (event.payload?.reason?.startsWith("mcp:")) {
        setMcpPulse(true);
        if (pulseTimer) clearTimeout(pulseTimer);
        pulseTimer = setTimeout(() => setMcpPulse(false), 1600);
      }
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch((err) => console.error("Failed to subscribe to tasks-updated:", err));

    return () => {
      if (pulseTimer) clearTimeout(pulseTimer);
      unlisten?.();
    };
  }, [refreshWorkspace, refreshActiveDetail]);

  const openNewNoteModal = useCallback(
    (folderId?: string | null) => {
      const targetFolderId =
        folderId ??
        (activeViewRef.current.kind !== "all_tasks"
          ? activeViewRef.current.folderId
          : folders[0]?.id ?? null);
      setCreateNoteFolderId(targetFolderId);
      setConnectOpen(false);
      setCreateTaskOpen(false);
      setActiveTaskId(null);
      setActiveDetail(null);
      setCreateNoteOpen(true);
    },
    [folders]
  );

  const openNewTaskModal = useCallback(() => {
    setConnectOpen(false);
    setCreateNoteOpen(false);
    setActiveTaskId(null);
    setActiveDetail(null);
    setCreateTaskOpen(true);
  }, []);

  // Global keyboard shortcuts: Cmd+N (context-aware), Shift+Cmd+N (New Note)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        if (e.shiftKey) {
          openNewNoteModal();
          return;
        }
        const v = activeViewRef.current;
        if (v.kind === "folder_notes" || v.kind === "note") {
          openNewNoteModal(v.folderId);
        } else {
          openNewTaskModal();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openNewNoteModal, openNewTaskModal]);

  // Task handlers
  const handleSelectTask = async (task: Task) => {
    setActiveTaskId(task.id);
    setDetailLoading(true);
    try {
      const detail = await api.getTaskDetail(task.id);
      setActiveDetail(detail);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCloseDetail = () => {
    setActiveTaskId(null);
    setActiveDetail(null);
  };

  const handleCreateTask = async (input: CreateTaskInput) => {
    await api.createTask(input);
    await refreshWorkspace();
  };

  const handleStatusChange = async (taskId: string, nextStatus: TaskStatus) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t))
    );
    try {
      await api.updateTaskStatus(taskId, nextStatus);
      await refreshWorkspace();
      if (activeTaskIdRef.current === taskId) {
        await refreshActiveDetail(taskId);
      }
    } catch (err) {
      console.error("Failed to update status:", err);
      await refreshWorkspace();
    }
  };

  const handleUpdateTask = async (id: string, input: UpdateTaskInput) => {
    await api.updateTask(id, input);
    await Promise.all([refreshWorkspace(), refreshActiveDetail(id)]);
  };

  const handleDeleteTask = async (id: string) => {
    await api.deleteTask(id);
    handleCloseDetail();
    await refreshWorkspace();
  };

  const handleAddComment = async (taskId: string, body: string, author: string) => {
    await api.addComment(taskId, body, author);
    await Promise.all([refreshWorkspace(), refreshActiveDetail(taskId)]);
  };

  // Folder handlers
  const handleCreateFolder = async (name: string): Promise<Folder> => {
    const folder = await api.createFolder(name);
    await refreshWorkspace();
    return folder;
  };

  const handleRenameFolder = async (id: string, name: string) => {
    await api.renameFolder(id, name);
    await refreshWorkspace();
  };

  const handleDeleteFolder = async (id: string) => {
    await api.deleteFolder(id);
    await refreshWorkspace();
  };

  // Note handlers
  const handleCreateNote = async (input: CreateNoteInput) => {
    const created = await api.createNote(input);
    const nextView: ActiveView = {
      kind: "note",
      folderId: created.folder_id,
      noteId: created.id,
    };
    setActiveView(nextView);
    await refreshWorkspace(nextView);
  };

  const handleUpdateNote = async (id: string, input: UpdateNoteInput) => {
    const updated = await api.updateNote(id, input);
    const currentView = activeViewRef.current;
    if (
      currentView.kind === "note" &&
      currentView.noteId === updated.id &&
      currentView.folderId !== updated.folder_id
    ) {
      const nextView: ActiveView = {
        kind: "note",
        folderId: updated.folder_id,
        noteId: updated.id,
      };
      setActiveView(nextView);
      await refreshWorkspace(nextView);
    } else {
      await refreshWorkspace();
    }
  };

  const handleDeleteNote = async (id: string) => {
    const currentFolderId =
      activeView.kind === "note" ? activeView.folderId : folders[0]?.id ?? null;
    await api.deleteNote(id);
    const nextView: ActiveView = currentFolderId
      ? { kind: "folder_notes", folderId: currentFolderId }
      : { kind: "all_tasks" };
    setActiveView(nextView);
    await refreshWorkspace(nextView);
  };

  const activeFolderNotes = useMemo(() => {
    if (!activeFolder) return [];
    return notes.filter((n) => n.folder_id === activeFolder.id);
  }, [activeFolder, notes]);

  const defaultTaskProject = activeFolder?.name ?? "general";

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0B0C0E] text-[#E6E8EC] overflow-hidden">
      <TopBar
        activeView={activeView}
        activeFolder={activeFolder}
        activeNote={activeNote}
        selectedAssignee={selectedAssignee}
        onSelectAssignee={setSelectedAssignee}
        mcpStatus={mcpStatus}
        mcpPulse={mcpPulse}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onSelectView={setActiveView}
        onOpenConnect={() => setConnectOpen(true)}
        onOpenNewTask={openNewTaskModal}
        onOpenNewNote={() => openNewNoteModal()}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Navigation Sidebar */}
        {sidebarOpen && (
          <SidebarNavigation
            folders={folders}
            notes={notes}
            totalTaskCount={totalTaskCount}
            activeView={activeView}
            onSelectView={setActiveView}
            onCreateFolder={handleCreateFolder}
            onRenameFolder={handleRenameFolder}
            onDeleteFolder={handleDeleteFolder}
            onOpenNewNote={(folderId) => openNewNoteModal(folderId)}
          />
        )}

        {/* Main Workspace Pane */}
        {(activeView.kind === "all_tasks" || activeView.kind === "folder_tasks") && (
          <KanbanBoard
            tasks={tasks}
            onSelectTask={(t) => void handleSelectTask(t)}
            onStatusChange={(id, status) => void handleStatusChange(id, status)}
            onQuickCreate={openNewTaskModal}
          />
        )}

        {activeView.kind === "folder_notes" && activeFolder && (
          <NotesOverview
            folder={activeFolder}
            notes={activeFolderNotes}
            onSelectNote={(note) =>
              setActiveView({
                kind: "note",
                folderId: note.folder_id,
                noteId: note.id,
              })
            }
            onCreateNote={() => openNewNoteModal(activeFolder.id)}
          />
        )}

        {activeView.kind === "note" && activeNote && (
          <NoteEditor
            key={activeNote.id}
            note={activeNote}
            onBack={() =>
              setActiveView({ kind: "folder_notes", folderId: activeNote.folder_id })
            }
            onUpdate={handleUpdateNote}
            onDelete={handleDeleteNote}
          />
        )}
      </div>

      <CreateTaskModal
        open={createTaskOpen}
        defaultProject={defaultTaskProject}
        defaultAssignee={selectedAssignee === "all" ? "any" : selectedAssignee}
        projects={projects}
        onClose={() => setCreateTaskOpen(false)}
        onCreate={handleCreateTask}
      />

      <CreateNoteModal
        open={createNoteOpen}
        folders={folders}
        defaultFolderId={createNoteFolderId}
        onClose={() => setCreateNoteOpen(false)}
        onCreate={handleCreateNote}
      />

      <TaskDetailModal
        detail={activeDetail}
        loading={detailLoading}
        onClose={handleCloseDetail}
        onUpdate={handleUpdateTask}
        onDelete={handleDeleteTask}
        onAddComment={handleAddComment}
      />

      <ConnectAgentsModal
        open={connectOpen}
        mcpStatus={mcpStatus}
        onClose={() => setConnectOpen(false)}
      />
    </div>
  );
}

export default App;
