import {
  ViewPlugin,
  type ViewUpdate,
  type EditorView,
} from "@codemirror/view";
import { getActiveFileCursorOffset } from "./util";
import type { AgentProcess } from "../agent/agentProcess";
import type SupermavenPlugin from "../main";
import { logger } from "../util/logger";

export interface SyncState {
  currentStateId: number;
  lastSentContent: string;
  lastSentPath: string;
  debounceTimer: ReturnType<typeof setTimeout> | null;
  paused: boolean;
}

export function createStateSyncPlugin(
  plugin: SupermavenPlugin,
  agent: AgentProcess
) {
  const state: SyncState = {
    currentStateId: 0,
    lastSentContent: "",
    lastSentPath: "",
    debounceTimer: null,
    paused: false,
  };

  return ViewPlugin.fromClass(
    class {
      update(update: ViewUpdate): void {
        if (state.paused) return;

        if (!update.docChanged && !update.selectionSet) return;

        if (update.docChanged || update.selectionSet) {
          scheduleUpdate(update.view, plugin, agent, state);
        }
      }
    }
  );
}

function scheduleUpdate(
  view: EditorView,
  plugin: SupermavenPlugin,
  agent: AgentProcess,
  state: SyncState
): void {
  if (state.debounceTimer) {
    clearTimeout(state.debounceTimer);
  }

  state.debounceTimer = setTimeout(() => {
    performUpdate(view, plugin, agent, state);
  }, 75);
}

function performUpdate(
  _view: EditorView,
  plugin: SupermavenPlugin,
  agent: AgentProcess,
  state: SyncState
): void {
  const activeFile = plugin.app.workspace.getActiveFile();
  if (!activeFile) return;

  const filePath = activeFile.path;
  const content = _view.state.doc.toString();

  if (shouldIgnoreFile(plugin, filePath)) return;

  const offset = getActiveFileCursorOffset(plugin.app);
  if (offset === null) return;

  state.currentStateId++;

  const cursorUpdate = {
    kind: "cursor_update" as const,
    path: filePath,
    offset,
  };

  const updates: any[] = [cursorUpdate];

  if (content !== state.lastSentContent || filePath !== state.lastSentPath) {
    updates.push({
      kind: "file_update" as const,
      path: filePath,
      content,
    });
    agent.send({
      kind: "inform_file_changed",
      path: filePath,
    });
  }

  agent.send({
    kind: "state_update",
    newId: String(state.currentStateId),
    updates,
  });

  state.lastSentContent = content;
  state.lastSentPath = filePath;

  logger.trace(
    `Sent state_update #${state.currentStateId} for ${filePath} @ offset ${offset}`
  );
}

function shouldIgnoreFile(
  plugin: SupermavenPlugin,
  filePath: string
): boolean {
  if (!plugin.settings.enabled) return true;

  for (const ext of plugin.settings.ignoredExtensions) {
    if (filePath.endsWith(ext)) return true;
  }

  for (const folder of plugin.settings.ignoredFolders) {
    if (filePath.startsWith(folder + "/") || filePath === folder) return true;
  }

  return false;
}
