import { type App, Notice } from "obsidian";

export type LogLevel = "off" | "error" | "warn" | "info" | "debug" | "trace";

const LEVEL_VALUES: Record<LogLevel, number> = {
  off: 0,
  trace: 1,
  debug: 2,
  info: 3,
  warn: 4,
  error: 5,
};

export class Logger {
  private logLevel: LogLevel = "info";

  setLogLevel(level: LogLevel): void {
    this.logLevel = level;
  }

  private shouldLog(level: LogLevel): boolean {
    return LEVEL_VALUES[level] >= LEVEL_VALUES[this.logLevel];
  }

  private emit(level: LogLevel, msg: string): void {
    if (!this.shouldLog(level)) return;

    const prefix = `[supermaven]`;
    const formatted = `${prefix} [${level.toUpperCase()}] ${msg}`;

    switch (level) {
      case "error":
        console.error(formatted);
        break;
      case "warn":
        console.warn(formatted);
        break;
      default:
        console.log(formatted);
        break;
    }
  }

  error(msg: string): void {
    this.emit("error", msg);
  }

  warn(msg: string): void {
    this.emit("warn", msg);
  }

  info(msg: string): void {
    this.emit("info", msg);
  }

  debug(msg: string): void {
    this.emit("debug", msg);
  }

  trace(msg: string): void {
    this.emit("trace", msg);
  }

  showNotice(msg: string, duration?: number): void {
    new Notice(msg, duration);
  }
}

export const logger = new Logger();
