import * as fs from "fs";
import * as path from "path";
import * as https from "https";
import { detectPlatform, detectArch, binaryName, downloadUrl } from "../util/platform";
import { logger } from "../util/logger";
import type SupermavenPlugin from "../main";

export class BinaryManager {
  private plugin: SupermavenPlugin;

  constructor(plugin: SupermavenPlugin) {
    this.plugin = plugin;
  }

  getBinaryDir(): string {
    const platform = detectPlatform();
    const arch = detectArch();
    const vaultConfigDir = this.plugin.app.vault.configDir;
    return path.join(
      vaultConfigDir,
      "plugins",
      "supermaven",
      "bin",
      `v20`,
      `${platform}-${arch}`
    );
  }

  getBinaryPath(): string {
    return path.join(this.getBinaryDir(), binaryName());
  }

  async ensureBinary(forceRedownload = false): Promise<string> {
    const binaryPath = this.getBinaryPath();

    if (!forceRedownload) {
      try {
        await fs.promises.access(binaryPath, fs.constants.X_OK);
        logger.debug(`Binary already exists at ${binaryPath}`);
        return binaryPath;
      } catch {
        logger.info("Binary not found, downloading...");
      }
    }

    const dir = this.getBinaryDir();
    await fs.promises.mkdir(dir, { recursive: true });

    const url = await this.resolveDownloadUrl();

    logger.showNotice("Downloading Supermaven binary...");
    logger.info(`Downloading sm-agent from ${url}`);

    await this.downloadFile(url, binaryPath);

    if (process.platform !== "win32") {
      await fs.promises.chmod(binaryPath, 0o755);
    }

    logger.info(`Binary downloaded to ${binaryPath}`);
    logger.showNotice("Supermaven binary downloaded successfully");
    return binaryPath;
  }

  private resolveDownloadUrl(): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const url = downloadUrl();
      logger.debug(`Fetching download URL from ${url}`);

      https
        .get(url, (res) => {
          let data = "";
          res.on("data", (chunk) => {
            data += chunk;
          });
          res.on("end", () => {
            try {
              const json = JSON.parse(data);
              if (json.downloadUrl) {
                resolve(json.downloadUrl);
              } else {
                reject(new Error("No downloadUrl in response"));
              }
            } catch (e) {
              reject(new Error(`Failed to parse download URL response: ${data}`));
            }
          });
        })
        .on("error", reject);
    });
  }

  private downloadFile(url: string, destPath: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const file = fs.createWriteStream(destPath);

      https
        .get(url, (response) => {
          if (response.statusCode !== 200) {
            reject(
              new Error(`Download failed with status ${response.statusCode}`)
            );
            return;
          }
          response.pipe(file);
          file.on("finish", () => {
            file.close();
            resolve();
          });
        })
        .on("error", (err) => {
          fs.promises.unlink(destPath).catch(() => {});
          reject(err);
        });

      file.on("error", (err) => {
        fs.promises.unlink(destPath).catch(() => {});
        reject(err);
      });
    });
  }
}
