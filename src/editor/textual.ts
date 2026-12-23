import {
  type ResponseItem,
  type TextCompletion,
  type JumpCompletion,
  type DeleteCompletion,
  type SkipCompletion,
  type AnyCompletion,
  type CompletionParams,
} from "../agent/protocolTypes";

function findFirstNonEmptyNewline(s: string): number | null {
  let seenNonWhitespace = false;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\n" && seenNonWhitespace) {
      return i;
    } else if (!isWhitespace(s[i])) {
      seenNonWhitespace = true;
    }
  }
  return null;
}

function isAllDust(line: string, dustStrings: string[]): boolean {
  let lineHolding = line;
  while (lineHolding.length > 0) {
    const originalLength = lineHolding.length;
    lineHolding = lineHolding.trimStart();
    for (const dust of dustStrings) {
      if (lineHolding.startsWith(dust)) {
        lineHolding = lineHolding.slice(dust.length);
      }
    }
    if (lineHolding.length === originalLength) return false;
  }
  return true;
}

function hasLeadingNewline(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\n") return true;
    if (!isWhitespace(s[i])) return false;
  }
  return false;
}

function findLastNewline(s: string): number | null {
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i] === "\n") return i;
  }
  return null;
}

function isWhitespace(char: string): boolean {
  return (
    char === " " ||
    char === "\t" ||
    char === "\n" ||
    char === "\r" ||
    char === "\v" ||
    char === "\f"
  );
}

function trimEnd(s: string): string {
  return s.replace(/\s*$/, "");
}

function trim(s: string): string {
  return s.trim();
}

function canDelete(params: CompletionParams): boolean {
  const trimmed = trim(params.lineBeforeCursor);
  if (
    trimmed === "" &&
    !isAllDust(params.lineAfterCursor, params.dustStrings)
  ) {
    return false;
  }
  return true;
}

function finishCompletion(
  output: string,
  dedent: string,
  params: CompletionParams,
  fullCompletionIndex: number | null
): TextCompletion | null {
  if (!canDelete(params)) return null;
  const hasTrailingCharacters = trim(params.lineAfterCursor).length > 0;
  const outputTrimmed = trim(output);
  if (outputTrimmed === "") return null;

  if (hasLeadingNewline(output)) {
    const firstNonEmptyLine = findFirstNonEmptyNewline(output);
    const lastNewLine = findLastNewline(output);
    if (firstNonEmptyLine !== null && lastNewLine !== null) {
      const text = output.slice(0, lastNewLine);
      return {
        kind: "text",
        text,
        dedent,
        shouldRetry: null,
        isIncomplete: false,
        sourceStateId: params.sourceStateId,
        completionIndex: fullCompletionIndex,
      };
    }
    return null;
  } else {
    const index = findFirstNonEmptyNewline(output);
    if (index !== null) {
      const text = output.slice(0, index);
      return {
        kind: "text",
        text,
        dedent,
        shouldRetry: true,
        isIncomplete: false,
        sourceStateId: params.sourceStateId,
        completionIndex: null,
      };
    }
    if (params.canRetry) {
      if (hasTrailingCharacters) {
        return {
          kind: "text",
          text: output,
          dedent,
          shouldRetry: true,
          isIncomplete: true,
          sourceStateId: params.sourceStateId,
          completionIndex: null,
        };
      }
      if (trim(params.lineBeforeCursor) === "") {
        return {
          kind: "text",
          text: output,
          dedent,
          shouldRetry: true,
          isIncomplete: true,
          sourceStateId: params.sourceStateId,
          completionIndex: null,
        };
      }
      return {
        kind: "text",
        text: output,
        dedent,
        shouldRetry: true,
        isIncomplete: true,
        sourceStateId: params.sourceStateId,
        completionIndex: null,
      };
    }

    if (hasTrailingCharacters) return null;
    if (trim(params.lineBeforeCursor) === "") return null;
    if (params.canShowPartialLine) {
      return {
        kind: "text",
        text: output,
        dedent,
        shouldRetry: true,
        isIncomplete: true,
        sourceStateId: params.sourceStateId,
        completionIndex: null,
      };
    }
    return null;
  }
}

function forceComplete(
  output: string,
  dedent: string,
  params: CompletionParams,
  completionIndex: number
): TextCompletion {
  const result = finishCompletion(
    output + "\n",
    dedent,
    params,
    completionIndex
  );
  if (result === null) {
    return {
      kind: "text",
      text: "",
      dedent: "",
      shouldRetry: null,
      isIncomplete: false,
      sourceStateId: params.sourceStateId,
      completionIndex: null,
    };
  }
  return result;
}

export const textual = {
  deriveCompletion(
    completion: ResponseItem[],
    params: CompletionParams
  ): AnyCompletion | null {
    let output = "";
    const deleteLines: string[] = [];
    let dedent = "";

    for (
      let completionIndex = 0;
      completionIndex < completion.length;
      completionIndex++
    ) {
      const responseItem = completion[completionIndex];

      if (responseItem.kind === "end") {
        if (output.includes("\n")) {
          return forceComplete(output, dedent, params, completionIndex);
        } else {
          return null;
        }
      }

      if (deleteLines.length > 0 && responseItem.kind !== "delete") {
        return {
          kind: "delete",
          lines: deleteLines,
          completionIndex: completionIndex,
          sourceStateId: params.sourceStateId,
        } as DeleteCompletion;
      }

      if (responseItem.kind === "text") {
        output += responseItem.text;
      } else if (
        responseItem.kind === "barrier" ||
        responseItem.kind === "finish_edit"
      ) {
        if (trim(output) !== "") {
          return forceComplete(output, dedent, params, completionIndex);
        }
      } else if (responseItem.kind === "dedent") {
        dedent += responseItem.text;
      } else if (responseItem.kind === "jump") {
        if (trim(output) !== "") {
          return {
            kind: "jump",
            fileName: responseItem.fileName,
            lineNumber: responseItem.lineNumber,
            verify: responseItem.verify,
            precede: responseItem.precede,
            follow: responseItem.follow,
            completionIndex: completionIndex + 1,
            sourceStateId: params.sourceStateId,
            isCreateFile: responseItem.isCreateFile,
          } as JumpCompletion;
        } else {
          break;
        }
      } else if (responseItem.kind === "delete") {
        if (trim(output) !== "") {
          return forceComplete(output, dedent, params, completionIndex);
        }
        const followingLine = params.getFollowingLine(deleteLines.length);
        if (trimEnd(responseItem.verify) === trimEnd(followingLine)) {
          deleteLines.push(followingLine);
        }
      } else if (responseItem.kind === "skip") {
        if (trim(output) !== "") {
          return forceComplete(output, dedent, params, completionIndex);
        }
        return {
          kind: "skip",
          n: responseItem.n,
          completionIndex: completionIndex + 1,
          sourceStateId: params.sourceStateId,
        } as SkipCompletion;
      }
    }

    output = trimEnd(output);
    const index = findFirstNonEmptyNewline(output);
    if (index !== null) {
      output = output.slice(0, index);
    }

    return finishCompletion(output, dedent, params, null);
  },
};
