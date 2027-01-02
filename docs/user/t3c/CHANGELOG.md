# Changelog

## 0.4.17

### Fixes

- Add --fresh-context to t3c thread send and t3c run --thread to start a fresh provider session inside an existing thread after verifying the server's freshContext capability.

## 0.4.16

### Fixes

- Choose thread, command and message IDs for t3c thread starts and sends so scripts can retry an accepted command and recover its original run.

## 0.4.15

### Features

- Bring published t3c and t3mcp documentation into compliance with the user documentation standard and complete CLI help descriptions.

### Fixes

- Target stock T3 Code 0.1.18. `threads.update` no longer accepts `continuation: { messageId, text }`: call `threads.update` without a continuation to move the workspace, wait for it to return, then send new text; the two operations are no longer atomic. Stock 0.1.18 refuses the plain workspace update while a turn is starting or running. Stop the turn and wait for its run to end (`threads.stop` returns before then), or pass `expectedWorktreePath` with the thread’s current worktree path (`null` for the project root) to move the workspace and end the turn before sending the text. To interrupt and resume an existing run with the move, pass `continuation: { messageId, resumeRunId }`. For replay, save the event-log ID from a `synchronized` item, shell snapshot, or bounded HTTP thread snapshot with your sequence; retain the previous ID when a `synchronized` item omits it. Pass it as `eventLogId` with `afterSequence`, and replace cached rows on an authoritative replacement snapshot even when its sequence is lower. With `omitOlderSettled`, older settled workflow-step threads can now be omitted without appearing in `olderSettled` or `olderSettledThreads`; leave the option off if you need those rows. Writing `mcpGatewayEnabled` or `simlockDeviceHostsEnabled` has no effect on 0.1.18. The gateway is on unless managed policy sets `limits.mcpGateway: false`; read its effective state from `mcpGateway.servers`. Configured `simlockDeviceHosts` are active; remove hosts you do not want active. `SecretStorePastedInput` is now a union: narrow on `value` or `reference` before reading either; its schema no longer has `.shape`. Existing calls with `{ threadId, value }` still work. Correct empty webhook filter path segments before writing; older stored filters remain readable. Update copied `SERVER_SETTINGS_DEFAULTS_DIGEST` values; imports of the constant need no change. Handle `plaintextStorage` in provider sign-in interaction and response unions, `snapshotUnchanged` in config stream events, and `TelemetryLockedError` and `WrappedReadError` in exhaustive `RpcErrorRecord` switches. For an unmatched model, `voice.linkModels` now returns `speech_model_unmatched` instead of `invalid_command`. Source-control lookup, publish and publish-host `cwd` inputs, clone-result `cwd`, worktree launch `repositories[].path`, checkpoint scope `cwd` and `repositoryPath`, and turn diff `repositoryPath` preserve surrounding whitespace; trim those inputs yourself if you relied on trimming.
- Read a host’s Wrapped history, report client errors at Full telemetry, and manage the host’s telemetry tier. Reuse cached configuration snapshots and configure tool-call retention and eager MCP startup, including individual project MCP server edits.
- Correct empty webhook filter path segments in JSON passed to `t3c schedule create` or `t3c schedule update`: the input is now rejected before connecting. Existing stored filters remain readable.
- Read signed HTML with selection forwarding, report opted-in Labs names on the RPC WebSocket, and upload M4A speech when the host advertises support. Read the mint key algorithms in Connect link proofs and document the host’s managed rotation and recovery.
- Document T3 Code 0.1.18 as the target for t3c and t3code-mcp.
- Prepare Git worktrees ahead of launch, transfer binary project files, and guard file writes against edits on disk. Request grouped review diffs, translate the within-thread search label, record originating threads on schedules and orchestration commands, and store pasted secrets from a configured provider reference. Tool-call retention is opt-in: when enabled, the host can permanently delete eligible old tool calls, output and reasoning, not threads.

## 0.4.14

### Fixes

- Document stock T3 Code 0.1.17 worktree launches, group icon writes, scheduled delivery modes, and guarded project removal.
- Target stock T3 Code 0.1.17 with orchestration protocol 2 and refresh the companion tool compatibility inventory and guides.
- Opt in to bounded history gaps, first-entry history paging, linked snapshot reuse, and compact linked and guest streams on stock T3 Code 0.1.17. Open links through the typed preview route and request cloud speech catalog warming.
- Type Home Screen widget edits, deletion and subscriptions, batched issue summaries, pull request artifacts, pasted secret files, and publication host selection. Support stock 0.1.17 provider update settings, revocation of remembered approvals, project-scoped MCP gateway operations and server removal, and repository-aware forge account selection.
- Set scheduled send mode with --send-mode on create or update and inspect it with schedule show. Schedule show and run display queued and in-progress delivery, with the original status and flags retained in JSON. Thread status JSON retains the run ID that started background work.
- Document how library callers read 0.1.17 thread, server, forge and scheduler metadata and negotiate sparse settings and keybindings.

## 0.4.13

### Fixes

- Update the stock server target to T3 Code 0.1.16.
- In schedule create and schedule update, set or clear gateScript through JSON input on servers advertising scheduledTaskGateScripts; schedule show displays it. A gate runs only before timed occurrences, not manual or webhook runs. Thread status reports background tasks waiting for user action.
- Add typed stock T3 Code 0.1.16 writes for thread groups, settings and scheduled task gates. Bind pairing credentials to the issuing session key, send large files over direct routes, select PCM16 audio, resume a search from nearby text, guard handoff cancellation, clone nested project folders and carry runtime response attribution.

## 0.4.12

### Fixes

- Target stock T3 Code 0.1.15 with orchestration protocol 2 in t3c and its setup, pairing and command guides.
- Type stock T3 Code 0.1.15 compact shell and thread reads, conditional diagnostics and repository queries, sparse settings and keybindings, preview and stream controls, signed HTTP reads, read-aloud, OpenRouter sign-in, and T3 Connect host enrollment. Count-windowed streams acknowledge complete groups of chunks and carry the remainder.
- Pass `restoreFiles: false` to `checkpoint.rollback` for a `conversationOnly` checkpoint whose provider handoff was delivered inline. For thread handoff, use a Git checkout with a commit and select a destination Git project. Handle ElevenLabs and `composer.sendAndNextThread` in exhaustive cloud speech provider and keybinding command switches. Accept gaps between terminal output sequences. In `device.open`, handle an incomplete Android or iOS device listing as `DeviceOperationError` with reason `request_failed`.
- Use `usage summary --if-revision` to reuse unchanged usage buckets and `provider status --fresh` to sample limits for a selected instance on T3 Code 0.1.15. The server info guide documents how the effective environment label follows live renames and resets.

## 0.4.11

### Fixes

- Update setup, pairing and version examples for T3 Code 0.1.14. Document `t3c thread move`, `t3c tools list`, `t3c server pressure`, bounded usage reads and the provider consent fields. The library guides explain exact file paths, ACP cursor fallback, customer-visible issue comments, Git and pull-request results, archived worktree ownership, preview viewers and shortened workflow lists. They also cover linked thread handoff, MCP gateway sign-in, agent tools and overrides, config subscriptions, HTML preview themes and voice model unload.
- Explain the pairing permissions needed to check a secret source on T3 Code 0.1.13 and 0.1.14.

## 0.4.10

### Fixes

- Use `t3c auth pair --renewable` with a link from `t3 pair` or `t3 auth pairing create` to create a profile that renews its access token during use. Existing profiles keep their original expiry.

## 0.4.9

### Features

- Support storing t3c profile credentials in OpenBao or Vault KV v2 over HTTPS and Unix sockets.

## 0.4.8

### Fixes

- On T3 Code 0.1.13, `t3c thread status --json` can show `explicitQueue: true` on a run, and `t3c thread requests --json` can report `item.pushHooks` on a pending push-hook approval.
- Document the 0.1.13 library’s workflow subjects, issue refresh, provider runtime-mode limits, conditional terminal writes, and replay data. Explain the HTTP status change for tagged operation errors and the whitespace-preserving context paths. Fix the quick-start examples to use branded provider IDs.
- Explain how to replace kept credentials when their settings destinations change on T3 Code 0.1.13.
- Target stock T3 Code 0.1.13 and use `t3c usage summary --provisional` for budget polls that can use a potentially stale scan. Check the source refresh markers before acting on it. The flag conflicts with `--await-refresh`. Omitting both uses the server default.
- Install the current `t3c` with `brew install wyrd-company/tools/t3c`. To upgrade an existing Homebrew install, run `brew update` and `brew upgrade wyrd-company/tools/t3c`. The tap tracks the latest CLI version and now updates automatically after each CLI package is published to npm.

## 0.4.7

### Fixes

- The library reference covers the tracked-repository checkpoint range, the HTTP usage-limit capability and MCP client scopes. Update deep links to `UsageDay` and `UsageTokenTotals` to use `library-types-2` instead of `library-types`.
- Target stock T3 Code 0.1.12 with orchestration protocol 2. Use `t3c thread diff <id> --json` and read `data.repositories` for patches from changed tracked repositories, including projects whose root is outside Git. Plain text and the JSON `data.diff` field show the thread folder's own patch.
- Worktree launches and schedules preserve Unicode whitespace in `--base-ref`, `--branch` and scheduled JSON workspace strategies. Pass Git ref names exactly as stored on the server.

## 0.4.6

### Fixes

- Target stock T3 Code 0.1.11, orchestration protocol 2. The t3c version command reports this target. The complementary MCP inventory is checked against the expanded stock issue, pull request and CI tool set.

## 0.4.5

### Features

- Follow the worked guide to pair a profile with `orchestration:read` and `orchestration:operate`, forward a sample approval to a reviewer thread, and respond to its verdict. Use the profile auth guide to save watch filters.

### Fixes

- Set request watch filters in `config.json` under `servers.<name>.requestWatch`. Each supplied filter flag replaces the matching saved filter. Pass `--ignore-defaults` to use only flags.
- Read named profile request-watch filters with ProfileManager.requestWatchDefaults. Renewing a profile credential preserves its watch defaults and other profile keys.
- For upgrades, `schemas.environment.ServerInstallation` changes from a Zod object to a union. If you use its `.shape` or `.extend()`, switch to parsing and narrowing the result with `schemas.environment.isT3LauncherInstallation`, or compose the union with another schema. A `t3-launcher` record requires both `launcher` and `baseDir`. Raw thread-stream consumers must handle `thread.visit-recorded` for visits from 0.1.10. Keep handling `thread.visited` for older servers. Update exhaustive consumers of typed events and errors for the new variants. Handle a 403 with reason `connect_approval_pending` as `T3HttpError` if you previously caught only `T3AuthError`. Changing `requireConnectDeviceApproval` requires `access:write`. Project file paths, checkpoint file paths and keybinding keys preserve whitespace. Provider sign-in URLs must start with `http://` or `https://`. On stock 0.1.10, launching a worktree with a missing plain base ref fails at launch before a preparation row appears. `shell.watch` keeps its cursor when a snapshot only refreshes project identities, so later replayed rows are still delivered.
- Target stock T3 Code 0.1.10 with orchestration protocol 2. The `t3c version` command reports the new target for comparison with the connected server.
- Target stock T3 Code 0.1.10, orchestration protocol 2: `TARGET_T3_CODE_VERSION` is `0.1.10`, and every client-facing change of 0.1.10 is typed. New are the `server.getSettings`, `server.checkSecretSource` and `pullRequests.subscribeLinkedThreadRefreshes` methods; the T3 Connect device routes `auth.approveConnectDevice` and `auth.revokeConnectDevice`, with `connectDevices` on the access snapshot and `connectDeviceRequest` on pairing links; `orchestration.shellSnapshotResume` for the shell snapshot's `resumeFrom`; the `thread.visit-recorded` event, which the thread projection applies; `userOnly` on pending request summaries, set on secret and link cards; provider status deltas (`applyServerProviderDeltas`); linked senders, steer follow-ups and title regeneration outcomes; fast-forward merges, overview threads, required rebases, merge queue removals and withheld file diffs on pull requests; and the new settings, capabilities and fields. The t3c library reference moves the anchors for `assetUrlParams`, `attachmentUploadUrlParams`, `webhookUrlParams` and `encodeSpeechPcmRequest` from `library-types` to `library-types-2`. Update links to these anchors to use the new page.
- Use the read-only `client.requests.watch` API to report each selected approval or question it sees pending once per run, including during catch-up and after a reconnect. Select requests by project ID and kind (`approval` or `user-input`). Exclude threads by exact ID or tag. The watch yields `synchronized` after the initial reports and `reconnected` after each resync. It discovers active threads through shell rows and archived threads through removals. Reporting excludes requests already pending in archived threads at startup and requests that settle before the watch sees them pending. The watch can also miss requests from an archived thread it has yet to discover when the server cannot replay a removal. `shell.watch` takes `httpSnapshotFallback`, which answers a gap the server cannot replay with `snapshot-required`. The published library reference in the t3c docs is regenerated.
- Watch approvals and questions the client sees pending with `t3c requests watch` and an `orchestration:read` credential. Select requests by project with `--project` and kind with `--kind`. Exclude threads by exact ID with `--exclude-thread` or by tag with `--exclude-tag`. Reporting excludes requests already pending in archived threads at startup. Each selected request is reported once per run as a JSON line. Optional `--exec` hooks receive the line on stdin and run with bounded concurrency and a timeout. Hook output and failures go to stderr while the watch continues. Answer requests explicitly with `t3c thread respond`.

## 0.4.4

### Fixes

- Document the 0.1.9 rule for `link_request` turn items asked by address: the server names no machine, and `environmentId` and `label` beside a `url` come from an older server, so ignore them. `peerLinks.answerRequest` documents that a `link` answer naming an environment fails on such an older request.

## 0.4.3

### Fixes

- Target stock T3 Code 0.1.9, orchestration protocol 2. `TARGET_T3_CODE_VERSION` is `0.1.9`, and `t3c version` compares the server with 0.1.9.
- Type the 0.1.9 contract changes: the `voice.linkModels` route and speech model linking fields, reset credit options and `creditId` on `provider.consumeResetCredit`, native app icons by bundle path, the session token on `mcpOAuth.approval` and `mcpOAuth.decision`, the `mcpHostedApproval` and `supportsNativeGoals` capabilities, background work origin and the shell's `latestRunBackgroundWake`, pull request label descriptions, placeholder checks, review links and approval holds, and the `thread.regenerateTitle` keybinding command.

## 0.4.2

### Fixes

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
- t3c server info prints readable, labelled lines by default: server, environment, platform, database and capabilities, then each provider with its auth status, its selectable models (slug, name, default) and their `--model-option` ids and choices (`*` marks the default). Text output omits account details. `--json` output is unchanged.
- Add `provider.auth.removeMethod`, `server.reclaimDatabaseSpace` and `server.listTextGeneratorModels`. Auth methods read `canRemove`, the database storage status reads `canReclaim` and `reclaimFailure`, and `DatabaseReclaimError` and `TextGeneratorError` decode. `server.refreshProviders` accepts `modelCatalogOnly` and `providerCatalogsOnDemand`, and `server.watchConfig` accepts `providerCatalogsOnDemand`. `schemas.textGenerator` holds the new types.
- Add `orchestration.getThreadTitles`, `orchestration.getThreadLinkMetadata` (config flag `threadLinkMetadata`), `orchestration.subscribePromptSuggestion`, `subscribeVcsBranch` and `vcs.refreshBranch`. `threads.startTurn` takes `freshContext`; runs read `freshContext` and `usageLimitContinuationOfRunId`, user messages read `freshContext`, and `message.dispatch` sends it. `thread.settle` sends `expectedLatestRunId`. `orchestration.subscribeShell` takes `httpSnapshotFallback` and streams `snapshot-required`. Provider sessions read `extensionStatuses`, provider turns read `model`, remote task children read `title`, and secret request items read `url`. `isDelegatedAppThread` names subagent and delegated threads. `schemas.orchestrationThreadReads` holds the new types.
- Target stock T3 Code 0.1.8, orchestration protocol 2. `TARGET_T3_CODE_VERSION` is `0.1.8`, and `t3c version` compares the server with 0.1.8.
- Add read-only server diagnostics. The library adds `client.diagnostics` (`DiagnosticsApi`) with `traces`, `processes`, `hostResources`, `resourceHistory` and `storageCleanupReport` (the first report stream item, `null` before the first cleanup). `t3code-mcp` adds `server_traces`, `server_processes`, `server_host_resources`, `server_resource_history` and `server_storage_cleanup_report`. Process lists, the history window and each command line, failure cause and log message are bounded, and Effect `Option` fields are returned as their value or null. No tool signals a process, runs a cleanup or restarts the resource monitor.
- Add the remaining T3 Code 0.1.7 fields: one-time scheduled tasks (`{ type: "once", runAt }`, capability `oneTimeSchedules`), settings `hiddenThreadTags`, `hideTaggedThreads` and `usageModelFilter`, a usage `modelFilter` on `server.getUsageSummary` input and result, turn usage `models`, `localCommand` and `otherUsage`, and the select descriptor `role: "reasoning"`. Credential settings (`managementKey`, EAS `accessToken`) accept a secret provider reference (`SettingsSecretValue`), and the socket declares `clientCapabilities=settingsSecretReferences` so that settings show references as written. `t3c schedule show` prints a one-time trigger.
- Link sender identity proxy setup to its independent repository.

## 0.4.1

### Fixes

- State that t3c and t3mcp use the direct route when people share a server through t3c-proxy.

## 0.4.0

### Features

- Move the library's usage detail from its README into new library guides in the t3c documentation.

### Fixes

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

## 0.3.0

### Features

- Organize the generated library API into developer reference pages and add a t3c command-prompt SVG icon.
- Document native thread Stop, queue resume and selected queued-message start in the CLI and complementary MCP server.
- Add thread find with provider and native session inputs, returning a T3 Code thread ID or null.
- Document complementary MCP tools, scheduler endpoints and delivery diagnostics, structured thread inspection, model options and workspace selections, provider status and historical usage.

## 0.2.0

### Features

- Document stock T3 Code 0.1.2 compatibility and the expanded typed library capabilities.

### Fixes

- Publish the t3c docs from docs/user in the wyrd.foo format.
