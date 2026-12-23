export type Platform = "macosx" | "linux" | "windows";
export type Arch = "x86_64" | "aarch64";

export function detectPlatform(): Platform {
  const os = process.platform;
  if (os === "darwin") return "macosx";
  if (os === "linux") return "linux";
  if (os === "win32") return "windows";
  throw new Error(`Unsupported platform: ${os}`);
}

export function detectArch(): Arch {
  const arch = process.arch;
  if (arch === "x64") return "x86_64";
  if (arch === "arm64") return "aarch64";
  throw new Error(`Unsupported architecture: ${arch}`);
}

export function binaryName(): string {
  return detectPlatform() === "windows" ? "sm-agent.exe" : "sm-agent";
}

export function downloadUrl(): string {
  const platform = detectPlatform();
  const arch = detectArch();
  return `https://supermaven.com/api/download-path-v2?platform=${platform}&arch=${arch}&editor=neovim`;
}
