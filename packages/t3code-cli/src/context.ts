// ---
// relationships:
//   implements: command-line
//   references: profiles
// ---
import { ProfileManager, T3Client, type ResolvedProfile } from "@wyrd-company/t3code-lib";
import { durationMs } from "./options.ts";
import { logEnabled, Output } from "./output.ts";
import type { ErrorContext } from "./errors.ts";

export interface GlobalOptions {
  server?: string;
  credentials?: string;
  json?: boolean;
  logLevel?: string;
  connectTimeout?: string;
  stream?: boolean;
}
export interface Invocation {
  readonly options: GlobalOptions;
  readonly output: Output;
  readonly startedAt: number;
  readonly profiles: ProfileManager;
  errorContext: ErrorContext;
  resolve(): Promise<ResolvedProfile>;
  client(): Promise<T3Client>;
  close(): Promise<void>;
}

/** Lazy connection, so help/version and local auth operations need no server. */
export function createInvocation(
  options: GlobalOptions,
  output: Output,
  profiles = new ProfileManager(),
  clientAppVersion?: string,
): Invocation {
  let connection: Promise<ResolvedProfile> | undefined;
  let client: T3Client | undefined;
  let clientPending: Promise<T3Client> | undefined;
  let closing: Promise<void> | undefined;
  const invocation: Invocation = {
    options,
    output,
    profiles,
    startedAt: Date.now(),
    errorContext: "local",
    async resolve() {
      if (connection !== undefined) return connection;
      connection = profiles
        .resolve({
          ...(options.server === undefined ? {} : { server: options.server }),
          ...(options.credentials === undefined ? {} : { credentialsFile: options.credentials }),
        })
        .catch((error: unknown) => {
          invocation.errorContext = "local";
          connection = undefined;
          throw error;
        });
      return connection;
    },
    async client() {
      if (client !== undefined) return client;
      if (clientPending !== undefined) return clientPending;
      clientPending = initializeClient().catch((error: unknown) => {
        invocation.errorContext = "local";
        clientPending = undefined;
        throw error;
      });
      return clientPending;
    },
    async close() {
      // A creation still in flight yields a client that must close too.
      closing ??= Promise.resolve(client ?? clientPending)
        .catch(() => undefined)
        .then((opened) => opened?.close());
      await closing;
    },
  };
  async function initializeClient(): Promise<T3Client> {
    const resolved = await invocation.resolve();
    client = T3Client.create({
      ...resolved,
      renewPairingSessions: resolved.sources.credentials === "profile",
      credentials: {
        ...resolved.credentials,
        async load() {
          try {
            return await resolved.credentials.load();
          } catch (error) {
            invocation.errorContext = "local";
            throw error;
          }
        },
        async save(value) {
          try {
            await resolved.credentials.save(value);
          } catch (error) {
            invocation.errorContext = "local";
            throw error;
          }
        },
        async clear() {
          try {
            await resolved.credentials.clear();
          } catch (error) {
            invocation.errorContext = "local";
            throw error;
          }
        },
      },
      clientLabel: "t3c",
      ...(clientAppVersion === undefined ? {} : { clientAppVersion }),
      openTimeoutMs: durationMs(options.connectTimeout ?? "30s"),
      logger: {
        debug: () => diagnostic("debug"),
        info: () => diagnostic("info"),
        warn: () => diagnostic("warn"),
        error: () => diagnostic("error"),
      },
    });
    if (invocation.errorContext === "local") invocation.errorContext = "connection";
    return client;
  }
  function diagnostic(level: string) {
    // Transport log payloads can contain caller/server data. Emit level only.
    if (logEnabled(level, options.logLevel)) output.progress(`t3c: ${level}: transport diagnostic`);
  }
  return invocation;
}
