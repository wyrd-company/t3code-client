# Changelog

## 0.13.1

### Features

- Choose thread, command and message IDs for t3c thread starts and sends so scripts can retry an accepted command and recover its original run.

## 0.13.0

### Breaking

- Target stock T3 Code 0.1.18. `threads.update` no longer accepts `continuation: { messageId, text }`: call `threads.update` without a continuation to move the workspace, wait for it to return, then send new text; the two operations are no longer atomic. Stock 0.1.18 refuses the plain workspace update while a turn is starting or running. Stop the turn and wait for its run to end (`threads.stop` returns before then), or pass `expectedWorktreePath` with the thread’s current worktree path (`null` for the project root) to move the workspace and end the turn before sending the text. To interrupt and resume an existing run with the move, pass `continuation: { messageId, resumeRunId }`. For replay, save the event-log ID from a `synchronized` item, shell snapshot, or bounded HTTP thread snapshot with your sequence; retain the previous ID when a `synchronized` item omits it. Pass it as `eventLogId` with `afterSequence`, and replace cached rows on an authoritative replacement snapshot even when its sequence is lower. With `omitOlderSettled`, older settled workflow-step threads can now be omitted without appearing in `olderSettled` or `olderSettledThreads`; leave the option off if you need those rows. Writing `mcpGatewayEnabled` or `simlockDeviceHostsEnabled` has no effect on 0.1.18. The gateway is on unless managed policy sets `limits.mcpGateway: false`; read its effective state from `mcpGateway.servers`. Configured `simlockDeviceHosts` are active; remove hosts you do not want active. `SecretStorePastedInput` is now a union: narrow on `value` or `reference` before reading either; its schema no longer has `.shape`. Existing calls with `{ threadId, value }` still work. Correct empty webhook filter path segments before writing; older stored filters remain readable. Update copied `SERVER_SETTINGS_DEFAULTS_DIGEST` values; imports of the constant need no change. Handle `plaintextStorage` in provider sign-in interaction and response unions, `snapshotUnchanged` in config stream events, and `TelemetryLockedError` and `WrappedReadError` in exhaustive `RpcErrorRecord` switches. For an unmatched model, `voice.linkModels` now returns `speech_model_unmatched` instead of `invalid_command`. Source-control lookup, publish and publish-host `cwd` inputs, clone-result `cwd`, worktree launch `repositories[].path`, checkpoint scope `cwd` and `repositoryPath`, and turn diff `repositoryPath` preserve surrounding whitespace; trim those inputs yourself if you relied on trimming.

### Features

- Read a host’s Wrapped history, report client errors at Full telemetry, and manage the host’s telemetry tier. Reuse cached configuration snapshots and configure tool-call retention and eager MCP startup, including individual project MCP server edits.
- Read signed HTML with selection forwarding, report opted-in Labs names on the RPC WebSocket, and upload M4A speech when the host advertises support. Read the mint key algorithms in Connect link proofs and document the host’s managed rotation and recovery.
- Prepare Git worktrees ahead of launch, transfer binary project files, and guard file writes against edits on disk. Request grouped review diffs, translate the within-thread search label, record originating threads on schedules and orchestration commands, and store pasted secrets from a configured provider reference. Tool-call retention is opt-in: when enabled, the host can permanently delete eligible old tool calls, output and reasoning, not threads.

### Fixes

- Refresh the published TypeScript declarations with TypeScript 7.1.2.

## 0.12.0

### Breaking

- TypeScript callers that derive launch workspace types must handle an omitted worktree baseRef; continuation inputs can now resume a run instead of containing text. ThreadGroup now types icon as a received value that can be null; narrow or omit it when constructing direct thread commands. Exhaustive RpcErrorRecord switches must handle HomeWidgetError and ExternalLauncherNoDesktopSessionError; worktree setup can report the check-project stage.

### Features

- Write scheduled delivery modes and group icons, launch plain-project worktrees with server-resolved bases, and opt into project-check progress. The library also types run continuation, unattended steering, model selection for message-mode answers, and guarded project removal on stock T3 Code 0.1.17.
- Opt in to bounded history gaps, first-entry history paging, linked snapshot reuse, and compact linked and guest streams on stock T3 Code 0.1.17. Open links through the typed preview route and request cloud speech catalog warming.
- Type Home Screen widget edits, deletion and subscriptions, batched issue summaries, pull request artifacts, pasted secret files, and publication host selection. Support stock 0.1.17 provider update settings, revocation of remembered approvals, project-scoped MCP gateway operations and server removal, and repository-aware forge account selection.
- Target stock T3 Code 0.1.17 for existing calls, preserving protocol 2. Use the new settings and keybinding digests for sparse negotiation. Terminal calls preserve nonblank paths literally. Read the new thread, provider, scheduled delivery, and forge metadata when present. File-change rows can report an operation and may omit inline diffs and counts. Storage cleanup reports allocated bytes when the host exposes block counts.

### Fixes

- Thread issue key comparisons now ignore case in issue keys as well as host and scope.

## 0.11.0

### Breaking

- For stock T3 Code 0.1.16, stop setting linkedEnvironmentsEnabled in typed settings patches: linking is enabled by default, and managed policy can still refuse it. Handle unavailable in exhaustive PreviewViewerMessage switches and chat.citeSelection and thread.popout in exhaustive StaticKeybindingCommand switches. Viewer close details can include the unavailable reason. client.shell.worktreeThreadIds now includes owners at or under the requested path and through resolvable aliases; callers needing exact owners should compare each thread’s worktreePath. Refresh sparse settings and keybinding default digests. Project filesystem paths now preserve whitespace. For received large file attachments, use fullSizeBytes when present as the actual size; sizeBytes is the compatibility size.

### Features

- Add typed stock T3 Code 0.1.16 writes for thread groups, settings and scheduled task gates. Bind pairing credentials to the issuing session key, send large files over direct routes, select PCM16 audio, resume a search from nearby text, guard handoff cancellation, clone nested project folders and carry runtime response attribution.
- Existing outputs add optional thread group, handoff, background work, provider, device, browser, Git and HTTP metadata, including capability flags, needsUserAction, mergeQueue, handoff failure, Git error reason and credentialFailureReason.

## 0.10.0

### Breaking

- TerminalAttachInput no longer declares maxHistoryBytes; use terminal.observe when a typed history limit is needed. In raw subscribeServerConfig compact snapshots, config.settings is optional because sparse replies can omit it. CompactServerConfig is a Zod union, and the shell HTTP snapshot, shell stream item, archived snapshot, family and older-settled replies, bounded thread snapshot, and thread stream item schemas are Zod preprocessors. Code that accessed object-specific schema methods such as .shape must use the underlying object schemas where available, or decode with parse or safeParse. Update exhaustive switches over ShellWatchItem from ShellApi.watch for cursor and thread.patched (sent with acceptShellDeltas); ServerConfigWatchEvent from ServerApi.watchConfig and ServerConfigStreamEvent for discoveryUpdated, settingsPatched and checkStampsUpdated (sent with the corresponding discoveryDeltas, sparseSettings and checkStampDeltas flags); and OrchestrationV2ThreadStreamItem and the thread item in GuestStreamEvent for text-delta (enabled by acceptTextDeltas on thread subscriptions). These union additions affect TypeScript exhaustiveness even without opting in.
- Pass `restoreFiles: false` to `checkpoint.rollback` for a `conversationOnly` checkpoint whose provider handoff was delivered inline. For thread handoff, use a Git checkout with a commit and select a destination Git project. Handle ElevenLabs and `composer.sendAndNextThread` in exhaustive cloud speech provider and keybinding command switches. Accept gaps between terminal output sequences. In `device.open`, handle an incomplete Android or iOS device listing as `DeviceOperationError` with reason `request_failed`.

### Features

- Type stock T3 Code 0.1.15 compact shell and thread reads, conditional diagnostics and repository queries, sparse settings and keybindings, preview and stream controls, signed HTTP reads, read-aloud, OpenRouter sign-in, and T3 Connect host enrollment. Count-windowed streams acknowledge complete groups of chunks and carry the remainder.
- Target stock T3 Code 0.1.15 with orchestration protocol 2. The existing settings, pull-request refresh and VCS calls keep their request shapes. Existing Codex setups can expose CLI-owned sign-in and vendor installation. Existing calls type environment naming, ElevenLabs transcription, mounted disks, workflow children, preview opener tabs and other stock response fields.

### Fixes

- Resume shell watches from the last verified replay sequence, including when the server filtered out all replayed rows.

## 0.9.0

### Breaking

- On stock T3 Code 0.1.14, call `server.checkSecretSource` with both `settings:write` and `providers:manage`. If the server refuses an existing pairing, issue one with both scopes. Stock 0.1.13 requires `settings:write`. On issue trackers that advertise `commentAudiences`, pass `audience: "public"` to `issues.comment` for customer-visible replies because the default is internal. For trackers that advertise extra credential fields, send them in the connect request. Omit unused fields and supply nonblank values of at most 512 characters.
- On stock T3 Code 0.1.14, `client.shell.worktreeThreadIds` and `orchestration.getWorktreeThreadIds` include archived threads. Inspect the returned threads if you need active owners only. Diagnostics `command` fields contain a process name or provider label. Replace argument-based matching with `pid` and `startTimeMs` in process lists or `identity` in telemetry history. For historical usage and limits, get the operator’s consent when `accessRequests` or `needsUsageAccess` is present. Set the provider instance’s `usageAccess` to `"allowed"` or `"denied"` according to that decision. Without consent, usage can be incomplete.
- Pass and compare exact paths in filesystem, project, editor, ACP, VCS, review, workspace, speech and usage calls that preserve edge whitespace. If you used the library to trim user input, normalize that input explicitly where appropriate. Ref searches and remote names preserve Unicode whitespace that Git allows. With `server.listAcpRegistrySessions`, continue with `longNextCursor ?? nextCursor` to page past cursors longer than 2,048 characters. Include `host` when joining `pullRequests.listStats` with pull requests across forges. Use `workflows.get` for a full run and its open questions if a workflow list reports `unlisted` entries.
- Update exhaustive handlers for the new `ThreadHandoffError` and `AgentToolsListError` RPC tags, `thread.tool-overrides-updated` domain events, `thread.tool-overrides.set` commands, `handoff_request` turn items and preview `hostSetup` messages. Use `ServerConfigWatchEvent` for handlers on `client.server.watchConfig` and handle `hostPressureUpdated` when requested. For direct `subscribeServerConfig` handlers, also handle `compactSnapshot` when requesting model capability profiles.

### Features

- Existing reads also expose source-control failure reasons, branch-ref revisions, pull-request commit file counts, setup attempt IDs, thread search timestamps, and more thread history fields. Thread history page requests accept `detach=1` and replies can report detached views and earlier user messages. A pull-request watch command can guard against restarting a stopped watch by passing the last ended watch’s start timestamp in `expectedEndedWatch`. Thread and provider records can report handoff, adoption or resume-on-wake state. An ACP import failure can include the ID of a thread already created. Asset URL inputs accept MCP app document fields, speech status can report model load state, and webhook key templates accept whitespace within property segments.
- Target stock T3 Code 0.1.14 over protocol 2. Call `threads.moveWorkspace` for an idle thread on the current server, or use `threadHandoff.options`, `threadHandoff.start`, `threadHandoff.cancel` and `threadHandoff.adopt` for linked environments. Read MCP gateway servers and icons with `mcpGateway.servers` and `mcpGateway.serverIcons`. Manage server sign-in with `mcpGateway.signIn.start`, `mcpGateway.signIn.complete` and `mcpGateway.signOut`. Read effective switches with `tools.list` and discover native agent MCP configurations with `tools.agentMcpServers`. Set environment, project or thread tool overrides and read them on thread detail and shell rows.
- Use `maxStaleMs` on usage summaries to bound reuse of a completed scan, and `limitsOnly` on `server.refreshProviders` to refresh limits through the config stream. Host resources can include nullable disk measurements. Issue candidates accept an optional search query, and issue details report comment availability and audiences. Git actions accept `expectedBranch` and failures can identify `createdBranch`. File reads can report `readOnly` for an escaping symlink, and project file reads and writes accept paths up to 4,096 characters. Workspace folders can report whether a repo has commits. Workflow lists report progress and omitted counts.
- Opt in to host pressure, compact model catalogs, provider status deltas or omitted keybindings with `client.server.watchConfig`. The watcher restores model options inline and emits a standard snapshot. Raw `subscribeServerConfig` reads expose the profile table. Use `subscribeHtmlPreviewTheme` while a thread’s HTML preview is visible and `voice.unloadModel` to release the local speech model. The preview viewer acknowledges latency probes and delivers JPEGs and full host setup messages. Speech HTTP options and WebSocket start frames accept up to 300,000 UTF-8 bytes on 0.1.14.

## 0.8.2

### Features

- Enable automatic renewal for eligible proof-bound pairing sessions with `T3ClientOptions.renewPairingSessions`. Read the access token and proof key together through `AuthClient.requestCredential()`. Custom credential stores can implement `CredentialStore.saveRenewal()` to save a renewed token only when the original credential is still current.

## 0.8.1

### Features

- Support storing t3c profile credentials in OpenBao or Vault KV v2 over HTTPS and Unix sockets.

## 0.8.0

### Breaking

- Handle `thread` and `url` in exhaustive maps over `schemas.workflow.WorkflowReferenceKind`, and add `TerminalProcessChangedError` to exhaustive handlers for known RPC errors. Use the exact filesystem paths when comparing decoded mentions or review contexts. Their path fields and review section IDs now preserve leading and trailing whitespace.
- When `server.updateSettings` moves a normalized destination on T3 Code 0.1.13, supply a new credential in the same patch. Otherwise the server clears a kept redacted value or unchanged secret reference. This affects OpenCode `serverUrl`/`serverPassword`, usage sources `url`/`managementKey`, text generators `baseUrl`/`apiKey` and Simlock `gatewayUrl`/`agentToken`. For Simlock, a change to the normalized path within the same origin can now clear the token.
- On stock T3 Code 0.1.13, HTTP responses tagged `IssueOperationError`, `IssueTrackerConnectionError` or `PullRequestOperationError` use status 503 instead of 502. Match the error tag and accept both statuses if you support older servers.
- The public `schemas.terminal.TerminalWriteInput` schema now validates `data` together with the write phase. If you derived a schema with `.pick()`, `.omit()` or `.partial()`, build a separate schema from `.shape` and add the validation it needs, or validate the full write directly. Use `.safeExtend()` when replacing fields in the write schema and keeping its validation. Ordinary terminal writes still take nonempty `data`.

### Features

- Target stock T3 Code 0.1.13 with orchestration protocol 2. Read workspace provider runtime-mode limits with `client.server.getProviderRuntimeModeLimits` and find workflow runs and open questions by subject with `workflows.about`. Workflow reads can include a subject, thread and URL references, and queue steps with an `ahead` count. `issues.detail` takes `schemas.issues.IssueDetailInput`, which still accepts an `IssueRef` and adds optional `refresh: true` to read from the tracker. The reply is still `IssueDetail`. Provider snapshots can report incomplete model lists and identify native mode controls.
- Terminal attach and observe can request snapshot sequence state for replay. Terminal writes support paste phases and `expectedPid` when a snapshot advertises `supportsConditionalWrites`. A plain write abort takes empty `data`. Explicitly queued turns carry `explicitQueue: true` and can stay queued while later automatic agent input steers the active run. Approval items can include push-hook details.

### Fixes

- Thread projections retain recorded delegated completion, explicit queue state and cancelled background work when a later run update omits those fields. Run and provider-thread records also expose a reopened delegation cohort and Claude app-note delivery digests.

## 0.7.0

### Breaking

- When upgrading the server to stock 0.1.12, update scoped credentials for the operations you use. `guestShare.create` needs `orchestration:read` in addition to `access:write`. Reference answers to `secrets.answerRequest` and reference-backed cloud speech keys need `providers:manage`. `server.updateSettings` patches that write project scripts need `orchestration:operate`. The server checks these added scopes.
- The four `webhooks.webhook*` routes now return either `{ deliveryId }` for a scheduled-task hook or `{ runId }` for a durable-workflow hook. Before using either ID, narrow the result with `typeof result.deliveryId === "string"` or `typeof result.runId === "string"`. If you composed one of the route `success` schemas using object methods such as `.shape` or `.extend()`, compose the result union or use `schemas.scheduledTask.ScheduledTaskWebhookAccepted` and `schemas.workflow.WorkflowHookAccepted` individually.
- The `kind` field of `schemas.providerInstance.UsageLimitSourceConfig` now accepts `http` as well as `cliproxy`. Handle both kinds when reading settings. Schema consumers can use `UsageLimitSourceConfig.shape.kind.options` in place of the former literal's `.value`. The client advertises `httpUsageLimitSources` automatically. Read HTTP quota windows from `quotaAccounts` and account model lists from `models` when provided.
- Update exhaustive handlers for the known `run.output-submitted` event, `feedback_request` turn item, preview viewer `selectMenu` and `selectMenuClosed` messages, and static keybinding commands `terminal.previous` and `terminal.next`. Include the new RPC error tags `TaskFolderError`, `WorkspaceFoldersError`, `WorkflowRequestError`, `PeerLinkThreadReadError`, `ProviderMcpSignInError`, `AgentFeedbackRequestError`, and `ExternalLauncherRevealTargetMissingError`. Exhaustive route and RPC tables also need `mcpOAuth.revoke` and the new methods.
- A `secrets.answerRequest` save can carry one `secret` or a `values` map keyed by the card's `fields`. After checking `answer.type === "save"`, check `typeof answer.secret === "string"` before using it as a single value. Send `{ type: "save", values }` when answering a multi-field card. `schemas.serverActions.SecretRequestAnswerInput.shape.answer` is now a plain union with two save variants. Compose it as a union and distinguish the save shapes by their fields.

### Features

- Request structured run output with `threads.startTurn` with `outputSchema` or `message.dispatch`. The thread projection records `run.output-submitted` and keeps the submitted output through later lifecycle events. Snapshots also expose workflow-step lineage, rollback repositories left unrestored, attempt modes, provider startup and dropped prompts, and tool background-wait support. Feedback cards appear in thread turn items and are answered through `agentFeedback.answerRequest`. Multi-field secret cards still appear in the pending runtime request summary.
- Read the new review merge base and file change types, pull request visibility and approval checks, issue tracker accounts and multi-scope bindings, VCS `refsDigest`, optional probe `serverTime`, and auth session IDs. Use `expectedHeadSha` on review submission and `unbindThread` on scheduled-task upsert. The library also types the new feedback and workflow settings, layout command policy, linked-environment capabilities, speech hints, attachment dispositions, server update track mismatches and preview viewer select menus.
- Read optional `repositories` patches from `threads.diff`, including when the thread folder has no Git checkpoint. `diff` contains the thread folder's patch. When calling `latestDiffTurnCount` with a subset of the projection, include `checkpointScopes` to select the completed run's checkpoint when only tracked repositories have patches.
- Target stock T3 Code 0.1.12 with orchestration protocol 2. Use the typed `workspace.*` methods to discover folders, inspect and extend task-folder layouts, and read or approve layout commands. Project creation and update accept tracked folders. Use `trackFolders` and `untrackFolders` for incremental edits. The nine `workflows.*` methods cover run and question streams, run controls and definition files. `peerLinks.*` adds linked thread reads and pairing. `provider.mcpSignIn.*`, `agentFeedback.answerRequest` and `mcpOAuth.revoke` are also typed.

### Fixes

- On stock 0.1.12, a run can complete before its `checkpointId` arrives in a later `run.updated`. Wait for the checkpoint before requesting its patch. Queue slash commands as separate turns when another run is active. Guest thread reads omit file-change patch text. Refresh VCS status explicitly after `vcs.removeWorktree` if you rely on an immediate root-status refresh. Request `issues.list` with `sort: "created"` for creation-time order.
- Branch, ref and remote names preserve Unicode whitespace at their edges. Use `schemas.common.GitRefName` or `schemas.common.trimAsciiWhitespace` if you normalize names before sending, comparing or storing them.
- `T3HttpError.retryAfter` exposes the `Retry-After` header as sent, including on startup 503s and workflow-hook 429s. Parse the startup body with `schemas.httpErrors.ServerStartupStatus` and webhook refusal bodies with `schemas.workflow.WebhookFailure` for the error and optional problem detail.
- On stock 0.1.12, handle checkout changes refused while a thread has an active run in the checkout. Finish or stop the run before retrying. A review preview's `sourceKind` must agree with the file's `sourceKind`, and pull request diff reads accept only commits listed on the change request. Reauthenticate if the server refuses a pending exchange after sessions were revoked. Scheduled-task webhook verification and delivery records omit the `Cookie` header.

## 0.6.0

### Breaking

- The peer-link access check adds a refinement to `schemas.auth.AuthCreatePairingCredentialInput`. Use `.safeExtend()` to extend the schema while preserving that check. Build derived schemas from `.shape` when migrating uses of `.pick()`, `.omit()`, or `.partial()`, which now throw on this schema.

### Features

- Target stock T3 Code 0.1.11 with orchestration protocol 2. Use the typed issue and tracker RPCs and thread issue commands, renew a proof-bound pairing session with auth.renewAccessToken, and open a loopback preview port with openPreviewTunnel. Relay configuration on 0.1.11 requires relay:configure. Settings, pull request, speech, signed asset and orchestration contracts track the release.

## 0.5.0

### Breaking

- For upgrades, `schemas.environment.ServerInstallation` changes from a Zod object to a union. If you use its `.shape` or `.extend()`, switch to parsing and narrowing the result with `schemas.environment.isT3LauncherInstallation`, or compose the union with another schema. A `t3-launcher` record requires both `launcher` and `baseDir`. Raw thread-stream consumers must handle `thread.visit-recorded` for visits from 0.1.10. Keep handling `thread.visited` for older servers. Update exhaustive consumers of typed events and errors for the new variants. Handle a 403 with reason `connect_approval_pending` as `T3HttpError` if you previously caught only `T3AuthError`. Changing `requireConnectDeviceApproval` requires `access:write`. Project file paths, checkpoint file paths and keybinding keys preserve whitespace. Provider sign-in URLs must start with `http://` or `https://`. On stock 0.1.10, launching a worktree with a missing plain base ref fails at launch before a preparation row appears. `shell.watch` keeps its cursor when a snapshot only refreshes project identities, so later replayed rows are still delivered.

### Features

- Read named profile request-watch filters with ProfileManager.requestWatchDefaults. Renewing a profile credential preserves its watch defaults and other profile keys.
- Target stock T3 Code 0.1.10, orchestration protocol 2: `TARGET_T3_CODE_VERSION` is `0.1.10`, and every client-facing change of 0.1.10 is typed. New are the `server.getSettings`, `server.checkSecretSource` and `pullRequests.subscribeLinkedThreadRefreshes` methods; the T3 Connect device routes `auth.approveConnectDevice` and `auth.revokeConnectDevice`, with `connectDevices` on the access snapshot and `connectDeviceRequest` on pairing links; `orchestration.shellSnapshotResume` for the shell snapshot's `resumeFrom`; the `thread.visit-recorded` event, which the thread projection applies; `userOnly` on pending request summaries, set on secret and link cards; provider status deltas (`applyServerProviderDeltas`); linked senders, steer follow-ups and title regeneration outcomes; fast-forward merges, overview threads, required rebases, merge queue removals and withheld file diffs on pull requests; and the new settings, capabilities and fields. The t3c library reference moves the anchors for `assetUrlParams`, `attachmentUploadUrlParams`, `webhookUrlParams` and `encodeSpeechPcmRequest` from `library-types` to `library-types-2`. Update links to these anchors to use the new page.
- Use the read-only `client.requests.watch` API to report each selected approval or question it sees pending once per run, including during catch-up and after a reconnect. Select requests by project ID and kind (`approval` or `user-input`). Exclude threads by exact ID or tag. The watch yields `synchronized` after the initial reports and `reconnected` after each resync. It discovers active threads through shell rows and archived threads through removals. Reporting excludes requests already pending in archived threads at startup and requests that settle before the watch sees them pending. The watch can also miss requests from an archived thread it has yet to discover when the server cannot replay a removal. `shell.watch` takes `httpSnapshotFallback`, which answers a gap the server cannot replay with `snapshot-required`. The published library reference in the t3c docs is regenerated.

## 0.4.3

### Fixes

- Document the 0.1.9 rule for `link_request` turn items asked by address: the server names no machine, and `environmentId` and `label` beside a `url` come from an older server, so ignore them. `peerLinks.answerRequest` documents that a `link` answer naming an environment fails on such an older request.

## 0.4.2

### Features

- Target stock T3 Code 0.1.9, orchestration protocol 2. `TARGET_T3_CODE_VERSION` is `0.1.9`, and `t3c version` compares the server with 0.1.9.
- Type the 0.1.9 contract changes: the `voice.linkModels` route and speech model linking fields, reset credit options and `creditId` on `provider.consumeResetCredit`, native app icons by bundle path, the session token on `mcpOAuth.approval` and `mcpOAuth.decision`, the `mcpHostedApproval` and `supportsNativeGoals` capabilities, background work origin and the shell's `latestRunBackgroundWake`, pull request label descriptions, placeholder checks, review links and approval holds, and the `thread.regenerateTitle` keybinding command.

## 0.4.1

### Features

- Live transcription of T3 Code 0.1.8: `T3Client.openSpeechStream` opens `/ws/voice` with a media ticket and `orchestration:operate`, sends the recognition options, then `sendAudio` sends 16 kHz mono Float32 PCM (at most `SPEECH_STREAM_MAX_CHUNK_BYTES` in one call) and `finish` asks for the final text. The stream yields `ready`, `update`, `finished` and `error` events, and `closed` gives the close code. `schemas.speechStream` holds the socket messages. `WebSocketLike.send` also takes bytes, so a custom `webSocket` must send binary messages.
- Voice routes of T3 Code 0.1.8: `client.routes` has the 14 `voice.*` routes (status, model catalog, download, select, cancel, remove, acceleration, unload timeout, local and cloud transcription, cloud keys, OpenRouter models, transcript cleanup); `schemas.speech` holds their types and `CloudSpeechError`. `encodeSpeechPcmRequest` frames a transcription body. The settings patch takes `cloudSpeechCredentials`, `speechModelId`, `speechAcceleration`, `speechModelUnloadTimeout`, `speechProjectCustomWords` (also per project) and `speechPostProcessingModelSelection`. Capabilities read `voiceTranscription` and `cloudVoiceTranscription`; the cloud link state reads `tunnelHostname` and `linkableHere`; request errors read reasons `invalid_audio`, `speech_unavailable` and `speech_busy`.
- Add typed managed policy fields: `managedPolicy` on the server config (`schemas.managedPolicy` exports `ManagedPolicySummary` and its limits), `runtimeModeCeiling` on MCP approval details, and `blockedByPolicy` on scheduled tasks. `ServerSettingsError` gains the operations `write-managed-setting` and `use-disallowed-provider` with `managedSetting`, `managedBy` and `providerLabel`, `RelayClientInstallFailedError` gains the reason `managed_by_policy`, and `schemas.httpErrors.EnvironmentPairingCredentialError` types the failures of the pairing credential route, including the policy 403.
- Add typed thread tags: the `thread.tag.set` command, the `thread.tags-updated` event, and optional `tags` on threads, shells and projections (`schemas.orchestrationThreadTags` exports `ThreadTag` and `StoredThreadTags`). User-message turn items expose optional `modelSwitch`, and provider turn capabilities expose optional `activeSteeringAcceptsAttachments`.
- Target stock T3 Code 0.1.7, orchestration protocol 2. `TARGET_T3_CODE_VERSION` is `0.1.7`, and `t3c version` compares the server with 0.1.7.
- Add read-only terminal reads. The library adds `TerminalApi.observe`, `TerminalApi.watchMetadata`, `TerminalApi.list` (every terminal, from the first metadata snapshot) and `TerminalApi.read` (one terminal snapshot with its retained history), all with `terminal:read`. `t3code-mcp` adds `thread_terminals`, which lists the server terminals of a thread, and `terminal_output`, which returns the bounded plain-text tail of one terminal's history with its status and exit details. Neither tool starts, attaches to or writes to a terminal.
- Add local server reads and stop. The library adds `client.localServers` (`LocalServersApi`): `list` returns one fresh scan of the local servers that the server finds on its host (listeners that it attributes to a thread terminal or a thread's agent, plus configured URLs that answer as web servers), `watch` follows changes, both with `orchestration:read`, and `stop({ pid, port })` stops a thread-attributed listener's process group with `terminal:operate`. `t3code-mcp` adds `local_servers` (optional `threadId` filter and `urls` to probe) and `stop_local_server`, which stops only a listener that the named thread's agent started and refuses servers in thread terminals with code `terminal_owned`.
- Add thread tags. The library adds `threads.setTag(threadId, tag, tagged)`, which sends `thread.tag.set` and returns the tags read back from the shell, and a `tag` filter on `threads.list`. `t3code-mcp` adds `thread_tag` and `tagged_threads` (bounded summaries, default 100, at most 500). `t3c` adds `thread tag <threadId> <tag> [--remove]` and `thread list --tag <tag>`. Tags match by exact spelling and case after trimming; the web client can hide tagged threads.
- Field changes of T3 Code 0.1.8: `auth.pairingCredential` takes and returns `access`, which binds the code to one agent sign-in at that level. Capabilities read `fastWorktreeCheckout`, `vcsBranchStatus`, `modelCatalogRefresh`, `mcpApprovalCodes`, `freshContext` and `scheduledTaskThreadModes`; the server config reads `secretRequestReferences`. `secrets.answerRequest` takes a `reference` answer, and `SecretRequestError` reads `reference_unreadable` with its `provider`. Settings patches take `fastWorktreeCheckout`, `promptSuggestionsEnabled`, `ghqCloneLayout` and `textGenerators` (which needs `providers:manage`); removing a secret provider also needs `settings:write`. A Simlock `agentToken` takes a secret reference, and device host statuses read `incompletePlatforms`. `review.getDiffPreview` takes `sourceKind`, `trackedOnly` and `metadataOnly` and reads `patchesDeferred` and `incomplete`. Terminals and project scripts take `stopOnSettle`, `FilesystemBrowseError` reads `pathMissing`, source control media assets take `repository`, and keybindings know `composer.dictation`. Upstream removed the `cursorKeychainUsageEnabled` setting and the usage source `action`, so these are removed here.
- Pull request changes of T3 Code 0.1.8: `pullRequests.runAction` takes `replyWithSummary` and then answers with the `PullRequestSummary`; `pullRequests.reviewerCandidates` takes `query` (`PullRequestReviewerCandidatesInput`); `pullRequests.filterOptions` takes kind `references` with a `sigil` and reads `references` (`PullRequestReferenceCandidate`). Capabilities read `mentions`, `referenceSigils` and `reviewers.searchCandidates`; summaries read `headSha`, `autoMergeEnabled` and `autoMergeMethod`; previews read `updatedAt` and `observedAt`; linked threads read `settled`; thread comment pages read `hiddenCount`.
- Add typed `sourceControl.star`, which stars a repository as the server's forge account, and `orchestration.getNativeChildWork`, which reads what a provider-native subagent's children did. `OrchestrationV2GetNativeChildWorkError` is a recognized RPC error, and `schemas.orchestrationNativeChildWork` exports the result schemas.
- Scheduled tasks read and send `threadMode` (`new_thread`, `continue`, `fresh_session`). `scheduledTasks.update` with `threadId: null` and no mode sends `new_thread`, so the task leaves its thread on servers that keep a stored mode.
- Add `provider.auth.removeMethod`, `server.reclaimDatabaseSpace` and `server.listTextGeneratorModels`. Auth methods read `canRemove`, the database storage status reads `canReclaim` and `reclaimFailure`, and `DatabaseReclaimError` and `TextGeneratorError` decode. `server.refreshProviders` accepts `modelCatalogOnly` and `providerCatalogsOnDemand`, and `server.watchConfig` accepts `providerCatalogsOnDemand`. `schemas.textGenerator` holds the new types.
- Add `orchestration.getThreadTitles`, `orchestration.getThreadLinkMetadata` (config flag `threadLinkMetadata`), `orchestration.subscribePromptSuggestion`, `subscribeVcsBranch` and `vcs.refreshBranch`. `threads.startTurn` takes `freshContext`; runs read `freshContext` and `usageLimitContinuationOfRunId`, user messages read `freshContext`, and `message.dispatch` sends it. `thread.settle` sends `expectedLatestRunId`. `orchestration.subscribeShell` takes `httpSnapshotFallback` and streams `snapshot-required`. Provider sessions read `extensionStatuses`, provider turns read `model`, remote task children read `title`, and secret request items read `url`. `isDelegatedAppThread` names subagent and delegated threads. `schemas.orchestrationThreadReads` holds the new types.
- Target stock T3 Code 0.1.8, orchestration protocol 2. `TARGET_T3_CODE_VERSION` is `0.1.8`, and `t3c version` compares the server with 0.1.8.
- Add read-only server diagnostics. The library adds `client.diagnostics` (`DiagnosticsApi`) with `traces`, `processes`, `hostResources`, `resourceHistory` and `storageCleanupReport` (the first report stream item, `null` before the first cleanup). `t3code-mcp` adds `server_traces`, `server_processes`, `server_host_resources`, `server_resource_history` and `server_storage_cleanup_report`. Process lists, the history window and each command line, failure cause and log message are bounded, and Effect `Option` fields are returned as their value or null. No tool signals a process, runs a cleanup or restarts the resource monitor.
- Add the remaining T3 Code 0.1.7 fields: one-time scheduled tasks (`{ type: "once", runAt }`, capability `oneTimeSchedules`), settings `hiddenThreadTags`, `hideTaggedThreads` and `usageModelFilter`, a usage `modelFilter` on `server.getUsageSummary` input and result, turn usage `models`, `localCommand` and `otherUsage`, and the select descriptor `role: "reasoning"`. Credential settings (`managementKey`, EAS `accessToken`) accept a secret provider reference (`SettingsSecretValue`), and the socket declares `clientCapabilities=settingsSecretReferences` so that settings show references as written. `t3c schedule show` prints a one-time trigger.

## 0.4.0

### Features

- Add the T3 Code 0.1.6 orchestration reads and force stop: `threads.forceStop`, `shell.threadFamily`, `shell.worktreeThreadIds`, `shell.olderSettledThreads`. `shell.snapshot` and `shell.watch` accept `omitIdleSubagents` and `omitOlderSettled`, and snapshots carry `olderSettled`. `threads.search` accepts `olderSettledBefore`, `projectIds`, `environmentLabel` and `titlesOnly`, and its results carry `snapshotSequence`, `threads` and match `quality`, `hits` and `messageId`. `ServerConfig` exposes `shellThreadFamilies` and `shellOlderSettled`.
- Add the browser tab methods `preview.open`, `resize`, `adjust`, `close`, `list`, `clearProfile`, `reportProfiles`, `reportStatus` and `stopLocalServer`, and the streams `subscribePreviewEvents` and `subscribeDiscoveredLocalServers`. Add the routes `previewStream.download` and `previewStream.upload`, and `T3Client.openPreviewViewer` for the viewer socket of a tab in the server's browser. `schemas.preview` and `schemas.previewViewer` hold their shapes.
- Add the provider install methods `provider.install.start`, `provider.install.cancel`, `provider.install.subscribe` and `provider.install.remove`, and the ACP registry methods `server.searchAcpRegistry`, `server.prepareAcpRegistryAgent`, `server.uninstallAcpRegistryManagedBinary`, `server.acceptAcpRegistryUrlAuth`, `server.listAcpRegistrySessions`, `server.importAcpRegistrySession`, `server.deleteAcpRegistrySession`, `server.listAcpRegistryProviders`, `server.setAcpRegistryProvider`, `server.disableAcpRegistryProvider` and `server.logoutAcpRegistry`. `schemas.providerInstall` and `schemas.acpRegistry` hold the new types, and `AcpRegistryOperationError` joins the RPC error record. `redactSecrets` also removes a whole `headers` map, and `T3RpcError` and `T3RpcDefectError` now keep only a redacted copy of a failure.
- Add the pull request read methods `pullRequests.list`, `listStats`, `filterOptions`, `summary`, `routing`, `routingIdentity`, `stack`, `linkedThreads`, `detail`, `preview`, `checks`, `activity`, `reviewGuide`, `threadComments`, `diffFileContents`, `filesViewed`, `changeBreakdown`, `reviewerCandidates`, `labelCandidates` and `subscribeRefreshes`, and the `pullRequests.diff` route. `schemas.pullRequests` holds the new types, and `PullRequestUnavailableError` and `PullRequestOperationError` join the RPC error record.
- Add the workspace methods `terminal.clear`, `terminal.observe`, `subscribeTerminalMetadata`, `vcs.init`, `vcs.pull`, `git.runStackedAction`, `git.resolvePullRequest`, `git.preparePullRequestThread`, `review.getBranchCommits`, `review.getDiffPreview` and `review.getDiffFileContents`. `subscribeVcsStatus` takes `includeRemote`, local status reports `branchChanges`, and `RpcErrorRecord` decodes the `Vcs*` process failures. `schemas.git` and `schemas.review` hold the new types.
- Add the provider sign-in methods `provider.auth.start`, `provider.auth.respond`, `provider.auth.complete`, `provider.auth.cancel`, `provider.auth.logout`, `provider.auth.subscribe`, `provider.chatgpt.reconnect-profile`, `provider.chatgpt.import-profile` and `provider.chatgpt.handoff.subscribe`, with `provider.consumeResetCredit` and `provider.uploadFeedback`. `schemas.providerSetup` holds the new types. `redactSecrets` also removes a device code and a URL whose query holds a code or an identity token.
- Target stock T3 Code 0.1.6. Follow methods the server removed: `server.getSettings()` reads the settings from the server configuration and `scheduledTasks.list()` reads the first item of the task subscription, with the same results. `ShellApi.watchArchived`, `TerminalApi.watchEvents`, `AuthClient.listPairingLinks` and `AuthClient.listClients` are removed because the server no longer serves them: read archived threads with `archivedSnapshot`, and read pairing links and client sessions from the first `watchAccess` snapshot.
- Add `projects.createFromThread`, which turns a No project thread's own folder into a project in place. `projects.update` accepts `pinned` and `archived`, and projects carry `pinnedAt` and `archivedAt`. Environment capabilities expose `threadProjectFromScratch` and `projectOrganization`.
- Type the orchestration fields of T3 Code 0.1.6. Thread rows expose `opens` and `lineage.sideChat`. Turn items expose `monitor`, `unresponsiveAt`, `idleCompaction`, `filesTotal`, `remoteChild` and the secret `delivery`. Subagents expose `remoteChild`, workflow agents `effort` and `speed`, background work `awaited`, and runtime requests `feedback` and `supportsFeedback`. Commands accept `stopDelegatedTasks`, `onlyIfUnused`, `opened`, `searchQuery`, `sideChat` and `feedback`, and `threads.respondToApproval` accepts `feedback`. The launch result exposes `sequence`. `payloadBudgetExceeded` is removed, because the 0.1.6 server no longer sends it.
- Add the methods `server.updateServer`, `updateServerWithProgress` and `commitDesktopUpdate`, `cloud.getRelayClientStatus` and `installRelayClient`, and the `connect.*` routes for T3 Connect links. `schemas.serverSelfUpdate`, `schemas.relayClient` and `schemas.cloudLink` hold their shapes.
- Add the file methods `filesystem.browse`, `filesystem.getMetadata`, `assets.createUrl`, `assets.persistChatAttachments`, `attachments.createUploadUrl`, `attachments.delete` and `shell.openInEditor`, and the signed routes `assets.read` (`GET /api/assets/*`) and `attachments.upload` (`POST /api/attachments/upload/*`). `assetUrlParams` and `attachmentUploadUrlParams` turn a `relativeUrl` into route params. `schemas.server.EditorId` names every editor of the target build.
- Add the MCP OAuth routes `mcpOAuth.protectedResource`, `mcpProtectedResource`, `authorizationServer`, `register`, `authorize`, `approval`, `decision` and `token`. A route with `redirectResponse` does not follow a redirect, and answers with `{ location }`. `schemas.authMcp` holds their shapes.
- Add the settings methods `server.updateSettings`, `server.upsertKeybinding`, `server.removeKeybinding`, `server.updateProvider`, `server.reportClientActivity`, `server.discoverSourceControl`, `server.refreshUsageRates` and `secrets.answerRequest`. A settings patch is validated key by key and asks for the scope the server requires. `RpcErrorRecord` decodes `ServerProviderUpdateError` and `SecretRequestError`, and `ServerSettingsError` no longer needs a `cause`. `schemas.settingsPatch`, `schemas.providerInstance`, `schemas.deviceHosts`, `schemas.serverActions` and `schemas.sourceControl` hold the new types.
- Add the guest routes `guest.redeem`, `session`, `submit`, `stream`, `render`, `item`, `history`, `commandOutput`, `attachment` and `media`, and the webhook routes `webhooks.webhookPost`, `webhookPut`, `webhookPatch` and `webhookGet`. `HttpRouteClient.stream` reads a route that answers with server-sent events, and a route input can carry `headers`. `webhookUrlParams` reads the params of a webhook endpoint, and `schemas.orchestrationGuestStream` holds the shapes of a guest stream.
- Add `client.guestShares` with `create`, `close`, `sendMessage` and `dismissMessage`. Thread records expose `guestShare`, shell rows expose `pendingGuestMessageCount`, message context exposes `guest`, thread events include `thread.guest-share-updated`, commands include `thread.guest-share.close` and `thread.guest-message.dismiss`, `message.dispatch` takes `guestMessageId`, and `RpcErrorRecord` includes `GuestShareCreateError`.
- Add `client.peerLinks` with `list`, `link`, `unlink` and `answerRequest`. Thread rows expose `linkOrigin` and `delegatedFrom`, turn items include `link_request`, environment capabilities expose `peerLinks`, `mcpModeLimitHeader` and `linkFence`, and `RpcErrorRecord` includes `PeerLinkError` and `PeerLinkRequestError`.
- Add `client.routes`, a typed entry for each HTTP route by name, with `POST /api/auth/browser-session`, `POST /api/auth/websocket-ticket/:use`, `POST /api/projects/mutate` and `GET /api/orchestration/threads/:threadId/bounded`. `exchangePairingToken` and `setAccessToken` accept `dpopKey` for a session bound to a DPoP key: `generateDpopKey` makes the key, the credential store keeps it with the token, and every request and socket upgrade carries a proof. `currentDesktopBootstrapToken` derives the token of a desktop bootstrap secret. `T3ClientOptions.fetchAuthenticates` lets a `fetch` with a cookie jar carry a browser session. `ThreadHistoryPageOptions.view` accepts `work`.
- Type the server field changes of T3 Code 0.1.6. Environment capabilities expose `sideChats`, `threadForceStop`, `localServerStop` and `desktopAppChannelSwitch`, and the descriptor exposes `databaseMigration`. The server configuration exposes `secretProviderSettings`, `secretReferences`, and the source and variable of each OTLP endpoint. Terminal snapshots and activity events expose `cols` and `rows`, pull request watches expose `owedChecks` and `checksAwaitedSince`, and message context has an `environment` record. `GitCommandError` has the `config_locked` reason, and usage has the `muse` provider. `reasoningMessages` and `requiresNewThreadForModelChange` are removed, because the 0.1.6 server no longer sends them.
- Add `server.getNpmRelease` and `server.prepareTriage`. `server.refreshProviders` accepts `reloadSecrets`, `workspaceSnapshotsOnDemand` and `usageLimitsCommand`, `server.watchConfig` accepts `usageLimitsCommand` and `workspaceSnapshotsOnDemand`, and `vcs.status` accepts `localOnly`. Environment capabilities expose `npmReleaseLookup`, `triage` and `providerWorkspaceSnapshotsOnDemand`.
- Add the diagnostics methods `server.getTraceDiagnostics`, `server.getProcessDiagnostics`, `server.getHostResources`, `server.getProcessResourceHistory`, `server.getResourceTelemetryHistory`, `server.retryResourceTelemetry`, `server.checkOtlpEndpoint`, `server.signalProcess`, `server.runStorageCleanup`, `server.getStorageCleanupReport` and `subscribeResourceTelemetry`. `schemas.diagnostics`, `schemas.resourceTelemetry` and `schemas.storageCleanup` hold the new types.
- Add the source control methods `sourceControl.lookupRepository`, `sourceControl.cloneRepository`, `sourceControl.publishRepository`, `sourceControl.signInStart`, `sourceControl.signInWait`, `sourceControl.signInCancel`, `sourceControl.appAccess` and `sourceControl.starred`, the tracked clone methods `projectClone.start`, `projectClone.cancel`, `projectClone.retry` and `subscribeProjectClones`, and the agent session methods `agentSessions.scan` and `agentSessions.import`. `schemas.projectClone` and `schemas.agentSessions` hold the new types, and the failures of these methods join the RPC error record. `redactSecrets` also removes a string that holds a URL with a credential, and it reads strings in arrays.
- Add the pull request write methods `pullRequests.setFilesViewed`, `runAction`, `update`, `comment`, `updateComment`, `submitReview`, `replyToThread`, `setThreadResolution`, `setReaction`, `requestReviewers` and `setLabels`, the review guide run `pullRequests.generateReviewGuide`, and `pullRequests.invalidate` and `reportState`. `schemas.pullRequests` holds their inputs.
- Add the device methods `device.list`, `configure`, `testHost`, `easAccount`, `simlockIdentity`, `open`, `close`, `shutdown`, `detail` and `action`, and the stream `subscribeDeviceState`. `schemas.device` holds their shapes, and `schemas.rpcErrors` their failures.

### Fixes

- Move the library's usage detail from its README into new library guides in the t3c documentation.

## 0.3.0

### Features

- Inspect a thread's runs, queue, pending requests, background work and provider usage, read checkpoint diffs, and search across or within threads.
- Resolve a provider instance and native session ID to its T3 Code thread, including archived threads and earlier provider sessions.
- Add native thread Stop, queue Resume and selected queued-message Start methods with cancellation and dispatch error propagation; preserve legacy stop behavior.
- Validate bound scheduled-task threads against their effective project before CLI creation or target changes. Expose explicit target validation with read scope while preserving native operate-only upserts and omitted update fields.
- Add scheduled task management through `T3Client.scheduledTasks`: list, read, create, update while keeping omitted settings, enable, delete, run, webhook endpoint lookup, webhook token rotation and webhook delivery records. Add `server.providerStatus` for current provider records and `server.usageSummary` for historical token usage and cost.

## 0.2.0

### Features

- Type server.getDatabaseStorage and add server.watchDatabaseStorage so callers can follow the state database's size and reclaimable space.
- Match stock 0.1.2 standard auth scopes and remove the obsolete administrative scope set.
- Type the public queued-run.start command so threads.dispatch and typed rpc.call can send it.
- Type projects.listIgnoredFiles and add projects.files.listIgnored so callers can list a workspace's untracked git-ignored files.
- Type configuration issues in server configuration reads, snapshots and keybinding updates as the two known keybinding issue kinds, keeping unknown kinds and omitting malformed records.
- Type the public thread.stop command with an optional plain reason string so threads.dispatch and typed rpc.call can send it.
- Type resolved keybindings in server configuration reads, snapshots and keybinding updates as rules with command, shortcut and recursive when conditions, keeping unknown commands, node types and metadata, omitting malformed rules and rejecting more than 256 rules.
- Type orchestration.subscribeCommandOutput and add threads.watchCommandOutput so callers can follow one command row's terminal output.

### Fixes

- Type optional observability logs endpoint metadata in configuration reads and snapshots.
- Type and validate optional cost metadata on thread context usage reads and events.
- Type and validate optional installed provider CLI version metadata.
- Type optional source token usage metadata on context transfers.
- Type and validate the optional project provider instance overrides capability.
- Type optional latest-run stop-request metadata in thread shells.
- Type optional approval full-access override metadata in thread reads and events.
- Type optional preview metadata on user-input question options.
- Type and validate the optional worktree root in VCS status responses and events.
- Type and validate the optional usage-limit-source environment capability.
- Type and validate the optional database storage environment capability.
- Type optional provider instance metadata on pending subagent tasks.
- Type and validate the optional thread restart continuation capability in environment and configuration reads.
- Type optional observability metrics URL metadata in server configuration reads and snapshots.
- Type and validate the optional repository-root flag returned by VCS reference listing.
- Type optional provider native-session metadata in configuration reads and streams.
- Type and validate the optional thread auto-settle opt-out environment capability.
- Type optional remote-open target username metadata in configuration reads and snapshots.
- Type optional provider auth canLogout metadata in configuration reads and streams.
- Expose optional logs directory path metadata in configuration reads and snapshots.
- Type optional nullable app-thread lastSnoozeWakeAt metadata in detail, projection and watch records.
- Type optional ended-watch metadata on thread pull request links.
- Type optional workflow-script classification on conversation messages.
- Type optional expectedBranch metadata on thread updates.
- Expose optional workspace metadata on usage-limit source accounts.
- Type and validate the optional environment icon capability metadata.
- Type and validate optional thread-wait blocking metadata in thread shells.
- Type optional provider supported runtime mode metadata in configuration reads and streams.
- Type and validate the optional environment active thread reorder capability.
- Type and validate optional project file read allowMissing and exists fields from the stock server.
- Type and validate the optional pull request checks environment capability.
- Type and validate optional full upstream references in VCS list results.
- Type and validate the optional environment thread pinning capability.
- Type optional repositoryWebUrl metadata on direct thread pull request link commands.
- Type and validate the optional commandOutputStreaming environment capability.
- Type and validate the optional required worktree bootstrap capability in environment and configuration reads.
- Type optional observability trace endpoint metadata in configuration reads and snapshots.
- Type and validate the optional ignoredFileListing environment capability through existing environment and configuration metadata.
- Type optional provider icon metadata in configuration reads and streams.
- Expose optional Git failure reasons on GitCommandError RPC failure records.
- Type and validate optional repository origin remote URLs.
- Type optional recent event-loop stall metadata in server configuration reads and snapshots.
- Type and validate the optional storageCleanup environment capability.
- Type and validate optional thread-stop environment metadata.
- Type optional direct endpoint address hints in server configuration reads and snapshots.
- Type optional observability log export status on configuration reads.
- Expose optional metric export enabled metadata in configuration reads and snapshots.
- Type and validate the optional OTLP endpoint check environment capability.
- Type optional published theme version metadata in configuration reads and streams.
- Type and validate the optional threadAutoSettlement environment capability.
- Type optional workflow-script metadata on user-message turn items.
- Type optional provider error code metadata in thread shells.
- Type and validate the optional thread pin reorder environment capability.
- Type and validate the optional environment usage model aliases capability.
- Type and validate optional agent activity publishing environment metadata.
- Type optional blocking metadata on pending runtime request summaries.
- Type optional published theme palette variants in configuration reads and streams.
- Type and validate the optional terminal attach resume flag for stock T3 Code compatibility.
- Target stock T3 Code 0.1.2 and verify the client against its protocol 2 server.
- Require path: null for worktree creation so the server selects its managed worktree folder.
- Type and validate the optional pullRequests environment capability.
- Type and validate optional workspace slash-command discovery state.
- Type and validate the optional thread pull requests environment capability.
- Isolate live-test server commands from inherited T3 app service-launcher context.
- Type optional provider-turn prompt cache expiry metadata in thread reads and streams.
- Type optional published environment theme canvas seed colors.
- Type optional native fork head message metadata in provider-thread reads and events.
- Type and validate optional provider workspace option descriptors.
- Type optional idle compaction mode metadata in configuration reads and updates.
- Type and validate the optional thread pull request linking environment capability.
- Type and validate the optional project clone tracking capability in environment and configuration reads.
- Decode null subagent progress from stock server projections.
- Type and validate the optional environment theme capability flag.
- Type optional auto-compaction threshold metadata on provider-turn usage.
- Type and validate the optional thread title regeneration environment capability.
- Type and validate the optional usage price overrides environment capability.
- Type optional bot identity metadata on linked pull request snapshot authors.
- Type optional workflow-agent completion timestamps in thread reads and subagent updates.
- Type and validate optional server update thread continuation capability metadata.
- Type and validate optional server self-update progress capability metadata.
- Type optional provider setup documentation metadata in configuration reads and streams.
- Type and validate optional storageCleanupRun environment metadata.
- Type optional provider authentication action metadata in configuration reads and streams.
- Expose optional trace export enabled metadata in configuration reads and snapshots.
- Type optional repository URL metadata on nested pull request watch links.
- Type optional provider configurability metadata in configuration reads and streams.
- Type and validate the optional thread snooze environment capability.
- Type and validate the optional desktopAppUpdate environment capability.
- Type optional environment theme accent colors in configuration and theme streams.
- Type and validate optional pull request stack actions capability metadata.
- Type and validate the optional project settings overrides environment capability.
- Type optional repository web URL metadata on thread pull request links.
- Type and validate optional server self-update metadata while preserving future update paths.
- Type optional approval-request reason metadata in thread reads and events.
- Expose optional local tracing enabled metadata in configuration reads and snapshots.
- Type optional published theme colors with stock palette key and trimmed value validation.
- Type optional parent task metadata on pending background work.

## 0.1.0

### Features

- Provide the independently released T3 Code TypeScript library as @wyrd-company/t3code-lib with shared server profiles, pluggable credential sources, a runtime server target and generated public API reference.
  
  Publish the stock-server library contract as linked Refinery technical designs.
  
  Distinguish profile configuration and credential storage failures from server transport failures with a stable storage error code.
  
  Decode stock void RPC success payloads without exposing null to callers.
