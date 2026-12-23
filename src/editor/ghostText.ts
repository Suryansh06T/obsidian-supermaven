import {
  Decoration,
  type DecorationSet,
  WidgetType,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { suggestionField } from "./suggestionField";

class GhostTextWidget extends WidgetType {
  readonly text: string;
  readonly isMultiline: boolean;

  constructor(text: string) {
    super();
    this.text = text;
    this.isMultiline = text.includes("\n");
  }

  eq(other: GhostTextWidget): boolean {
    return other.text === this.text;
  }

  toDOM(): HTMLElement {
    const span = document.createElement("span");
    span.className = this.isMultiline
      ? "supermaven-ghost-text-multiline"
      : "supermaven-ghost-text";
    span.textContent = this.text;
    return span;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

function ghostTextDeco(view: EditorView): DecorationSet {
  const suggestion = view.state.field(suggestionField);
  if (!suggestion) return Decoration.none;

  const { from, text } = suggestion;
  const widget = new GhostTextWidget(text);
  return Decoration.set([Decoration.widget({ widget, side: 1 }).range(from)]);
}

export const ghostTextPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = ghostTextDeco(view);
    }

    update(update: ViewUpdate): void {
      this.decorations = ghostTextDeco(update.view);
    }
  },
  { decorations: (v: any) => v.decorations }
);
