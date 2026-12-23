export interface GreetingMessage {
  kind: "greeting";
  allowGitignore: boolean;
}

export interface CursorUpdate {
  kind: "cursor_update";
  path: string;
  offset: number;
}

export interface FileUpdate {
  kind: "file_update";
  path: string;
  content: string;
}

export interface StateUpdate {
  kind: "state_update";
  newId: string;
  updates: (CursorUpdate | FileUpdate)[];
}

export interface InformFileChanged {
  kind: "inform_file_changed";
  path: string;
}

export interface UseFreeVersion {
  kind: "use_free_version";
}

export interface Logout {
  kind: "logout";
}

export type OutboundMessage =
  | GreetingMessage
  | StateUpdate
  | InformFileChanged
  | UseFreeVersion
  | Logout;

export interface TextResponseItem {
  kind: "text";
  text: string;
}

export interface DeleteResponseItem {
  kind: "delete";
  verify: string;
  text: string;
}

export interface DedentResponseItem {
  kind: "dedent";
  text: string;
}

export interface EndResponseItem {
  kind: "end";
}

export interface BarrierResponseItem {
  kind: "barrier";
}

export interface FinishEditResponseItem {
  kind: "finish_edit";
}

export interface SkipResponseItem {
  kind: "skip";
  n: number;
}

export interface JumpResponseItem {
  kind: "jump";
  fileName: string;
  lineNumber: number;
  verify: string;
  precede: string[];
  follow: string[];
  isCreateFile: boolean;
}

export type ResponseItem =
  | TextResponseItem
  | DeleteResponseItem
  | DedentResponseItem
  | EndResponseItem
  | BarrierResponseItem
  | FinishEditResponseItem
  | SkipResponseItem
  | JumpResponseItem;

export interface ResponseMessage {
  kind: "response";
  stateId: string;
  items: ResponseItem[];
}

export interface MetadataMessage {
  kind: "metadata";
  dustStrings: string[];
}

export interface ActivationRequest {
  kind: "activation_request";
  activateUrl: string;
}

export interface ActivationSuccess {
  kind: "activation_success";
}

export interface ServiceTier {
  kind: "service_tier";
  display: string;
}

export interface PassthroughMessage {
  kind: "passthrough";
  passthrough: InboundMessage;
}

export interface PopupMessage {
  kind: "popup";
}

export interface TaskStatus {
  kind: "task_status";
}

export interface ActiveRepo {
  kind: "active_repo";
}

export interface Apology {
  kind: "apology";
}

export interface SetMessage {
  kind: "set";
}

export type InboundMessage =
  | ResponseMessage
  | MetadataMessage
  | ActivationRequest
  | ActivationSuccess
  | ServiceTier
  | PassthroughMessage
  | PopupMessage
  | TaskStatus
  | ActiveRepo
  | Apology
  | SetMessage;

export interface CompletionParams {
  lineBeforeCursor: string;
  lineAfterCursor: string;
  getFollowingLine: (index: number) => string;
  dustStrings: string[];
  canShowPartialLine: boolean;
  canRetry: boolean;
  sourceStateId: number;
}

export interface BaseCompletion {
  isIncomplete: boolean;
  sourceStateId: number;
  completionIndex: number | null;
}

export interface TextCompletion extends BaseCompletion {
  kind: "text";
  text: string;
  dedent: string;
  shouldRetry: boolean | null;
}

export interface JumpCompletion extends BaseCompletion {
  kind: "jump";
  fileName: string;
  lineNumber: number;
  verify: string | null;
  precede: string[];
  follow: string[];
  isCreateFile: boolean;
}

export interface DeleteCompletion extends BaseCompletion {
  kind: "delete";
  lines: string[];
}

export interface SkipCompletion extends BaseCompletion {
  kind: "skip";
  n: number;
}

export type AnyCompletion =
  | TextCompletion
  | JumpCompletion
  | DeleteCompletion
  | SkipCompletion;

export interface DocumentState {
  path: string;
  content: string;
  cursor: CursorUpdate;
}

export interface LastState {
  cursor: CursorUpdate;
  document: FileUpdate;
}

export interface StateEntry {
  prefix: string;
  completion: ResponseItem[];
  hasEnded: boolean;
}

export const STDOUT_PREFIX = "SM-MESSAGE ";
export const HARD_SIZE_LIMIT = 10 * 1024 * 1024;
export const MAX_STATE_ID_RETENTION = 50;
export const POLL_INTERVAL_MS = 25;
export const POLL_TIMEOUT_MS = 5000;
