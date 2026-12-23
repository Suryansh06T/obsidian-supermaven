import { Plugin } from "obsidian";
import {
  DEFAULT_SETTINGS,
  SupermavenSettingTab,
  type SupermavenSettings,
} from "./settings";
import { BinaryManager } from "./agent/binaryManager";
import { AgentProcess } from "./agent/agentProcess";
import { AuthFlow } from "./agent/authFlow";
import { createStateSyncPlugin } from "./editor/stateSync";
import {
  suggestionField,
  setSuggestionEffect,
} from "./editor/suggestionField";
import { ghostTextPlugin } from "./editor/ghostText";
import { supermavenKeymap } from "./editor/keymaps";
import type { ResponseMessage, TextCompletion } from "./agent/protocolTypes";
import { logger } from "./util/logger";
import { textual } from "./editor/textual";

interface CompletionEntry {
  stateId: number;
  prefix: string;
  responseItems: any[];
}

export default class SupermavenPlugin extends Plugin {
  settings!: SupermavenSettings;
  binaryManager!: BinaryManager;
  agentProcess!: AgentProcess;
  authFlow!: AuthFlow;
  logger = logger;
  private completionState: CompletionEntry[] = [];

  async onload(): Promise<void> {
    await this.loadSettings();
    this.logger.setLogLevel(this.settings.logLevel);
    this.logger.info("Supermaven plugin loading...");

    this.binaryManager = new BinaryManager(this);
    this.agentProcess = new AgentProcess(this);
    this.authFlow = new AuthFlow(this, this.agentProcess);

    this.registerEditorExtension([
      suggestionField,
      ghostTextPlugin,
      supermavenKeymap,
      createStateSyncPlugin(this, this.agentProcess),
    ]);

    this.addSettingTab(new SupermavenSettingTab(this.app, this));

    this.addCommand({
      id: "supermaven-toggle",
      name: "Toggle Supermaven",
      callback: () => this.toggleSupermaven(),
    });

    this.addCommand({
      id: "supermaven-login",
      name: "Login to Supermaven",
      callback: () => this.login(),
    });

    this.addCommand({
      id: "supermaven-logout",
      name: "Logout of Supermaven",
      callback: () => this.logout(),
    });

    this.agentProcess.on("response", (msg: ResponseMessage) => {
      this.handleResponse(msg);
    });

    if (this.settings.enabled) {
      this.startSupermaven();
    }
  }

  onunload(): void {
    this.logger.info("Supermaven plugin unloading...");
    this.stopSupermaven();
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign(
      {},
      DEFAULT_SETTINGS,
      await this.loadData()
    );
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  async startSupermaven(): Promise<void> {
    try {
      const binaryPath = await this.binaryManager.ensureBinary();
      this.agentProcess.start(binaryPath);
      this.logger.info("Supermaven started");
    } catch (err) {
      this.logger.error(
        `Failed to start Supermaven: ${err instanceof Error ? err.message : String(err)}`
      );
      this.logger.showNotice(
        `Failed to start Supermaven: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  stopSupermaven(): void {
    this.agentProcess.stop();
    this.logger.info("Supermaven stopped");
  }

  toggleSupermaven(): void {
    if (this.agentProcess.isRunning()) {
      this.stopSupermaven();
    } else {
      this.startSupermaven();
    }
  }

  isRunning(): boolean {
    return this.agentProcess.isRunning();
  }

  login(): void {
    this.authFlow.login();
  }

  logout(): void {
    this.authFlow.logout();
  }

  useFree(): void {
    this.agentProcess.send({ kind: "use_free_version" });
  }

  usePro(): void {
    this.authFlow.usePro();
  }

  private handleResponse(msg: ResponseMessage): void {
    const stateId = parseInt(msg.stateId, 10);
    let entry = this.completionState.find((s) => s.stateId === stateId);
    if (!entry) {
      entry = { stateId, prefix: "", responseItems: [] };
      this.completionState.push(entry);
    }
    for (const item of msg.items) {
      entry.responseItems.push(item);
    }

    this.tryRenderCompletion(entry);
  }

  private tryRenderCompletion(entry: CompletionEntry): void {
    const view = (this.app.workspace as any).getActiveViewOfType?.("markdown");
    if (!view) return;
    const editor = view.editor;
    if (!editor) return;

    const cursor = editor.getCursor();
    const content = editor.getValue();
    const lines = content.split("\n");
    const lineBeforeCursor = lines[cursor.line]
      ? lines[cursor.line].slice(0, cursor.ch)
      : "";
    const lineAfterCursor = lines[cursor.line]
      ? lines[cursor.line].slice(cursor.ch)
      : "";
    const fullPrefix = this.getTextBeforeCursor(editor, cursor, content);

    const getFollowingLine = (index: number): string => {
      const line = lines[cursor.line + 1 + index];
      return line ?? "";
    };

    const result = textual.deriveCompletion(entry.responseItems, {
      lineBeforeCursor,
      lineAfterCursor,
      getFollowingLine,
      dustStrings: [],
      canShowPartialLine: true,
      canRetry: true,
      sourceStateId: entry.stateId,
    });

    if (!result || result.kind !== "text") return;

    const cmEditor = (view as any).editor?.cm;
    if (!cmEditor) return;
    const editorView = (cmEditor as any).view;
    if (!editorView) return;

    editorView.dispatch({
      effects: setSuggestionEffect.of({
        stateId: entry.stateId,
        text: (result as TextCompletion).text,
        from: fullPrefix.length,
        to: fullPrefix.length,
        priorDelete: (result as TextCompletion).dedent.length,
      }),
    });
  }

  private getTextBeforeCursor(
    editor: any,
    cursor: { line: number; ch: number },
    content: string
  ): string {
    const lines = content.split("\n");
    let offset = 0;
    for (let i = 0; i < cursor.line; i++) {
      offset += lines[i].length + 1;
    }
    offset += cursor.ch;
    return content.slice(0, offset);
  }
}
