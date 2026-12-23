import { Notice, Platform } from "obsidian";
import { AgentProcess } from "./agentProcess";
import type { ActivationRequest, ActivationSuccess } from "./protocolTypes";
import { logger } from "../util/logger";
import type SupermavenPlugin from "../main";

export class AuthFlow {
  private plugin: SupermavenPlugin;
  private agent: AgentProcess;

  constructor(plugin: SupermavenPlugin, agent: AgentProcess) {
    this.plugin = plugin;
    this.agent = agent;

    this.agent.on("activation_request", (msg: ActivationRequest) => {
      this.handleActivationRequest(msg);
    });

    this.agent.on("activation_success", (_msg: ActivationSuccess) => {
      this.handleActivationSuccess();
    });
  }

  login(): void {
    if (!this.agent.isRunning()) {
      logger.warn("Agent not running, cannot login");
      new Notice("Supermaven agent is not running. Please start it first.");
      return;
    }

    if (this.plugin.settings.activateUrl) {
      this.openActivationUrl(this.plugin.settings.activateUrl);
    } else {
      new Notice(
        "No activation URL available. Try switching to Pro tier to trigger one."
      );
      logger.debug("No activateUrl stored, sending use_free to trigger");
      this.agent.send({ kind: "use_free_version" });
    }
  }

  logout(): void {
    this.agent.send({ kind: "logout" });
    this.plugin.settings.authenticated = false;
    this.plugin.settings.activateUrl = null;
    this.plugin.saveSettings();
    logger.info("Logged out of Supermaven");
    new Notice("Logged out of Supermaven");
  }

  usePro(): void {
    if (!this.agent.isRunning()) {
      logger.warn("Agent not running");
      return;
    }

    if (this.plugin.settings.activateUrl) {
      this.openActivationUrl(this.plugin.settings.activateUrl);
    } else {
      new Notice(
        "No activation URL yet. The agent should provide one shortly."
      );
    }
  }

  private handleActivationRequest(msg: ActivationRequest): void {
    logger.info(`Activation URL received: ${msg.activateUrl}`);
    this.plugin.settings.activateUrl = msg.activateUrl;
    this.plugin.saveSettings();
    this.openActivationUrl(msg.activateUrl);
  }

  private handleActivationSuccess(): void {
    logger.info("Supermaven activated successfully");
    this.plugin.settings.authenticated = true;
    this.plugin.saveSettings();
    new Notice("Supermaven activated successfully!");
  }

  private openActivationUrl(url: string): void {
    new Notice(
      "Opening Supermaven activation page in your browser...",
      5000
    );

    if (Platform.isDesktopApp) {
      try {
        const { shell } = require("electron");
        shell.openExternal(url);
      } catch {
        window.open(url, "_blank");
      }
    } else {
      window.open(url, "_blank");
    }
  }
}
