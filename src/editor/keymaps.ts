import { keymap, type Command } from "@codemirror/view";
import { Prec } from "@codemirror/state";
import { suggestionField, setSuggestionEffect, type ActiveSuggestion } from "./suggestionField";

function getSuggestion(view: any): ActiveSuggestion | null {
  return view.state.field(suggestionField);
}

const acceptSuggestion: Command = (view: any): boolean => {
  const suggestion = getSuggestion(view);
  if (!suggestion) return false;

  const { from, text, priorDelete } = suggestion;
  const effectiveFrom = Math.max(0, from - priorDelete);

  view.dispatch({
    changes: [
      { from: effectiveFrom, to: from, insert: "" },
      { from: from, to: from, insert: text },
    ],
    effects: setSuggestionEffect.of(null),
    scrollIntoView: true,
  });

  return true;
};

const acceptWord: Command = (view: any): boolean => {
  const suggestion = getSuggestion(view);
  if (!suggestion) return false;

  const wordMatch = suggestion.text.match(/^[\w_]+/);
  const partial = wordMatch ? wordMatch[0] : suggestion.text.charAt(0);

  const { from, priorDelete } = suggestion;
  const effectiveFrom = Math.max(0, from - priorDelete);

  const remaining = suggestion.text.slice(partial.length);
  const newSuggestion: ActiveSuggestion | null =
    remaining.length > 0
      ? {
          ...suggestion,
          text: remaining,
          from: from + partial.length,
          priorDelete: 0,
        }
      : null;

  view.dispatch({
    changes: [
      { from: effectiveFrom, to: from, insert: "" },
      { from: from, to: from, insert: partial },
    ],
    effects: setSuggestionEffect.of(newSuggestion),
    scrollIntoView: true,
  });

  return true;
};

const dismissSuggestion: Command = (view: any): boolean => {
  const suggestion = getSuggestion(view);
  if (!suggestion) return false;

  view.dispatch({
    effects: setSuggestionEffect.of(null),
  });

  return true;
};

export const supermavenKeymap = Prec.highest(
  keymap.of([
    {
      key: "Tab",
      run: acceptSuggestion,
    },
    {
      key: "Escape",
      run: dismissSuggestion,
    },
    {
      key: "Mod-Alt-]",
      mac: "Cmd-Alt-]",
      run: acceptWord,
    },
  ])
);
