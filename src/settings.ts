import { App, PluginSettingTab, Setting } from "obsidian";
import type SupermavenPlugin from "./main";
import { type LogLevel } from "./util/logger";

export interface SupermavenSettings {
  enabled: boolean;
  useProTier: boolean;
  ignoredFolders: string[];
  ignoredExtensions: string[];
  logLevel: LogLevel;
  authenticated: boolean;
  activateUrl: string | null;
}

export const DEFAULT_SETTINGS: SupermavenSettings = {
  enabled: true,
  useProTier: false,
  ignoredFolders: [],
  ignoredExtensions: [".canvas", ".excalidraw"],
  logLevel: "info",
  authenticated: false,
  activateUrl: null,
};

export class SupermavenSettingTab extends PluginSettingTab {
  plugin: SupermavenPlugin;

  constructor(app: App, plugin: SupermavenPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "Supermaven Settings" });

    new Setting(containerEl)
      .setName("Enable Supermaven")
      .setDesc("Toggle AI completions globally")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enabled)
          .onChange(async (value) => {
            this.plugin.settings.enabled = value;
            await this.plugin.saveSettings();
            if (value) {
              this.plugin.startSupermaven();
            } else {
              this.plugin.stopSupermaven();
            }
          })
      );

    new Setting(containerEl)
      .setName("Authentication")
      .setDesc(
        this.plugin.settings.authenticated
          ? "You are signed in to Supermaven"
          : "Not signed in"
      )
      .addButton((btn) => {
        if (this.plugin.settings.authenticated) {
          btn.setButtonText("Logout").onClick(async () => {
            this.plugin.logout();
          });
        } else {
          btn.setButtonText("Login").onClick(async () => {
            this.plugin.login();
          });
        }
      });

    new Setting(containerEl)
      .setName("Tier")
      .setDesc("Switch between Free and Pro")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("free", "Free")
          .addOption("pro", "Pro")
          .setValue(this.plugin.settings.useProTier ? "pro" : "free")
          .onChange(async (value) => {
            this.plugin.settings.useProTier = value === "pro";
            await this.plugin.saveSettings();
            if (this.plugin.settings.useProTier) {
              this.plugin.usePro();
            } else {
              this.plugin.useFree();
            }
          })
      );

    new Setting(containerEl)
      .setName("Ignored folders")
      .setDesc("Glob patterns for folders to exclude (one per line)")
      .addTextArea((textarea) =>
        textarea
          .setPlaceholder("templates\ndaily")
          .setValue(this.plugin.settings.ignoredFolders.join("\n"))
          .onChange(async (value) => {
            this.plugin.settings.ignoredFolders = value
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean);
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Ignored extensions")
      .setDesc("File extensions to exclude (one per line)")
      .addTextArea((textarea) =>
        textarea
          .setPlaceholder(".canvas\n.excalidraw")
          .setValue(this.plugin.settings.ignoredExtensions.join("\n"))
          .onChange(async (value) => {
            this.plugin.settings.ignoredExtensions = value
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean);
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Log level")
      .setDesc("How verbose the plugin logs are")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("off", "Off")
          .addOption("error", "Error")
          .addOption("warn", "Warn")
          .addOption("info", "Info")
          .addOption("debug", "Debug")
          .addOption("trace", "Trace")
          .setValue(this.plugin.settings.logLevel)
          .onChange(async (value) => {
            this.plugin.settings.logLevel = value as LogLevel;
            await this.plugin.saveSettings();
            this.plugin.logger.setLogLevel(value as LogLevel);
          })
      );

    new Setting(containerEl)
      .setName("Re-download binary")
      .setDesc("Force re-download the sm-agent binary")
      .addButton((btn) =>
        btn.setButtonText("Download").onClick(async () => {
          btn.setDisabled(true);
          btn.setButtonText("Downloading...");
          try {
            await this.plugin.binaryManager.ensureBinary(true);
            this.plugin.logger.showNotice("Binary downloaded successfully");
          } catch (e) {
            this.plugin.logger.showNotice(
              `Download failed: ${e instanceof Error ? e.message : String(e)}`
            );
          }
          btn.setDisabled(false);
          btn.setButtonText("Download");
        })
      );
  }
}
