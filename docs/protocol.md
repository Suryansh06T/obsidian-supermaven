# Supermaven sm-agent Protocol Specification

> Derived from `supermaven-nvim` commit (latest as of 2025). The protocol is JSON over
> stdio with newline-delimited framing. There is no public HTTP API or documented
> third-party protocol — this is a clean-room reverse-engineering of the Neovim client.

---

## 1. Binary Download & Platform Support

### Download URL

```
GET https://supermaven.com/api/download-path-v2?platform=<platform>&arch=<arch>&editor=neovim
```

Response (JSON):
```json
{ "downloadUrl": "https://..." }
```

### Platform / Arch Mapping

| `os_uname.sysname` | platform string |
|---|---|
| `Darwin` | `macosx` |
| `Linux` | `linux` |
| `Windows_NT` | `windows` |

| `os_uname.machine` | arch string |
|---|---|
| `arm64` / `aarch64` | `aarch64` |
| `x86_64` | `x86_64` |

### Cache Path

```
~/.supermaven/binary/v20/<platform>-<arch>/sm-agent
~/.supermaven/binary/v20/<platform>-<arch>/sm-agent.exe   (Windows)
```

Respects `$XDG_DATA_HOME` if set (substituting `$XDG_DATA_HOME/supermaven` for
`~/.supermaven`). Permissions: `chmod 755` after download.

---

## 2. Process Spawn

### Command

```
sm-agent stdio
```

Pipes: stdin (writable), stdout (readable), stderr (readable).

### Startup Sequence

1. Spawn the binary with `stdio` argument.
2. Send a `greeting` message to stdin.
3. Start a read loop on stdout.

---

## 3. Stdout Framing

All messages from the binary to the editor are **newline-delimited JSON** with a
**mandatory prefix** `"SM-MESSAGE "`.

```
SM-MESSAGE <json>\n
```

The reader buffer: accumulate incoming chunks, split on `\n`, for each line:
- If line starts with `"SM-MESSAGE "`, strip the 11-character prefix and parse the remainder as JSON.
- Otherwise, log the raw line as an unknown message and ignore.

---

## 4. Inbound Message Types (binary → editor)

### 4.1 `response`

Carries completion items for a previously submitted state.

```json
{
  "kind": "response",
  "stateId": "<string>",
  "items": [ <ResponseItem>, ... ]
}
```

`stateId` is a string representation of the integer `newId` sent in the corresponding
`state_update`. Items are appended to an array stored keyed by `stateId` in the
editor's state map.

### 4.2 `metadata`

```json
{
  "kind": "metadata",
  "dustStrings": ["...", ...]
}
```

`dustStrings` contains strings that are considered "dust" (e.g. closing brackets)
for the editor to filter out of completions.

### 4.3 `activation_request`

Sent when the binary needs the user to log in via a browser.

```json
{
  "kind": "activation_request",
  "activateUrl": "https://supermaven.com/activate/..."
}
```

The editor should open the URL in an external browser and show a modal/notice
to the user. The binary will send `activation_success` when the user completes
the flow.

### 4.4 `activation_success`

```json
{
  "kind": "activation_success"
}
```

Dismiss the activation modal. The binary is now authenticated and ready.

### 4.5 `service_tier`

```json
{
  "kind": "service_tier",
  "display": "Supermaven Free" | "Supermaven Pro" | ...
}
```

Sent once per session after activation. The editor may log/display the tier name.

### 4.6 `passthrough`

A passthrough wrapper around another message type:

```json
{
  "kind": "passthrough",
  "passthrough": { <inner message> }
}
```

Recursively unwrap and process the inner message.

### 4.7 Ignored Message Types

These are sent but not used by the Neovim client:

- `"popup"` — unused
- `"task_status"` — unused
- `"active_repo"` — unused
- `"set"` — unused
- `"apology"` — legacy, unused

---

## 5. Response Item Types

Each `response.items[]` entry is a tagged union discriminated by `kind`:

### `text`

```json
{ "kind": "text", "text": "<string>" }
```

Append `text` to the output being built for this state.

### `delete`

```json
{ "kind": "delete", "verify": "<string>", "text": "<string>" }
```

Delete the next line after cursor if it matches `verify`. The `text` field
contains the actual line content.

### `dedent`

```json
{ "kind": "dedent", "text": "<string>" }
```

Accumulate dedent characters (e.g. backspace-like removal). On accept, the
number of `dedent` characters determines how many characters before the cursor
to delete (the `prior_delete` value).

### `end`

```json
{ "kind": "end" }
```

Terminates the completion stream for this state. If there is accumulated output
with a newline, force-complete it; otherwise discard.

### `barrier`

```json
{ "kind": "barrier" }
```

Yield any accumulated text as a completion result. If output is non-empty after
trimming, force-complete immediately.

### `finish_edit`

```json
{ "kind": "finish_edit" }
```

Same behavior as `barrier`.

### `skip`

```json
{ "kind": "skip", "n": <int> }
```

Skip `n` lines ahead in the buffer without modifying them.

### `jump`

```json
{
  "kind": "jump",
  "fileName": "<string>",
  "lineNumber": <int>,
  "verify": "<string>",
  "precede": ["<string>", ...],
  "follow": ["<string>", ...],
  "isCreateFile": <boolean>
}
```

Cross-file jump completion. Not rendered as inline text — ignored for inline
completion purposes.

---

## 6. Outbound Message Types (editor → binary)

All messages are **newline-delimited JSON** (no prefix). Written to stdin.

### 6.1 `greeting`

Sent once immediately after spawning the binary.

```json
{ "kind": "greeting", "allowGitignore": false }
```

### 6.2 `state_update`

Sent on cursor movement and/or document changes (polled at 25ms intervals).

```json
{
  "kind": "state_update",
  "newId": "<monotonically-increasing-integer-as-string>",
  "updates": [
    {
      "kind": "cursor_update",
      "path": "<absolute-file-path>",
      "offset": <byte-offset>
    },
    {
      "kind": "file_update",
      "path": "<absolute-file-path>",
      "content": "<full-buffer-text>"
    }
  ]
}
```

- `newId` is a monotonically increasing integer converted to string. It is used
  by the binary to correlate responses with editor state.
- `updates` always contains at least a `cursor_update`. If the document content
  changed since the last `state_update`, the corresponding `file_update` is
  included. Multiple changed documents can be batched.
- Content is the **full buffer text**, not a diff.
- Path is the absolute file path.

### 6.3 `inform_file_changed`

Sent when the editor switches to or modifies a file (before the next `state_update`).

```json
{ "kind": "inform_file_changed", "path": "<absolute-file-path>" }
```

### 6.4 `use_free_version`

```json
{ "kind": "use_free_version" }
```

Switches the binary to free tier. No response expected, but an `activation_request`
may arrive if the binary needs re-authentication.

### 6.5 `logout`

```json
{ "kind": "logout" }
```

Logs out the current session. The binary will reset its auth state.

### 6.6 `use_pro`

Attempts to initiate the Pro activation flow. The Neovim client handles this by
checking if `activate_url` was already received from an earlier `activation_request`
message (presumably from startup). If so, it re-opens the URL. If not, it shows
an error. (This is a client-side behavior — the binary may also send a fresh
`activation_request` in response.)

No specific outbound message named `"use_pro"` was found in the Lua source —
the Neovim client handles Pro activation by reusing the stored `activate_url`
and opening the browser. **The binary already knows the user's tier** based on
the authenticated session.

---

## 7. State Machine

### Initialization
1. Download binary (if not cached).
2. Spawn `sm-agent stdio` with stdin/stdout/stderr pipes.
3. Send `greeting`.
4. Start stdout read loop (buffer + split on `\n` + prefix strip + JSON parse).

### Polling Loop (25ms interval)
1. If `wants_polling` is `false`, skip.
2. If > 5 seconds since last `provide_inline_completion_items`, stop polling.
3. Read cursor position, line-before/after cursor, and full buffer text.
4. Send `state_update` with current `cursor_update` + any pending `file_update`s.
5. Store `prefix` (text before cursor) and empty `completion` array in `state_map[newId]`.
6. Check all completed states in `state_map` against current prefix, select the
   longest-matching completion.
7. Derive display text from the matching completion's response items using the
   text processing rules (handling `dedent`, `text`, `delete`, `end`, `barrier`,
   `finish_edit`, `skip`, `jump`).
8. If a valid text completion is found, render it as ghost text. If it is
   `is_incomplete`, keep polling for more items.

### State Map Management
- States are stored keyed by their integer `stateId`.
- `max_state_id_retention = 50` — states older than `current_state_id - 50` are purged.
- States are matched against the current prefix to find the longest completion.

### Acceptance
1. Compute `prior_delete` from dedent length.
2. Delete `prior_delete` characters before cursor.
3. Insert completion text.
4. Advance cursor to end of inserted text.
5. Dispose ghost text.

---

## 8. Limits & Quirks

- **Hard file size limit**: 10 MB. Files exceeding this are silently skipped.
- **Polling rate**: every 25ms (libuv timer). This effectively acts as the
  debounce mechanism — rapid keystrokes are coalesced by the timer.
- **Full text, not diff**: Every `file_update` sends the complete buffer text,
  not a diff/patch. For large files this is wasteful but reliable.
- **File type filtering**: The Neovim client skips files whose `filetype` is in
  the `ignore_filetypes` list, checked before any message is sent.
- **Timeout**: Polling stops 5 seconds after the last `provide_inline_completion_items` call.
- **`newId` encoding**: The integer state counter is converted to string with
  `tostring()` when sent; the binary returns it as a string in `stateId`.
- **Frame delimiter**: Always `\n` (LF). No length-prefixed framing.
- **Output prefix**: Every line from stdout starts with `SM-MESSAGE `. This is
  **not** an artifact of the libuv pipe — the binary itself emits this prefix.
