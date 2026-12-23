import { EventEmitter } from "events";
import { spawn, type ChildProcess } from "child_process";
import {
  type OutboundMessage,
  type InboundMessage,
  type ResponseMessage,
  type MetadataMessage,
  type ActivationRequest,
  type ActivationSuccess,
  type ServiceTier,
  type PassthroughMessage,
  STDOUT_PREFIX,
} from "./protocolTypes";
import { logger } from "../util/logger";
import type SupermavenPlugin from "../main";

interface AgentEvents {
  response: (msg: ResponseMessage) => void;
  metadata: (msg: MetadataMessage) => void;
  activation_request: (msg: ActivationRequest) => void;
  activation_success: (msg: ActivationSuccess) => void;
  service_tier: (msg: ServiceTier) => void;
  crashed_permanently: () => void;
}

export declare interface AgentProcess {
  on<K extends keyof AgentEvents>(event: K, listener: AgentEvents[K]): this;
  emit<K extends keyof AgentEvents>(event: K, ...args: Parameters<AgentEvents[K]>): boolean;
}

export class AgentProcess extends EventEmitter {
  private plugin: SupermavenPlugin;
  private proc: ChildProcess | null = null;
  private buffer = "";
  private restartAttempts = 0;
  private maxRestartAttempts = 5;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(plugin: SupermavenPlugin) {
    super();
    this.plugin = plugin;
  }

  start(binaryPath: string): void {
    if (this.proc) {
      logger.warn("Agent process already running");
      return;
    }

    logger.info(`Spawning sm-agent: ${binaryPath} stdio`);

    this.proc = spawn(binaryPath, ["stdio"], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env },
    });

    this.proc.stdout?.on("data", (data: Buffer) => {
      this.onStdout(data);
    });

    this.proc.stderr?.on("data", (data: Buffer) => {
      logger.debug(`sm-agent stderr: ${data.toString().trim()}`);
    });

    this.proc.on("error", (err: Error) => {
      logger.error(`sm-agent process error: ${err.message}`);
      this.handleCrash();
    });

    this.proc.on("exit", (code: number | null, signal: string | null) => {
      logger.debug(`sm-agent exited (code: ${code}, signal: ${signal})`);
      this.proc = null;
      if (code !== 0) {
        this.handleCrash();
      }
    });

    this.restartAttempts = 0;
    this.send({ kind: "greeting", allowGitignore: false });
    logger.trace("Sent greeting to sm-agent");
  }

  stop(): void {
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }

    if (this.proc) {
      logger.debug("Stopping sm-agent");
      this.proc.kill("SIGTERM");
      setTimeout(() => {
        if (this.proc) {
          this.proc.kill("SIGKILL");
        }
      }, 3000);
      this.proc = null;
    }
  }

  restart(): void {
    this.stop();
    const binaryPath = this.plugin.binaryManager.getBinaryPath();
    this.start(binaryPath);
  }

  isRunning(): boolean {
    return this.proc !== null && !this.proc.killed;
  }

  send(msg: OutboundMessage): void {
    if (!this.proc || !this.proc.stdin) {
      logger.warn("Cannot send message: agent not running");
      return;
    }

    const json = JSON.stringify(msg) + "\n";
    logger.trace(`-> sm-agent: ${json.trim()}`);
    this.proc.stdin.write(json);
  }

  private onStdout(chunk: Buffer): void {
    this.buffer += chunk.toString("utf-8");

    while (true) {
      const newlineIdx = this.buffer.indexOf("\n");
      if (newlineIdx === -1) break;

      const line = this.buffer.slice(0, newlineIdx);
      this.buffer = this.buffer.slice(newlineIdx + 1);

      if (line.startsWith(STDOUT_PREFIX)) {
        const jsonStr = line.slice(STDOUT_PREFIX.length);
        try {
          const msg = JSON.parse(jsonStr) as InboundMessage;
          logger.trace(`<- sm-agent: ${jsonStr}`);
          this.processMessage(msg);
        } catch (e) {
          logger.error(`Failed to parse message: ${jsonStr}`);
        }
      } else {
        logger.debug(`Unknown stdout line (no prefix): ${line}`);
      }
    }
  }

  private processMessage(msg: InboundMessage): void {
    switch (msg.kind) {
      case "response":
        this.emit("response", msg as ResponseMessage);
        break;
      case "metadata":
        this.emit("metadata", msg as MetadataMessage);
        break;
      case "activation_request":
        this.emit("activation_request", msg as ActivationRequest);
        break;
      case "activation_success":
        this.emit("activation_success", msg as ActivationSuccess);
        break;
      case "service_tier":
        this.emit("service_tier", msg as ServiceTier);
        break;
      case "passthrough":
        this.processMessage((msg as PassthroughMessage).passthrough);
        break;
      case "popup":
      case "task_status":
      case "active_repo":
      case "apology":
      case "set":
        logger.trace(`Ignored message kind: ${msg.kind}`);
        break;
      default:
        logger.debug(`Unknown message kind: ${(msg as any).kind}`);
    }
  }

  private handleCrash(): void {
    if (this.restartAttempts >= this.maxRestartAttempts) {
      logger.error(
        `sm-agent crashed ${this.maxRestartAttempts} times. Giving up.`
      );
      this.emit("crashed_permanently");
      return;
    }

    const delay = Math.min(500 * Math.pow(2, this.restartAttempts), 5000);
    this.restartAttempts++;
    logger.warn(
      `sm-agent crashed, restarting in ${delay}ms (attempt ${this.restartAttempts}/${this.maxRestartAttempts})`
    );

    this.restartTimer = setTimeout(() => {
      logger.info("Attempting sm-agent restart...");
      const binaryPath = this.plugin.binaryManager.getBinaryPath();
      this.start(binaryPath);
    }, delay);
  }
}
