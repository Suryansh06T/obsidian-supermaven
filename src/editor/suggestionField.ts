import { StateField, StateEffect, type StateEffectType } from "@codemirror/state";

export interface ActiveSuggestion {
  stateId: number;
  text: string;
  from: number;
  to: number;
  priorDelete: number;
}

export const setSuggestionEffect: StateEffectType<ActiveSuggestion | null> =
  StateEffect.define<ActiveSuggestion | null>();

export const suggestionField = StateField.define<ActiveSuggestion | null>({
  create(): ActiveSuggestion | null {
    return null;
  },
  update(value: ActiveSuggestion | null, tr: any) {
    for (const effect of tr.effects) {
      if (effect.is(setSuggestionEffect)) {
        return effect.value;
      }
    }

    if (tr.docChanged && value) {
      return null;
    }

    return value;
  },
});
