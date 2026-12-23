import { textual } from "../src/editor/textual";
import type { ResponseItem, CompletionParams } from "../src/agent/protocolTypes";

function makeParams(overrides?: Partial<CompletionParams>): CompletionParams {
  return {
    lineBeforeCursor: "const x = ",
    lineAfterCursor: "",
    getFollowingLine: () => "",
    dustStrings: [")", "]", "}"],
    canShowPartialLine: true,
    canRetry: true,
    sourceStateId: 1,
    ...overrides,
  };
}

function assert(condition: boolean, msg: string): void {
  if (!condition) throw new Error(`Assertion failed: ${msg}`);
  console.log(`  ✓ ${msg}`);
}

function testTextWithoutEndReturnsPartial(): void {
  const items: ResponseItem[] = [{ kind: "text", text: "42;" }];

  const result = textual.deriveCompletion(items, makeParams());
  assert(result !== null, "text without end should produce a result");
  assert(result!.kind === "text", "should be text completion");
  assert(
    (result as any).isIncomplete === true,
    "should be marked incomplete (needs more items or barrier)"
  );
}

function testEndWithNewlineCompletes(): void {
  const items: ResponseItem[] = [
    { kind: "text", text: "foo()\n" },
    { kind: "end" },
  ];

  const result = textual.deriveCompletion(items, makeParams());
  assert(result !== null, "end with newline should produce a result");
  assert(result!.kind === "text", "should be text completion");
  // The completion extracts first line (before first non-empty newline)
  assert(
    (result as any).text === "foo()",
    `text should be "foo()", got "${(result as any).text}"`
  );
}

function testBarrierYieldsPartial(): void {
  const items: ResponseItem[] = [
    { kind: "text", text: "hello" },
    { kind: "barrier" },
    { kind: "text", text: " world" },
  ];

  const result = textual.deriveCompletion(items, makeParams());
  assert(result !== null, "barrier should yield current text");
  assert(
    (result as any).text === "hello",
    `barrier should yield "hello", got "${(result as any).text}"`
  );
}

function testDedentAndEndWithNewline(): void {
  const items: ResponseItem[] = [
    { kind: "dedent", text: "  " },
    { kind: "text", text: "result\n" },
    { kind: "end" },
  ];

  const result = textual.deriveCompletion(
    items,
    makeParams({ lineBeforeCursor: "  const x = " })
  );
  assert(result !== null, "dedent + newline result should not be null");
  assert(
    (result as any).dedent === "  ",
    `dedent should be "  ", got "${(result as any).dedent}"`
  );
  assert(
    (result as any).text === "result",
    `text should be "result", got "${(result as any).text}"`
  );
}

function testEmptyEndReturnsNull(): void {
  const items: ResponseItem[] = [{ kind: "end" }];

  const result = textual.deriveCompletion(items, makeParams());
  assert(result === null, "empty end should return null");
}

function testSkip(): void {
  const items: ResponseItem[] = [
    { kind: "skip", n: 3 },
    { kind: "text", text: "after skip\n" },
  ];

  const result = textual.deriveCompletion(items, makeParams());
  assert(result !== null, "skip result should not be null");
  assert(result!.kind === "skip", "result should be skip completion");
  assert((result as any).n === 3, "skip n should be 3");
}

function testDelete(): void {
  const items: ResponseItem[] = [
    { kind: "delete", verify: "old_line", text: "old_line" },
    { kind: "text", text: "new_line" },
  ];

  const result = textual.deriveCompletion(items, makeParams({
    getFollowingLine: () => "old_line",
  }));
  assert(result !== null, "delete result should not be null");
  assert(result!.kind === "delete", "result should be delete completion");
  assert(
    (result as any).lines.length === 1,
    "should have one delete line"
  );
}

function testMultipleTextItems(): void {
  const items: ResponseItem[] = [
    { kind: "text", text: "hello " },
    { kind: "text", text: "world" },
    { kind: "barrier" },
  ];

  const result = textual.deriveCompletion(items, makeParams());
  assert(result !== null, "multiple text items should produce a result");
  assert(
    (result as any).text === "hello world",
    `should concatenate: "hello world", got "${(result as any).text}"`
  );
}

function testTextWithEndNoNewlineReturnsNull(): void {
  const items: ResponseItem[] = [
    { kind: "text", text: "42;" },
    { kind: "end" },
  ];

  const result = textual.deriveCompletion(items, makeParams());
  assert(result === null, "text + end without newline should return null");
}

function testMultilineWithoutEnd(): void {
  const items: ResponseItem[] = [
    { kind: "text", text: "foo()\nbar()\n" },
  ];

  const result = textual.deriveCompletion(items, makeParams());
  assert(result !== null, "multiline without end should produce result");
  assert(
    result!.kind === "text",
    "should be text completion"
  );
  // First line only
  assert(
    (result as any).text === "foo()",
    `text should be "foo()", got "${(result as any).text}"`
  );
}

function testFinishEditActsLikeBarrier(): void {
  const items: ResponseItem[] = [
    { kind: "text", text: "partial" },
    { kind: "finish_edit" },
    { kind: "text", text: "more" },
  ];

  const result = textual.deriveCompletion(items, makeParams());
  assert(result !== null, "finish_edit should act like barrier");
  assert(
    (result as any).text === "partial",
    `should get "partial", got "${(result as any).text}"`
  );
}

console.log("Running textual.ts tests:\n");

const tests = [
  testTextWithoutEndReturnsPartial,
  testEndWithNewlineCompletes,
  testBarrierYieldsPartial,
  testDedentAndEndWithNewline,
  testEmptyEndReturnsNull,
  testSkip,
  testDelete,
  testMultipleTextItems,
  testTextWithEndNoNewlineReturnsNull,
  testMultilineWithoutEnd,
  testFinishEditActsLikeBarrier,
];

let passed = 0;
let failed = 0;

for (const test of tests) {
  try {
    console.log(`\n${test.name}:`);
    test();
    passed++;
  } catch (e: any) {
    console.error(`  ✗ ${e.message}`);
    failed++;
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
