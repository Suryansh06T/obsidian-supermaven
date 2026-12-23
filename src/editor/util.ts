import { type App } from "obsidian";

export function getActiveFileCursorOffset(app: App): number | null {
  const view = (app.workspace as any).getActiveViewOfType?.("markdown");
  if (!view) return null;

  const editor = view.editor;
  if (!editor) return null;

  const cursor = editor.getCursor();
  const content = editor.getValue();
  const lines = content.split("\n");

  let offset = 0;
  for (let i = 0; i < cursor.line; i++) {
    offset += lines[i].length + 1;
  }
  offset += cursor.ch;

  return offset;
}
