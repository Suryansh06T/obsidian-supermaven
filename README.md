# obsidian-supermaven

Unofficial [Supermaven](https://supermaven.com/) AI completion plugin for Obsidian (desktop only).

> **Disclaimer**: This is an **unofficial community integration**. It is not built, endorsed, or supported by Supermaven Inc. The protocol was reverse-engineered from the open-source [supermaven-nvim](https://github.com/supermaven-inc/supermaven-nvim) plugin.

## Features

- Inline ghost-text completions as you type (like Copilot)
- Tab to accept, Esc to dismiss, Ctrl+Alt+] to accept next word
- Supports both Free and Pro tiers
- Per-filetype/per-folder ignore list
- Light and dark theme compatible styling

## Installation

### From BRAT (for beta testing)

1. Install the [BRAT](https://github.com/TfTHacker/obsidian42-brat) plugin
2. Add `supermaven` to the BRAT plugin list
3. Enter the repository URL for this plugin

### Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from this repository (or from the Releases page if a release is published)
2. Put them in your vault's `.obsidian/plugins/supermaven/` folder
3. Enable the plugin in Obsidian settings → Community plugins

## Setup

1. Enable the plugin in settings
2. The plugin will download the `sm-agent` binary automatically on first launch
3. Use the settings tab to either:
   - Click "Login" and follow the activation link in your browser (for Pro)
   - Or use the Free tier toggle

## Usage

- Start typing in any editor pane
- A grey ghost-text suggestion will appear after a brief pause
- Press **Tab** to accept the full suggestion
- Press **Esc** to dismiss the suggestion
- Press **Ctrl+Alt+]** (Cmd+Alt+] on Mac) to accept the next word only
- Suggestions can also be accepted/dismissed via the Command Palette

## Requirements

- Obsidian v1.5.0 or later
- **Desktop only** (macOS, Linux, Windows) — requires spawning a native binary

## Development

```bash
git clone https://github.com/Suryansh06T/obsidian-supermaven.git
cd obsidian-supermaven
npm install
npm run dev    # watch mode, rebuilds on changes
npm run build  # production build
```

## Architecture

```
src/
├── main.ts                 # Plugin entry point
├── settings.ts             # Settings tab + data model
├── agent/
│   ├── binaryManager.ts    # Download/locate/cache sm-agent binary
│   ├── agentProcess.ts     # Spawn + stdio framing + message bus
│   ├── protocolTypes.ts    # TS types for all protocol messages
│   └── authFlow.ts         # Activation/login handling
├── editor/
│   ├── stateSync.ts        # CM6 ViewPlugin: doc/cursor → agent
│   ├── suggestionField.ts  # CM6 StateField holding current suggestion
│   ├── ghostText.ts        # CM6 decoration/widget rendering
│   ├── keymaps.ts          # Accept / accept-word / dismiss
│   ├── textual.ts          # Completion derivation from response items
│   └── util.ts             # Editor utility functions
└── util/
    ├── platform.ts         # OS/arch detection
    └── logger.ts           # Logging
```

The plugin communicates with Supermaven's `sm-agent` binary over stdio using a JSON-based protocol (see `docs/protocol.md` for the full spec).

## License

MIT — see [LICENSE](LICENSE).
