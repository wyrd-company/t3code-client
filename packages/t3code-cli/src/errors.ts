// ---
// relationships:
//   implements: command-line
// ---
import {
  T3AuthError,
  T3Error,
  T3ConnectionError,
  T3InterruptedError,
  T3NotFoundError,
  T3PreconditionError,
  T3RpcError,
  T3TimeoutError,
  T3VaultCredentialError,
} from "@wyrd-company/t3code-lib";

import { ConfigurationError } from "./settings/load.ts";

export class UnimplementedCommandError extends Error {}

/** Fixed, CLI-authored precondition failure safe to print directly to users. */
export class SafePreconditionError extends T3PreconditionError {}

/** An accepted command was replayed with a different message ID. */
export class DispatchIdConflictError extends T3PreconditionError {
  constructor() {
    super(
      "Command ID was already used with a different message ID. Reuse the original message ID for a retry or choose fresh IDs for new work.",
    );
  }
}

export type ExitCode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
export type ErrorContext = "local" | "connection" | "dispatch" | "run-detach" | "run-interrupt";
export interface CliFailure {
  code: string;
  message: string;
  requiredScope?: string;
}

/** Context describes the operation that failed, never inferred from error prose. */
export function exitCodeFor(cause: unknown, context: ErrorContext = "connection"): ExitCode {
  const error = socketAuthCause(cause);
  if (isDispatchIdRefusal(error)) return 11;
  if (error instanceof T3Error && error.code === "storage") return 1;
  if (error instanceof T3PreconditionError) return 2;
  if (error instanceof T3AuthError) return 9;
  if (error instanceof T3NotFoundError) return 10;
  if (error instanceof T3InterruptedError) return 4;
  if (error instanceof T3ConnectionError) return 8;
  if (error instanceof T3TimeoutError) {
    if (context === "run-detach") return 5;
    if (context === "run-interrupt") return 6;
    return context === "local" ? 1 : 8;
  }
  if (error instanceof T3RpcError) {
    if (error.is("EnvironmentAuthorizationError")) return 9;
    if (error.is("TerminalProviderInstanceNotFoundError")) return 10;
    // Unclassified dispatch refusal is not evidence of a failed run.
  }
  return 1;
}

export function exitCodeForState(state: string): ExitCode {
  switch (state) {
    case "completed":
    case "idle":
      return 0;
    case "failed":
    case "rolled_back":
      return 3;
    case "interrupted":
    case "cancelled":
      return 4;
    default:
      return 1;
  }
}

/** Fixed diagnostic prose prevents raw server, file and token input disclosure. */
export function failureFor(cause: unknown, context: ErrorContext = "connection"): CliFailure {
  const error = socketAuthCause(cause);
  const exitCode = exitCodeFor(error, context);
  if (exitCode === 11) {
    return {
      code: "id_conflict",
      message:
        error instanceof DispatchIdConflictError
          ? error.message
          : "A thread or command ID was already used or rejected. Choose fresh IDs for new work.",
    };
  }
  const messages: Record<number, string> = {
    1: "Command failed.",
    2: "Invalid command input or profile selection.",
    4: "Operation interrupted.",
    5: "Timed out; run remains active.",
    6: "Timed out; interruption requested.",
    8: "Server connection failed.",
    9: "Credential rejected or required scope missing. Check the credential and its grants, or re-pair with t3c auth pair.",
    10: "Selected resource not found.",
  };
  const refusedWorkspaceMove =
    error instanceof T3RpcError &&
    error.method === "threads.moveWorkspace" &&
    error.is("OrchestrationDispatchCommandError");
  return {
    code:
      error instanceof Error && "code" in error && typeof error.code === "string"
        ? error.code
        : "unexpected",
    message:
      error instanceof UnimplementedCommandError
        ? "Command implementation pending."
        : error instanceof T3AuthError && error.reason === "pairing_renewal_rejected"
          ? "Pairing session could not be renewed. Run t3c auth pair --renewable with a new pairing link."
          : error instanceof T3AuthError && error.reason === "pairing_renewal_conflict"
            ? "Profile credentials changed during renewal. Retry the command."
            : error instanceof T3VaultCredentialError ||
                error instanceof ConfigurationError ||
                error instanceof SafePreconditionError
              ? error.message
              : refusedWorkspaceMove
                ? "The server refused the workspace move. Check that the thread is idle and the destination is available."
                : (messages[exitCode] ?? "Command failed."),
    ...(error instanceof T3AuthError && error.requiredScope !== undefined
      ? { requiredScope: error.requiredScope }
      : {}),
  };
}

function isDispatchIdRefusal(error: unknown): boolean {
  if (error instanceof DispatchIdConflictError) return true;
  if (!(error instanceof T3RpcError)) return false;
  if (error.is("OrchestrationV2ThreadLaunchError")) {
    const { cause, threadIdTaken } = error.record;
    return (
      threadIdTaken === true ||
      (typeof cause === "object" && cause !== null && "cause" in cause && isIdRefusal(cause.cause))
    );
  }
  return error.is("OrchestrationV2DispatchCommandError") && isIdRefusal(error.record.cause);
}

function isIdRefusal(cause: unknown): boolean {
  return (
    typeof cause === "object" &&
    cause !== null &&
    "name" in cause &&
    (cause.name === "OrchestratorThreadAlreadyExistsError" ||
      cause.name === "OrchestratorCommandIdConflictError" ||
      cause.name === "OrchestratorCommandPreviouslyRejectedError")
  );
}

function socketAuthCause(error: unknown): unknown {
  return error instanceof T3ConnectionError &&
    error.reason === "open_failed" &&
    error.cause instanceof T3AuthError
    ? error.cause
    : error;
}
