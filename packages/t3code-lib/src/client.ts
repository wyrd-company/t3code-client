// ---
// relationships:
//   implements: library
// ---
/**
 * T3Client: the composition root. It wires the HTTP transport, the auth
 * client, the socket transport (ticket or bearer-header upgrade), the RPC
 * connection and typed client, and every facade. The socket opens lazily on
 * the first RPC use and reconnects when the stored credential changes;
 * `close()` stops reconnecting and ends every stream.
 */
import { DiagnosticsApi } from "./api/diagnostics.ts";
import { LocalServersApi } from "./api/localServers.ts";
import { GuestSharesApi } from "./api/guestShares.ts";
import { previewViewerUrl, webSocketUrl, withMediaTicket } from "./api/mediaSockets.ts";
import { PeerLinksApi } from "./api/peerLinks.ts";
import { ProjectsApi } from "./api/projects.ts";
import { RequestsApi } from "./api/requests.ts";
import { ScheduledTasksApi } from "./api/scheduledTasks.ts";
import { ServerApi } from "./api/server.ts";
import { ShellApi } from "./api/shell.ts";
import { TerminalApi } from "./api/terminal.ts";
import { ThreadsApi } from "./api/threads.ts";
import { VcsApi } from "./api/vcs.ts";
import { CommandDispatcher } from "./api/dispatch.ts";
import { AuthClient } from "./auth/authClient.ts";
import { createDpopProof } from "./auth/dpop.ts";
import { memoryCredentialStore, type CredentialStore } from "./auth/credentialStore.ts";
import { T3AuthError, T3PreconditionError } from "./errors.ts";
import { HttpRouteClient, routeRequest } from "./http/client.ts";
import { httpRoutes, type HttpRoutes } from "./http/registry.ts";
import type { BackoffPolicy } from "./internal/backoff.ts";
import type { Logger } from "./internal/logger.ts";
import { defaultWebSocket, type WebSocketConstructor } from "./internal/websocket.ts";
import { RpcClient } from "./rpc/client.ts";
import { rpcMethods, type RpcMethods } from "./rpc/registry.ts";
import {
  CLIENT_CAPABILITIES_QUERY_PARAM,
  ORCHESTRATION_PROTOCOL_QUERY_PARAM,
  ORCHESTRATION_PROTOCOL_VERSION_TEXT,
  HTTP_USAGE_LIMIT_SOURCES_CAPABILITY,
  SETTINGS_SECRET_REFERENCES_CAPABILITY,
} from "./schemas/environment.ts";
import { DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS } from "./http/speechAudio.ts";
import { PreviewViewerTarget } from "./schemas/previewViewer.ts";
import { SPEECH_STREAM_PATH, type SpeechStreamOptions } from "./schemas/speechStream.ts";
import { ClientLabsSettingKey } from "./schemas/telemetry.ts";
import { HttpTransport } from "./transport/http.ts";
import {
  PREVIEW_TUNNEL_PATH,
  PreviewTunnelPort,
  connectPreviewTunnel,
  type PreviewTunnel,
} from "./transport/previewTunnel.ts";
import { connectPreviewViewer, type PreviewViewer } from "./transport/previewViewer.ts";
import { RpcConnection } from "./transport/rpcConnection.ts";
import {
  connectSpeechStream,
  speechStreamStart,
  type SpeechStream,
} from "./transport/speechStream.ts";
import { SocketTransport } from "./transport/socket.ts";

export interface T3ClientOptions {
  readonly baseUrl: string;
  /** Defaults to an in-memory store. */
  readonly credentials?: CredentialStore;
  /** Convenience: seeds a fresh in-memory store. Not combined with `credentials`. */
  readonly accessToken?: string;
  /** Renew eligible proof-bound pairing sessions before authenticated use. Defaults to false. */
  readonly renewPairingSessions?: boolean;
  readonly clientLabel?: string;
  /** Sent as `clientAppVersion` on the socket upgrade. */
  readonly clientAppVersion?: string;
  /** With the user's Full telemetry choice, report the names of enabled Labs toggles on each RPC WebSocket upgrade. Omit the option at other tiers. */
  readonly clientLabs?: readonly ClientLabsSettingKey[];
  readonly fetch?: typeof fetch;
  /** `fetch` carries the session itself, as a cookie jar for a browser session does. */
  readonly fetchAuthenticates?: boolean;
  readonly webSocket?: WebSocketConstructor;
  readonly logger?: Logger;
  /** Reconnect delays; defaults to 500 ms × 1.5, capped at 5 s, with jitter 0.2. */
  readonly backoff?: BackoffPolicy;
  /** Defaults to 5,000 ms. */
  readonly pingIntervalMs?: number;
  /** Ask a supporting server to release up to this many count-windowed chunks per Ack (1–4). */
  readonly ackWindow?: number;
  /** Defaults to 3 missed pongs. */
  readonly missedPongLimit?: number;
  /** Bounds the WebSocket handshake; absent means no open timeout. */
  readonly openTimeoutMs?: number;
  /** "ticket" (default) works with every WebSocket implementation. */
  readonly socketAuth?: "ticket" | "bearer-header";
}

/** Client composition root for HTTP, auth, RPC and server facades. */
export class T3Client {
  readonly auth: AuthClient;
  readonly server: ServerApi;
  readonly projects: ProjectsApi;
  readonly threads: ThreadsApi;
  readonly shell: ShellApi;
  /** Pending approvals and questions across every thread, read-only. */
  readonly requests: RequestsApi;
  readonly vcs: VcsApi;
  readonly terminal: TerminalApi;
  readonly diagnostics: DiagnosticsApi;
  readonly localServers: LocalServersApi;
  readonly scheduledTasks: ScheduledTasksApi;
  readonly peerLinks: PeerLinksApi;
  readonly guestShares: GuestSharesApi;
  readonly rpc: RpcClient<RpcMethods>;
  readonly routes: HttpRouteClient<HttpRoutes>;
  readonly #socket: SocketTransport;
  readonly #connection: RpcConnection;
  readonly #baseUrl: string;
  readonly #webSocket: WebSocketConstructor | undefined;

  private constructor(options: T3ClientOptions) {
    if (options.credentials && options.accessToken !== undefined) {
      throw new T3PreconditionError("Pass either credentials or accessToken, not both.");
    }
    const labs = ClientLabsSettingKey.array().safeParse(options.clientLabs ?? []);
    if (!labs.success) throw new T3PreconditionError("clientLabs must name stock Labs toggles.");
    const clientLabs = labs.data.join(",");
    this.#baseUrl = options.baseUrl;
    this.#webSocket = options.webSocket;
    const credentials =
      options.credentials ??
      memoryCredentialStore(
        options.accessToken === undefined ? {} : { accessToken: options.accessToken },
      );
    const http = new HttpTransport({
      baseUrl: options.baseUrl,
      getCredential: () => this.auth.requestCredential(),
      userAgent: userAgent(options),
      ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
      ...(options.fetchAuthenticates === undefined
        ? {}
        : { fetchAuthenticates: options.fetchAuthenticates }),
    });
    this.auth = new AuthClient(http, credentials, undefined, options.renewPairingSessions);
    this.routes = new HttpRouteClient(http, httpRoutes, {
      getScopes: () => this.auth.scopesSync(),
    });

    const socketAuth = options.socketAuth ?? "ticket";
    const ackWindow = options.ackWindow ?? 1;
    if (!Number.isInteger(ackWindow) || ackWindow < 1 || ackWindow > 4) {
      throw new T3PreconditionError("ackWindow must be an integer from 1 through 4.");
    }
    let negotiatedAckWindow = 1;
    this.#socket = new SocketTransport({
      // Every attempt loads the credential, which also primes `auth.scopesSync()`.
      url: async () => {
        const url = socketUrl(options, clientLabs);
        if (ackWindow > 1) {
          const descriptor = await this.auth.descriptor();
          negotiatedAckWindow = Math.min(ackWindow, descriptor.capabilities?.wsAckWindow ?? 1);
          if (negotiatedAckWindow > 1)
            url.searchParams.set("ackWindow", String(negotiatedAckWindow));
        }
        if (socketAuth === "ticket") {
          // Only a ticket minted for the RPC use is bound to the key; a bare ticket is not.
          const { accessToken, dpopKey: key } = await this.auth.requestCredential();
          const { ticket } =
            accessToken === undefined
              ? await this.auth.websocketTicket()
              : await http.requestWithAccessToken(
                  key === undefined
                    ? routeRequest(httpRoutes["auth.webSocketTicket"], undefined)
                    : routeRequest(httpRoutes["auth.webSocketTicketFor"], {
                        params: { use: "rpc" },
                      }),
                  accessToken,
                  key,
                );
          url.searchParams.set("wsTicket", ticket);
          // A socket cannot set headers, so the proof rides in the query.
          if (key !== undefined) {
            const proof = createDpopProof({ key, method: "GET", url, accessToken: ticket });
            url.searchParams.set("dpop", proof);
          }
        }
        return url;
      },
      ...(socketAuth === "bearer-header"
        ? { headers: () => this.#bearerHeaders(socketUrl(options, clientLabs)) }
        : {}),
      ...(options.backoff === undefined ? {} : { backoff: options.backoff }),
      ...(options.pingIntervalMs === undefined ? {} : { pingIntervalMs: options.pingIntervalMs }),
      ...(options.missedPongLimit === undefined
        ? {}
        : { missedPongLimit: options.missedPongLimit }),
      ...(options.openTimeoutMs === undefined ? {} : { openTimeoutMs: options.openTimeoutMs }),
      ...(options.webSocket === undefined ? {} : { webSocket: options.webSocket }),
      ...(options.logger === undefined ? {} : { logger: options.logger }),
    });
    this.auth.onCredentialsChange((change) => {
      if (change === "replacement") this.#socket.reconnect();
    });
    this.#connection = new RpcConnection(this.#socket, {
      getAckWindow: () => negotiatedAckWindow,
      ...(options.logger === undefined ? {} : { logger: options.logger }),
    });
    this.rpc = new RpcClient(this.#connection, rpcMethods, {
      getScopes: () => this.auth.scopesSync(),
      ...(options.logger === undefined ? {} : { logger: options.logger }),
    });

    const dispatcher = new CommandDispatcher(this.rpc);
    this.server = new ServerApi(this.rpc, http);
    this.projects = new ProjectsApi(http, this.rpc, dispatcher);
    this.threads = new ThreadsApi(http, this.rpc, dispatcher);
    this.shell = new ShellApi(http, this.rpc);
    const socket = this.#socket;
    this.requests = new RequestsApi({
      shell: this.shell,
      threads: this.threads,
      connection: {
        get state() {
          return socket.state;
        },
        onStateChange: (handler) => socket.onStateChange(handler),
      },
      ...(options.backoff === undefined ? {} : { backoff: options.backoff }),
    });
    this.vcs = new VcsApi(this.rpc);
    this.terminal = new TerminalApi(this.rpc);
    this.diagnostics = new DiagnosticsApi(this.rpc);
    this.localServers = new LocalServersApi(this.rpc);
    this.peerLinks = new PeerLinksApi(this.rpc);
    this.guestShares = new GuestSharesApi(this.rpc, dispatcher);
    this.scheduledTasks = new ScheduledTasksApi(this.rpc, {
      baseUrl: options.baseUrl,
      getScopes: () => this.auth.scopesSync(),
    });
  }

  /** Compose a client with lazy connections and the selected credential store. */
  static create(options: T3ClientOptions): T3Client {
    return new T3Client(options);
  }

  /**
   * Attach to a tab that runs in the server's browser, with a new ticket for the
   * `media` use. Each viewer is its own socket, and `close()` of this client does not
   * end it. Start with `paused: true` to defer image frames, and send `resume` or `pause`
   * on the viewer to change frame delivery. The server opens the socket once it has attached the viewer. On T3 Code 0.1.9 a
   * viewer opened while a new tab loads its first page can fail to open, and later viewers of
   * that tab wait behind it: open one after `preview.list` reports the tab's `navStatus` as
   * `Success`, and pass a `signal` to give up on one that does not open.
   */
  async openPreviewViewer(
    target: PreviewViewerTarget,
    signal?: AbortSignal,
  ): Promise<PreviewViewer> {
    const parsed = PreviewViewerTarget.safeParse(target);
    if (!parsed.success) {
      throw new T3PreconditionError(`Preview viewer target is invalid: ${parsed.error.message}`);
    }
    const url = await withMediaTicket(
      this.auth,
      this.routes,
      previewViewerUrl(this.#baseUrl, parsed.data),
      { scope: "orchestration:read", operation: "openPreviewViewer" },
      signal,
    );
    return connectPreviewViewer(this.#webSocket ?? (await defaultWebSocket()), url, signal);
  }

  /**
   * Open a preview port on the environment's loopback interface. Sends and receives binary
   * chunks with a fresh media ticket and requires terminal:operate. Close the tunnel when done.
   */
  async openPreviewTunnel(port: number, signal?: AbortSignal): Promise<PreviewTunnel> {
    const parsed = PreviewTunnelPort.safeParse(port);
    if (!parsed.success) {
      throw new T3PreconditionError("Preview tunnel port must be an integer from 1 to 65535.");
    }
    const url = webSocketUrl(PREVIEW_TUNNEL_PATH, this.#baseUrl);
    url.searchParams.set("port", String(parsed.data));
    await withMediaTicket(
      this.auth,
      this.routes,
      url,
      { scope: "terminal:operate", operation: "openPreviewTunnel" },
      signal,
    );
    return connectPreviewTunnel(this.#webSocket ?? (await defaultWebSocket()), url, signal);
  }

  /**
   * Start one live transcription on `/ws/voice`, with a new ticket for the `media` use and
   * `orchestration:operate`. Each stream is its own socket, and `close()` of this client does
   * not end it. Choose `audioEncoding: "pcm16"` when voice status reports `supportsStreamPcm16`.
   * Set `partialText: false` to receive chunk acknowledgements with null text.
   */
  async openSpeechStream(
    options: SpeechStreamOptions = DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS,
    signal?: AbortSignal,
  ): Promise<SpeechStream> {
    const start = speechStreamStart(options);
    const { audioEncoding } = options;
    const url = await withMediaTicket(
      this.auth,
      this.routes,
      webSocketUrl(SPEECH_STREAM_PATH, this.#baseUrl),
      { scope: "orchestration:operate", operation: "openSpeechStream" },
      signal,
    );
    return connectSpeechStream(
      this.#webSocket ?? (await defaultWebSocket()),
      url,
      start,
      signal,
      audioEncoding,
    );
  }

  /** Optional eager connect; every RPC connects on demand otherwise. */
  connect(signal?: AbortSignal): Promise<void> {
    return this.#socket.connect(signal);
  }

  /** Stops reconnecting, fails everything in flight, and closes the socket. */
  close(): Promise<void> {
    return this.#connection.close();
  }

  /**
   * Bearer-header upgrade headers. A WebSocket implementation without upgrade
   * status reporting (the global one) shows a 401 upgrade as an ordinary drop,
   * which would retry forever; validating the token over HTTP first turns a
   * dead credential into a fatal `open_failed` instead.
   */
  async #bearerHeaders(url: URL): Promise<Record<string, string>> {
    const { accessToken: token, dpopKey: key } = await this.auth.requestCredential();
    if (token === undefined) {
      throw socketAuthError("missing_credential", "The socket upgrade needs an access token.");
    }
    const state = await this.auth.http.requestWithAccessToken(
      routeRequest(httpRoutes["auth.session"], undefined),
      token,
      key,
    );
    if (!state.authenticated) {
      throw socketAuthError("invalid_credential", "The access token does not authenticate.");
    }
    if (key === undefined) return { authorization: `Bearer ${token}` };
    return {
      authorization: `DPoP ${token}`,
      dpop: createDpopProof({ key, method: "GET", url, accessToken: token }),
    };
  }
}

function socketAuthError(reason: string, message: string): T3AuthError {
  return new T3AuthError(message, {
    code: "auth_invalid",
    status: 401,
    method: "GET",
    path: "/ws",
    body: undefined,
    reason,
  });
}

function socketUrl(options: T3ClientOptions, clientLabs: string): URL {
  const url = webSocketUrl("/ws", options.baseUrl);
  // The server answers 426 to an upgrade that does not name the protocol it speaks.
  url.searchParams.set(ORCHESTRATION_PROTOCOL_QUERY_PARAM, ORCHESTRATION_PROTOCOL_VERSION_TEXT);
  url.searchParams.set("clientSurface", "cli");
  // The settings schemas accept a secret provider reference in each secret field, and usage
  // limit sources of kind `http`.
  url.searchParams.set(
    CLIENT_CAPABILITIES_QUERY_PARAM,
    [SETTINGS_SECRET_REFERENCES_CAPABILITY, HTTP_USAGE_LIMIT_SOURCES_CAPABILITY].join(","),
  );
  if (options.clientAppVersion !== undefined) {
    url.searchParams.set("clientAppVersion", options.clientAppVersion);
  }
  if (clientLabs !== "") url.searchParams.set("clientLabs", clientLabs);
  return url;
}

function userAgent(options: T3ClientOptions): string {
  const version = options.clientAppVersion === undefined ? "" : `/${options.clientAppVersion}`;
  const label = options.clientLabel === undefined ? "" : ` (${options.clientLabel})`;
  return `t3code-client${version}${label}`;
}
