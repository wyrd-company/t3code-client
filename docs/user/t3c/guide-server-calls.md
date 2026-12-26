---
product: t3c
title: Files, repositories and server settings
order: 43
relationships:
  references: [library, api]
---

# Files, repositories and server settings

Use the typed routes and the server, repository and terminal methods.

## HTTP routes

`client.routes.call` validates the input, fills the path and decodes the answer:

```ts
const snapshot = await client.routes.call("orchestration.threadBoundedSnapshot", {
  params: { threadId },
  query: { deferWork: "1" },
});
const project = await client.routes.call("projects.mutate", { body: mutation });
const ticket = await client.routes.call("auth.webSocketTicketFor", { params: { use: "media" } });
```

Use `orchestration.threadBoundedSnapshotConditional` to cache a bounded snapshot with its `ETag`. Send the exact validator as `headers["if-none-match"]` on a later request with the same query. A `304` has no body, so keep the cached snapshot. With `assets.readConditional`, the response also reports `206` for a byte range. `assets.head` returns the signed asset's headers without downloading it. Use `headers.get("etag")` and keep validators scoped to the same signed URL and request options. Fetch handles response decompression. Set `ackWindow: 4` when creating a client to advertise batched acknowledgements to a server that supports them. Terminal attach and observe acknowledge each chunk as it drains.

On stock 0.1.16, an HTTP project delete without `force` can return `T3HttpError.reason === "project_not_empty"` when the project owns threads. Get the user's decision before requesting a forced deletion.

## Files

Upload through a signed URL, and read through another. The token in a signed URL
is the credential, so treat a `relativeUrl` as a secret until it expires:

```ts
import { assetUrlParams, attachmentUploadUrlParams } from "@wyrd-company/t3code-lib";

const upload = await client.rpc.call("attachments.createUploadUrl", {
  type: "file",
  name: "notes.txt",
  mimeType: "text/plain",
  sizeBytes: body.byteLength,
});
await client.routes.call("attachments.upload", {
  params: attachmentUploadUrlParams(upload.relativeUrl),
  body,
});

const { relativeUrl } = await client.rpc.call("assets.createUrl", {
  resource: { _tag: "attachment", attachmentId: upload.attachmentId },
});
const { bytes, contentType } = await client.routes.call("assets.read", {
  params: assetUrlParams(relativeUrl),
});
```

Stock 0.1.16 can return longer signed URLs for deeply nested paths. Signing an upload requires `orchestration:operate`. For files, read `(await client.server.getConfig()).environment.capabilities.fileAttachments?.maxUploadBytes` on the RPC connection for the advertised limit. Stock 0.1.18 advertises up to 2 GiB for direct loopback, LAN or Tailscale connections and 50 MiB on other connections. A large signed upload sent over a tunnel or proxy receives HTTP 413. Stock agent-tool uploads keep their 50 MiB limit.

To attach a signed upload to a message, pass a file record with the returned `attachmentId` as `id` and the original byte count as `sizeBytes`. The server assigns a stored attachment ID on message intake. Use the ID from the returned message for later reads. The library encodes files over 50 MiB with a compatibility `sizeBytes` of 50 MiB and the actual count in `fullSizeBytes`. On reads, the library preserves those wire fields. Use `fullSizeBytes ?? sizeBytes` to display the actual size.

`assets.read` holds the whole file in memory. To read part of a large file, fetch
`relativeUrl` yourself with a `range` header.

For eligible inline HTML on T3 Code 0.1.18, pass `query: { "t3-selection": "" }` to `assets.read`, `assets.readConditional`, or `assets.head`. The signed asset URL authorizes the read. The host appends a script that sends `t3/notifications/selection` messages to the preview's parent as the user selects text. Keep ETags for the selection and plain variants separate. Omit the query to fetch the plain variant. If the browser loads the signed URL directly in a preview frame, add `t3-selection` to its query there.

## Workspace folders

`workspace.scanFolders` takes a `workspaceRoot` on the server and returns
repositories one level below it and folders named by its `.code-workspace` file.
`workspace.listFolders` takes a `projectId` and lists its discovered repositories
and tracked folders, each with a state of `git`, `plain` or `missing`. Both calls
need `filesystem:read`.

On 0.1.14, `workspace.listFolders` can report `hasCommits: false` for a Git folder with no commit to base a worktree on. Paths returned by filesystem browsing and project file listings can have leading or trailing spaces. Use the paths as returned. Project file reads and writes and filesystem metadata accept paths up to 4,096 characters. When `projects.readFile` returns `readOnly: true`, a symlink crosses the workspace boundary and the server refuses a write through it.

When the environment advertises `base64FileTransfer`, send `encoding: "base64"` to `client.projects.files.read` or `.write` to read or replace exact bytes. Read with `filesystem:read` and write with `filesystem:write`. Decode the returned `contents` only after checking `truncated`.

On stock 0.1.18, use `ifRevisions` when writing an edit based on an earlier read. Compute each revision from the read's `contents` in the same encoding you will write. The format is the string's UTF-16 length, a colon, and the SHA-256 digest of its UTF-8 bytes as lowercase hex. Stock accepts an unchanged revision or a file that already contains the submitted contents. A changed or deleted file returns `ProjectWriteFileError` with `failure: "changed_on_disk"` and keeps the filesystem state. Servers before 0.1.18 ignore `ifRevisions` and overwrite the file. The guard has no capability flag. Check `serverVersion` with `client.server.environment()` before relying on it.

```ts
import { createHash } from "node:crypto";

const path = { cwd, relativePath: "notes.txt" };
const previous = await client.projects.files.read(path);
if (!previous.truncated) {
  const digest = createHash("sha256").update(previous.contents, "utf8").digest("hex");
  await client.projects.files.write({
    ...path,
    contents: "Updated notes\n",
    ifRevisions: [`${previous.contents.length}:${digest}`],
  });
}
```

On stock 0.1.17, `projects.searchEntries` can match path globs such as `src/*.ts` in its existing `query` field. The call requires `filesystem:read`. Keep a selected entry by its returned path if it is still present after the search refreshes, since the server can return a different ordering.

Use `trackedFolders` on project creation or to replace the entire list of added
folders. Use `trackFolders` and `untrackFolders` to edit the server's current list
without replacing other entries. Folder paths are absolute on the server, and
`client.projects.update` needs `orchestration:operate`.

```ts
await client.projects.update(projectId, {
  trackFolders: [{ path: "/workspace/shared", name: "Shared" }],
  untrackFolders: ["/workspace/old-shared"],
});
```

A multi-repository worktree thread can have a task folder with a separate
worktree per selected repository. Read it with `workspace.taskFolder` and the
thread's `worktreePath` (`filesystem:read`). The result's `taskFolder` is
`null` for a single checkout. To add a worktree for a tracked Git repository,
call `workspace.addTaskFolderRepository` with `{ threadId, repositoryPath }`
and `source-control:write`.

Use `workspace.layoutCommands` with `{ projectId }` and `filesystem:read`
to see the create and remove commands declared in the project's `t3.json`
and their approval state. With `terminal:operate`, pass
`{ projectId, approvals }` to `workspace.approveLayoutCommands`. Each
approval names the `kind` (`create` or `remove`) and the exact `command`
text the user approved. Set `command` to `null` to withdraw approval.

### Remove a project and its threads

`projects.delete` with `force: true` deletes the project's threads. It requires `orchestration:operate`. On stock 0.1.17, pass both `expectedThreadIds` from the confirmed list and that shell read's `snapshotSequence` to make the server refuse when an unconfirmed thread has changed since the read. Upon refusal, refresh the list and confirm it again before deleting. Older stock servers ignore these fields.

## Voice

The `voice.*` routes transcribe on the server machine with a local speech model,
or forward a recording to a cloud speech provider. `voice.status` says if the
machine can transcribe and which model is selected. `voice.models` lists the
catalog; `voice.downloadModel` and `voice.selectModel` need `settings:write`.
When `voice.status` reports `supportsModelLinking`, `voice.linkModels` uses a model
file, or the model files of a folder, from elsewhere on the server's disk. It needs
`settings:write` and `filesystem:read`, and a model's `linkedFrom` names its file only
to a session with `filesystem:read`. Stock 0.1.18 reports `speech_model_unmatched` when no file at the supplied path matches a linkable model.
Call `await client.routes.call("voice.unloadModel")` with `settings:write` to release the local speech model from memory. The route returns void. Read `voice.status` to check `modelLoadState` after unloading.

On 0.1.14, `modelLoadState` can report `unloaded`, `loaded` or `busy`. The HTTP options JSON and the WebSocket start frame each have a 300,000-byte UTF-8 limit. A 0.1.13 server still applies its 128,000-byte limit.
Stock 0.1.15 also accepts `elevenlabs` on `voice.setCloudKey` and `voice.transcribeCloud`. `voice.cloudKeys` reports whether that provider has a key when the server supports it.

On stock 0.1.17, call `voice.cloudKeys` with `orchestration:operate` and `{ query: { warm: "openrouter" } }` to start loading the public transcription model catalog in the background when an OpenRouter key is configured. The response still reports key presence. Omit `warm` for a key check alone.

A transcription body carries 16 kHz mono little-endian PCM framed with its recognition options. Local transcription on stock 0.1.16 accepts bodies up to 1 GiB. Both transcription routes require `orchestration:operate`. Float32 bytes remain the default. When the environment descriptor advertises `voicePcm16`, pass `{ s16le: samples }` with signed 16-bit sample bytes to `encodeSpeechPcmRequest`:

```ts
import {
  DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS,
  encodeSpeechPcmRequest,
} from "@wyrd-company/t3code-lib";

const status = await client.routes.call("voice.status");
const { capabilities } = await client.server.environment();
if (capabilities.voicePcm16 && status.supported && status.state === "ready") {
  const { text } = await client.routes.call("voice.transcribe", {
    body: encodeSpeechPcmRequest(
      { s16le: samples },
      {
        ...DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS,
        speechLanguage: "en",
      },
    ),
  });
}
```

`voice.transcribeCloud` sends the recording to the provider in `params`. Set the
provider's key first with `voice.setCloudKey`, as a literal or a secret
reference. The route needs `settings:write`. Starting with T3 Code 0.1.12,
a secret reference also needs `providers:manage`. Set `key` to `null` to remove it.
A cloud failure is a `T3HttpError` with
status 422 and tag `CloudSpeechError`; `schemas.speech.CloudSpeechError` decodes
its `body`. Local failures include `invalid_audio`, `speech_unavailable` and `speech_busy`.

For an encoded M4A recording, pass `{ m4a: bytes }` to `encodeSpeechPcmRequest`. Check `voiceM4a` in `client.server.environment()`. With `"decode"`, the host can decode M4A for transcription with its local model. Both `"decode"` and `"passthrough"` let `voice.transcribeCloud` send the M4A recording to the configured provider. Use PCM when the capability is absent. The speech WebSocket accepts PCM.

```ts
import { encodeSpeechPcmRequest } from "@wyrd-company/t3code-lib";

const { capabilities } = await client.server.environment();
if (capabilities.voiceM4a === "decode") {
  const { text } = await client.routes.call("voice.transcribe", {
    body: encodeSpeechPcmRequest({ m4a: bytes }),
  });
  console.log(text);
}
```

`T3Client.openSpeechStream` transcribes while the audio arrives, over its own
socket. It needs `orchestration:operate`. Send at most 64,000 bytes in each `sendAudio` call. The server defaults to Float32. When `voice.status` reports `supported: true` and `supportsStreamPcm16: true`, set `audioEncoding: "pcm16"` and send signed 16-bit little-endian samples. Set `partialText: false` to keep the acknowledgement for each chunk with `text: null`. `finish` asks for the final text. Unknown events arrive as unknown variants:

```ts
import { DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS, schemas } from "@wyrd-company/t3code-lib";

const stream = await client.openSpeechStream({
  ...DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS,
  speechLanguage: "en",
});
for (const chunk of chunks) stream.sendAudio(chunk);
stream.finish();
for await (const item of stream) {
  if (item.kind !== "item" || schemas.common.isUnknownVariant<"type">(item.value)) continue;
  if (item.value.type === "update") console.log(item.value.text?.committed);
  if (item.value.type === "finished") console.log(item.value.text);
  if (item.value.type === "error") console.error(item.value.message);
}
```

The server closes the socket after `finished` or `error`. `stream.closed` gives
the close code: 1000 after `finished`, 1008 after `error`.

### Read text aloud

`voice.synthesisModels` returns model and voice choices, the speed behavior and available word timings. `voice.startSynthesis` starts a worker on the environment for `local`. Hosted providers receive the text and may charge for synthesis. Both routes require `orchestration:operate`. The returned playback token authorizes `voice.synthesisAudio`, which returns an MP3 byte stream. Use `at` to start playback at a time in seconds. `voice.synthesisTimings` accepts `after` and optional `levelsAfter` offsets for words and loudness samples. `voice.speakMath` converts TeX to words. Both require `orchestration:operate`.

```ts
const catalog = await client.routes.call("voice.synthesisModels", {
  params: { provider: "local" },
});
const { token } = await client.routes.call("voice.startSynthesis", {
  params: { provider: "local" },
  body: { text: "Sample text", model: catalog.defaultModel, voice: "", speed: 1, language: "en" },
});
const { body: audio } = await client.routes.call("voice.synthesisAudio", { query: { token } });
// Pass audio to your player. Cancel the stream when playback stops.
```

`voice.prepareSynthesisModel` loads a local model into a worker and requires `orchestration:operate`. Downloading, cancelling a download and removing an installed model use `voice.downloadSynthesisModel`, `voice.cancelSynthesisModel` and `voice.removeSynthesisModel` with `settings:write`. Downloading can install the speech runtime. `voice.linkSynthesisModels` registers a path on the environment and also requires `filesystem:read`.

### Sign in to OpenRouter

`voice.startOpenRouterSignIn` creates a one-time state and returns the authorization URL. Open that URL for the user. Pass a server callback URL ending in `/api/voice/cloud/openrouter/callback`, or pass `null` and submit the resulting code with `voice.finishOpenRouterSignIn`. The callback uses the state and provider code, then returns an HTML result page. Finishing the sign-in sends the code to OpenRouter and stores the key on the environment. Poll `voice.openRouterSignInStatus` with the same state. The start, finish and status calls require `settings:write`.

## Repositories and terminals

`git.runStackedAction` streams progress until the action finishes or fails.
`review.*` reads only inside the server's workspace root or a known workspace:

```ts
import { schemas } from "@wyrd-company/t3code-lib";

for await (const item of client.rpc.stream("git.runStackedAction", {
  actionId,
  cwd,
  action: "commit_push",
  commitMessage: "Update the notes",
})) {
  if (item.kind !== "item" || schemas.common.isUnknownVariant<"kind">(item.value)) continue;
  if (item.value.kind === "action_finished") console.log(item.value.result.push.status);
}

const { commits } = await client.rpc.call("review.getBranchCommits", { cwd, baseRef: "main" });
const { sources } = await client.rpc.call("review.getDiffPreview", { cwd, baseRef: "main" });
```

When the environment advertises `reviewFileGroups`, read patches for 1–32 files in one comparison by sending `files` to `review.getDiffPreview` with `filesystem:read`. Pass `path`, `previousPath` (null if absent), `sourceKind`, and the preview's `changeType` if available. All files in the request must share a `sourceKind`. Stock still checks tracked paths. If a file has no source in the response, request it separately using `file`. Servers without the capability ignore `files` and diff the full comparison.

`client.vcs.createWorktree` creates a managed checkout with `source-control:write`. Send `path: null` so the host chooses the folder. On Git repositories with `createWorktreeAhead`, set `ahead: true` to prepare a checkout for the next new thread. Stock holds an unused checkout for up to five minutes and keeps the call pending until the checkout is used or discarded. The returned preparation path is unusable because the checkout has already moved or been removed. A failure report can arrive five minutes later. Abort a pending call to discard the checkout. Add `startFromOrigin: true` to let the host fetch the starting ref from its upstream remote or origin. It can fall back to the local ref.

`subscribeVcsBranch` streams the checked-out branch of `cwd` as `{ refName }`,
`null` when HEAD is detached. It sends the current branch first and then each
change. `vcs.refreshBranch` reads the branch again and publishes a change to the
open streams. Both need `orchestration:read`.

`terminal.observe` follows a terminal with only `terminal:read`, and it cannot
start one. `subscribeTerminalMetadata` lists every terminal and then follows them.
`client.terminal.observe` and `client.terminal.watchMetadata` wrap these streams.
`client.terminal.read` returns one terminal's snapshot with its retained history,
and `client.terminal.list` returns every terminal. Both close their stream after
the first item.

Pass terminal and worktree paths literally. Stock 0.1.17 preserves leading and trailing whitespace in nonblank paths on open, attach and reads. When the host cannot open File Explorer outside the Windows desktop session, it reports `ExternalLauncherNoDesktopSessionError` with the editor and target.

For input tied to one terminal process, read its snapshot and send
`expectedPid` when `supportsConditionalWrites` is true. Handle
`TerminalProcessChangedError` if the process exits or changes before the write.

```ts
const terminal = { threadId, terminalId: "term-1" };
const snapshot = await client.terminal.read(terminal);
if (snapshot.supportsConditionalWrites && snapshot.pid !== null) {
  await client.terminal.write({ ...terminal, data: "hello", expectedPid: snapshot.pid });
}
```

Mark a paste sent in chunks with `bracketedPaste` or `plainWrite`, using
`start`, `continue`, `end` or `abort`. Include the terminal's bracket
markers in bracketed-paste data. Starting with T3 Code 0.1.13, send an empty
`data` string with `plainWrite: "abort"`. Send a nonempty string for other writes.

Terminal renderers that can skip the continuation of a discarded control
sequence can set `supportsSnapshotSequenceState` when attaching or observing.
The snapshot may then return `historySequenceState`. A `cleared` event can
carry `pendingControlSequence` to carry over an incomplete sequence.

Git local status can include `headSha`. A `phase_started` Git progress frame can include `createdBranch`. A failed push hook can return the `push_hook_failed` Git failure reason.

For status invalidation, `vcs.refreshStatus` accepts `omitResult: true` and can return `{ omitted: true, refsDigest? }`. Read status changes through `subscribeVcsStatus`. Pass `omitWorkingTreeFiles: true` if you only need the file count and digest. When `filesOmitted` is true, the empty list represents an omission. Use `terminal.observe` or `terminal.attach` with the previous `sequence` as `afterSequence` and its `sessionGeneration` to resume output. Use `maxHistoryBytes` to cap the snapshot. Append history only when the returned snapshot says `incremental: true`. A generation mismatch returns a full snapshot.

## Issue details and summaries

Call `issues.detail` with the same issue reference you use for other issue
reads. Add `refresh: true` to read directly from the tracker.

```ts
import { projectId, schemas } from "@wyrd-company/t3code-lib";

const detail = await client.rpc.call("issues.detail", {
  projectId: projectId("sample-project"),
  tracker: schemas.issues.IssueTrackerKind.parse("github"),
  scope: "sample/repository",
  key: "12",
  refresh: true,
});
```

On stock 0.1.17, `issues.summaries` reads GitLab issues in batches and advertises support in `capabilities.gitLabIssueSummaries`. It takes `projectId`, `tracker`, `scope`, an optional `host`, and 1 to 64 nonempty `keys` from that tracker project. It requires `orchestration:read`. A configured tracker without batch support returns an `IssueOperationError`. Match results by issue key. Omitted keys stay unknown.

Starting with T3 Code 0.1.13, tagged issue and pull request operation failures
returned over HTTP use status 503. T3 Code 0.1.12 uses status 502 for those
failures. Inspect the tag to distinguish the operation failure from server
startup and other temporarily unavailable responses.

On 0.1.14, if issue detail reports `commentAudiences: true`, `issues.comment` defaults to an internal note. Pass `audience: "public"` for a customer reply. When `commentsUnavailable` is true, the issue was read and the comments could not be loaded. If `issues.candidates` reports `assigneeSearch: true`, pass a name or email in `query` to look for people outside the initial list. Send the advertised `credential.fields` with the token when connecting a tracker that requires a site or an account email.

## Home Screen widgets

On stock 0.1.17, `homeWidgets.subscribe` sends the current phone Home Screen widget list and a fresh list after changes. It requires `orchestration:read`. Widgets carry their ID, title, elements, revision timestamps and, when known, the thread that last wrote them. The stock MCP tool `t3_widget_set` creates or replaces the widget content.

```ts
for await (const item of client.rpc.stream("homeWidgets.subscribe", {}, { signal })) {
  if (item.kind === "item") {
    for (const { id, title } of item.value.widgets) console.log(id, title);
  }
}
```

`homeWidgets.applyEdits` takes the widget `id` and two arrays, `items` and `counters`. An item names the zero-based `element` and `item` positions, the original `text`, and the new `done` value. A counter names its `element` position and original `label` with its new absolute `value`. Stock skips taps that no longer match. The reply reports `applied` and includes `updatedAt` when a tap was saved. `homeWidgets.delete` removes the widget by ID and returns that ID. Both calls require `orchestration:operate`.

## Provider runtime modes

For the workspace's runtime-mode restrictions, use
`client.server.getProviderRuntimeModeLimits` with `orchestration:read`.
Each limit contains a mode and a reason, such as `project-settings`.

```ts
import { providerInstanceId } from "@wyrd-company/t3code-lib";

const { limits } = await client.server.getProviderRuntimeModeLimits({
  instanceId: providerInstanceId("claudeAgent"),
  cwd: "/workspace/sample",
});
```

In provider snapshots, `modelsIncomplete` indicates that a ready probe may
omit models the provider still offers. A provider's select or boolean option
with `role: "mode"` controls its own session mode. Select options can also
carry `role: "reasoning"`.

## Settings

`server.updateSettings` takes a patch of only the keys to change. By default its reply contains the whole settings. Ordinary settings need `settings:write`. Provider keys,
`providerInstanceMutation` and secret references need `providers:manage`.
Changes to `requireConnectDeviceApproval` or `enablePreviewTunnel` need
`access:write`. Removing a secret provider also needs `settings:write`.
Starting with T3 Code 0.1.12, a patch that writes project scripts also needs
`orchestration:operate`. This includes `defaultProjectScripts`, a script
override or a project's `defaultProjectScripts`. Include the scopes for all
the changes in the patch.

Before calling `server.checkSecretSource` on stock T3 Code 0.1.14, grant the pairing both `settings:write` and `providers:manage`. On stock 0.1.13, `settings:write` is sufficient.

```ts
await client.rpc.call("server.updateSettings", { patch: { idleCompaction: "off" } });

await client.rpc.call("server.updateSettings", {
  patch: {},
  providerInstanceMutation: { operation: "remove", instanceId },
});

const { keybindings, issues } = await client.rpc.call("server.upsertKeybinding", {
  key: "mod+shift+u",
  command: "usage.open",
});
```

With `settings:write`, set `threadGroupsEnabled` for every client on the server, `backgroundCompactionEnabled` to let supported harnesses compact context in the background, `dismissedMcpSignIns` to suppress sign-in notices for those names in new threads, and `disabledAgentMcpServers` to skip those named servers from agent configurations. Each names list replaces the stored list.

When the server advertises `deleteOldToolCalls`, enabling it with `settings:write` lets the host permanently delete eligible tool calls, their output and reasoning once the database reaches 1 GiB of used space, excluding reclaimable pages. Subagent threads and tasks delegated from a linked environment qualify after two idle days. Other threads qualify after 30 idle days. The host also expires long tool inputs and outputs from before a compaction once the compaction is at least two days old. Messages, answers, failed steps, checkpoints and inline timeline items stay.

On 0.1.17, `autoUpdateProviders` enables automatic updates for eligible provider executables and requires `providers:manage`. Use `revokeCodexMcpToolApprovals` with `settings:write` to revoke selected remembered approvals by `projectId`, `instanceId`, `server` (`t3-code` or `t3-code-direct`), and `tool`. A user grants a new remembered approval through the originating request. The stock theme tooling validates and writes the default sidebar layout and its timestamp.

Check `environment.capabilities.textGeneratorUpdates` before sending a guarded generator edit. Older servers reject the `{ update }` form. With `providers:manage`, write `textGenerators[id]: { update: config }` to replace a generator's configuration only while that ID exists. Use the plain config to create or replace an entry, or `null` to remove it. A secret reference keeps its existing scope checks.

If the descriptor advertises `capabilities.environmentName`, patch `environmentName` with up to 64 characters to change the descriptor's label. Send an empty string to restore the machine name. The settings mutation returns the full redacted settings for this request.

A patch's lists are closed, so a mistyped value fails before the call. The answer
keeps loose fields. `server.updateProvider` runs the provider's installer on the
server host. `secrets.answerRequest` takes `{ threadId, turnItemId, answer }`
and needs `orchestration:operate`. To save a card with `fields`, pass
`{ type: "save", values }` with one value per field name. A single-value card
takes `{ type: "save", secret }`. Send `{ type: "decline" }` to decline.
To use `{ type: "reference", reference }`,
the server must advertise `secretRequestReferences`. Starting with T3 Code 0.1.12,
reference answers also need `providers:manage`. The server keeps the saved
values, and the thread learns only the status.

When `server.getConfig` reports `pastedSecretFiles`, `secrets.storePasted` takes `{ threadId, value }` and requires `orchestration:operate`. Each call writes a new owner-only file on the T3 Code host and returns its path as `file`. Stock removes files older than 24 hours during startup and hourly sweeps. Use the path for the current work and submit the value again for a later run. Keep the pasted value out of chat and logs.

If the config also reports `pastedSecretReferences`, you can send `{ threadId, reference }` with both `orchestration:operate` and `providers:manage`. The server reads the configured secret provider once and stores the value in the same kind of owner-only file. The reply carries the file path.

A credential setting, such as a usage limit source's `managementKey` or an EAS
host's `accessToken`, takes either the literal or a secret provider reference
(`schemas.providerInstance.SettingsSecretValue`). The client tells the server it
reads references, so settings show a reference as written.

On T3 Code 0.1.13, changing a normalized destination clears a kept credential
to an empty string. This applies to OpenCode `serverUrl` / `serverPassword`,
usage limit source `url` / `managementKey`, text generator `baseUrl` / `apiKey`,
and Simlock `gatewayUrl` / `agentToken`. A redacted value or the same secret
provider reference counts as kept. Supply a new literal or a different secret
provider reference in the same patch as the destination change. URL normalization
ignores equivalent spellings and trailing path slashes; a changed path or query
can identify a different destination. On 0.1.12, Simlock already clears a kept
token when the gateway origin changes; 0.1.13 also considers the full normalized
URL, including its path.

For example, save a usage limit source with a secret provider reference:

```ts
await client.rpc.call("server.updateSettings", {
  patch: {
    hiddenThreadTags: ["sample-tag"],
    hideTaggedThreads: true,
    usageLimitSources: {
      sample: {
        kind: "cliproxy",
        url: "http://127.0.0.1:8317",
        managementKey: { provider: "sample", reference: "op://vault/item/field" },
      },
    },
  },
});
```

Set a source's `kind` to `"cliproxy"` for a CLIProxyAPI hub or `"http"` for an
HTTP quota endpoint. Read `usageLimitSources` on the result of
`await client.server.getConfig()`.
An HTTP source can report `quotaAccounts` with their usage windows, and entries
in `accounts` can list the routed `models`.

To cache sparse settings, pass `sparseSettings: true` and `settingsDefaultsDigest` to `subscribeServerConfig`. `schemas.server.SERVER_SETTINGS_DEFAULTS_DIGEST` names the compiled defaults of stock 0.1.18. A matching server sends `compactSnapshot.config.sparseSettings` and `settingsPatched` events. Delete each top-level key listed in `reset`, then replace each whole key in `set` in the cached sparse settings. `server.updateSettings` uses `sparseResult: true` with the same digest and returns a `SparseServerSettings` envelope when it matches. A digest mismatch yields a full settings reply. When the digest matches, an omitted `promptSuggestionsEnabled` in sparse settings means true. In a full reply, omission indicates an older server. Use the exported `KEYBINDINGS_DEFAULTS_DIGEST` for override-only keybinding reads and writes.

Stock 0.1.18 defaults agent feedback to `on-request`. The config's `observability` and the payloads of `settingsUpdated` and `settingsPatched` can report `telemetry` and `relayTracingAllowed`. Read the effective MCP gateway state from `mcpGateway.servers`; stock 0.1.18 derives it from policy. Configured Simlock device hosts are active without an enable switch.

Stock 0.1.17 full settings can include `autoUpdateProviders`, `defaultSidebarRowLayout`, its set timestamp and `codexMcpToolApprovals`. The server configuration also reports `homeDirectory` for links starting with `~/` and `pastedSecretFiles` when the server supports keeping pasted secrets out of chat. A provider can report `investigatesCheckout`, a catalog `fallbackCwd` and `mcpStartupFailures` with their originating project and sign-in context.

For keybindings, send `keybindingsOverridesOnly: true` on the config stream and `overridesOnly: true` on upsert or remove, with `schemas.server.KEYBINDINGS_DEFAULTS_DIGEST` as `keybindingsDefaultsDigest`. When the result carries its overrides marker, reconcile the returned rules against the same compiled defaults. With `discoveryDeltas`, apply the supplied editor and endpoint fields in `discoveryUpdated`. With `checkStampDeltas`, apply `checkStampsUpdated` by provider instance and usage-limit source IDs. Account check stamps also identify their account index and ID.

### Agent tools

`tools.list` uses `orchestration:read` and reports the MCP servers and skills agents receive. Pass an empty object for environment defaults, `projectId` for project defaults, or `threadId` for the thread's effective tools. `settingsEnabled` describes the merged environment and project settings, and `enabled` includes the thread's switches.

```ts
import { commandId } from "@wyrd-company/t3code-lib";

const { mcpServers, skills } = await client.rpc.call("tools.list", { threadId });
await client.threads.dispatch({
  type: "thread.tool-overrides.set",
  commandId: commandId(crypto.randomUUID()),
  threadId,
  toolOverrides: { mcpServers: { "sample-server": false } },
});
```

The command requires `orchestration:operate` and replaces the thread's switches for its next session. Omit a name to inherit settings, or send an empty object to clear all switches. Use `toolOverrides` on `threads.create` to set initial switches. Detail and shell reads include the saved overrides, and a thread watcher receives `thread.tool-overrides-updated`. For thread switches, `true` enables a tool.

An environment `mcpServers` patch requires `providers:manage`. It replaces each supplied server and removes entries set to null. A project override under `projectSettingsOverrides` needs `settings:write`. An entry with just `enabled` switches an inherited server. An entry with a `transport` defines or replaces the server for that project and also requires `providers:manage`. Servers can use a local `stdio` command or an `http` URL. T3 runs enabled commands in its provider sessions. Sensitive environment variables, headers and OAuth client secrets are stored by the server. To keep a saved value when editing, send its `valueRedacted: true` marker back with an empty or omitted value. Set `storedAs` to the previous saved name when renaming.

With `settings:write`, set `eagerMcpServers` to replace the environment's list of command servers to start with agent sessions. Use `setMcpServerEager: { name, eager }` to change one name. A project's own command server can set `eager` to override the environment list for that project. Starting a configured server can run its command or contact its upstream services.

When the server advertises `projectMcpServerEdits`, use `setProjectMcpServer: { projectId, name, server }` to save one entry while preserving concurrent edits to other project settings. This operation needs both `settings:write` and `providers:manage`. When you send a transport and omit `eager`, the edit keeps any stored `eager` value.

`disabledSkills` is a list of skill names on the environment. The project's `disabledSkills` override is a map from name to boolean, where `true` disables and `false` enables again. Both settings use `settings:write`.

Use `tools.agentMcpServers` with `providers:manage` to find MCP servers configured separately by installed agents. The result can expose local commands and private addresses. `valuesToEnter` lists values the user must supply again, and `unsupported: "sse"` identifies a legacy server transport the gateway cannot use.

If `environment.capabilities.agentMcpServerUpdates` is true, use `setAgentMcpServerOff: { name, off }` with `settings:write` to change a single agent server's switch. Use `removeProjectMcpServer: { projectId, name }` with both `settings:write` and `providers:manage` to remove a project server override while preserving the rest of the project's settings.

### Managed policy

An administrator can put a policy file on the server's machine. The server then sends
`managedPolicy` in `server.getConfig`: the organization, the settings that users cannot change
and the limits that the server enforces. `schemas.managedPolicy` holds its shapes. The summary
carries no setting values.

```ts
const { managedPolicy } = await client.server.getConfig();
if (managedPolicy?.limits?.maxRuntimeMode) {
  // Create threads at or below this runtime mode.
}
```

A patch that changes a locked setting fails with a `ServerSettingsError` whose `operation` is
`write-managed-setting` and whose `managedSetting` is the locked path. A provider that the policy
does not allow fails with `use-disallowed-provider`. A scheduled task that the policy stops has a
`blockedByPolicy` reason. When the policy does not allow remote clients,
`auth.createPairingCredential` fails with a 403 `EnvironmentHttpForbiddenError`.

### Set the host's telemetry tier

When the server advertises `telemetryTiers`, use `client.server.setTelemetryTier` with `settings:write` to save the user's choice of `off`, `minimal` or `full`. Set `raise: true` after the user opts into sending more data from this host. When syncing a choice from another device, send `source: "fleet_sync"` with `updatedAt`. A fleet sync can only lower the tier and an older sync loses to a newer saved choice. A successful call can return the previous status when the host skips the write. Compare the returned `configuredTier` with the requested tier before confirming the choice. Lowering the tier drops queued telemetry that the new tier disallows. A policy or environment lock returns `TelemetryLockedError` with the effective tier and the source of the lock.

```ts
const tier = "off";
const status = await client.server.setTelemetryTier({ tier });
if (status.configuredTier === tier) console.log(status.effectiveTier);
```

At Full telemetry, `client.server.reportClientError` can queue a web or desktop error class and up to eight app frames for delivery to T3 Code. Call it with `orchestration:read` and pass a class such as `TypeError` as `errorTag` and app-relative frames such as `assets/index-abc.js:1`. The boolean result is true when the server queued the report. Reports below Full and throttled repeats return false.

If the user has chosen Full telemetry for your client, pass the enabled Labs names in `T3Client.create({ baseUrl, clientLabs: [...] })`. Stock 0.1.18 reads those names as telemetry metadata on each RPC WebSocket upgrade, including reconnects. Omit `clientLabs` at other tiers. If the user's choice changes, close the client and recreate it with the updated options.

## Watch host pressure and model options

Use `client.server.watchConfig` with `orchestration:read`. When `environment.capabilities.hostPressure` is true, ask for `hostPressure` to receive `hostPressureUpdated` events and a snapshot measurement when available. The payload reports memory, CPU, disk and I/O levels, free disk space when measurable, the heaviest agents, and when severe episodes began. On macOS, `macOSMemory` can report when memory pressure began and the bytes attributable to agents. Null means the host could not provide a warning-level attribution.

```ts
for await (const event of client.server.watchConfig({
  hostPressure: true,
  modelCapabilityProfiles: true,
  omitKeybindings: true,
  signal,
})) {
  if (!("type" in event)) continue;
  if (event.type === "hostPressureUpdated") console.log(event.payload.memory);
  if (event.type === "snapshot") console.log(event.config.providers);
}
```

`modelCapabilityProfiles: true` lets the server share repeated model option descriptors. The watcher restores them inline in both the provider catalog and its per-workspace models. If you call `client.rpc.stream("subscribeServerConfig", ...)` directly, use each event's `modelCapabilityProfiles` table to look up the model's `optionProfileId`. Compact initial events use the `compactSnapshot` tag. Passing `providerStatusDeltas: true` yields incremental provider changes. Apply them to your previous provider list with `applyServerProviderDeltas` after resolving profiles, or use the watcher to receive expanded deltas.

To reuse a full snapshot when reconnecting, compute `schemas.server.serverConfigSnapshotDigest(cachedConfig)` and pass it as `knownConfigDigest` with the same options to `watchConfig` or `subscribeServerConfig`. A match yields `snapshotUnchanged`. Call `schemas.server.expandSnapshotUnchangedConfig(cachedConfig, event)` to use the cached config with fresh timestamps. It discards stream-only measurements and lists, which can arrive as subsequent updates. Use the incoming config when the server sends a snapshot.

## Diagnostics

The server reads its traces, its process tree and its host. Most of these reads need
`diagnostics:read`. A failed read is part of the result: `error` is an `Option`
record and the result keeps what the server could read.

When the server advertises `wrappedHistory`, use `client.server.getWrappedHistory()` to read one host's annual activity with `diagnostics:read` and `orchestration:read`. Prompt, task, settle, turn and spend rows use indexes into the returned `threads` and `models` arrays. The result carries timing and model metadata while keeping prompt text and unlisted model names on the host. The server can fetch public model prices when its cache is stale. If rates are unavailable, `spend` is omitted.

T3 Code 0.1.14 reports process names or provider labels in `command`. Use `pid` and `startTimeMs` to identify a process when signaling it.

`client.diagnostics.hostResources()` can return `diskFreeBytes` and `diskTotalBytes` on 0.1.14. A null value means the measurement was unavailable. Stock 0.1.15 can also return `disks` with mount paths and free and total bytes per volume. It can mark a volume with `isT3Storage: true`. Older servers can omit these fields.

Pass `sinceTimestamp` in epoch milliseconds to `server.getProcessResourceHistory` or `server.getResourceTelemetryHistory` to get an incremental tail. When `incremental` is true, replace the boundary bucket and merge the newer buckets. Use a usage summary's `revision` as `ifRevision` on `server.getUsageSummary` with the same query. `notModified: true` means the server sent empty buckets and you can keep your cached buckets.

`observability.uploadBrowserTraces` requires `orchestration:operate`. It submits browser OTLP trace JSON to the environment, which may forward it to its configured collector. Send JSON, or supply compressed bytes with a matching `content-encoding` header. Read `observability.browserTraceUpload` in config for the browser compression and sampling capabilities the server advertises.

`client.diagnostics` wraps the reads: `traces`, `processes`, `hostResources`,
`resourceHistory` and `storageCleanupReport`. The last one returns the first item of
`server.getStorageCleanupReport`, `null` before the first cleanup, and closes the
stream. The facade has no method that signals, cleans up or restarts.

```ts
const { processes, error } = await client.diagnostics.processes();
if (error._tag === "Some") console.warn(error.value.message);

const history = await client.diagnostics.resourceHistory({
  windowMs: 60_000,
  bucketMs: 10_000,
});

for await (const item of client.rpc.stream("subscribeResourceTelemetry", {})) {
  if (item.kind === "item") console.log(item.value.groups.allT3.currentRssBytes);
}
```

`client.localServers` reads the local servers that the server's preview discovery
finds on its host: the listeners that it attributes to a thread terminal (`terminal`)
or to the agent of a thread (`agent`), of every thread, plus each configured URL that
answers as a web server. `list` returns one fresh scan and `watch` follows changes;
both need `orchestration:read`. `stop({ pid, port })` needs `terminal:operate`: the
server scans again, then sends SIGTERM and later SIGKILL to the process group of a
listener that it attributes to a thread, and fails with a `PreviewStopLocalServerError`
otherwise.

```ts
const { servers } = await client.localServers.list({
  configuredUrls: ["http://127.0.0.1:5173/"],
});
const own = servers.find((server) => server.agent?.threadId === "thread-1");
if (own?.pid != null) await client.localServers.stop({ pid: own.pid, port: own.port });
```

`server.signalProcess` sends `SIGINT` or `SIGKILL` to a process of
`server.getProcessDiagnostics`, identified by its `pid` and `startTimeMs`. It needs
`environment:maintain`. A refusal is a result: `signaled` is false and `message`
says why. `server.runStorageCleanup` needs `settings:write` and removes what the
`storageCleanup` settings allow on the server host. Stock 0.1.17 counts reclaimed allocation in bytes when the filesystem reports blocks. A removed hard link with another link remaining frees zero bytes. `server.checkOtlpEndpoint` also
needs `settings:write`: the server sends an empty export to the URL, and the answer
is `Accepted`, `Rejected` or `Unreachable`. `server.retryResourceTelemetry` needs
`diagnostics:read` and `environment:maintain`.

`server.getDatabaseStorage` reports `canReclaim` for a database that needs a full vacuum. On stock 0.1.18, read `canReclaimIncremental` for a database with `incrementalVacuumEnabled`. With a restart supervisor, `server.reclaimDatabaseSpace` (`environment:maintain`) can restart the server to return free pages to disk, closing the connection. `DatabaseReclaimError.reason` explains refusals, including when less than 1 GiB remains in a database that shrinks automatically. A failed repair shows as `reclaimFailure` on the next status. A cleanup entry can report `bytesFreed` for space recovered inside a worktree that was kept.

`server.listTextGeneratorModels` (`settings:write`) lists the models of a text
generator: a saved one by `id`, or unsaved settings in `config`. `test: true` also
sends one short prompt and returns the `testedModel`. Both spend the API key. A
failure is a `TextGeneratorError` with a `detail`.

```ts
const { models } = await client.rpc.call("server.listTextGeneratorModels", {
  id: schemas.common.providerInstanceId("sample-generator"),
  config: { kind: "openaiCompatible", baseUrl: "https://models.example.invalid/v1" },
});
```
