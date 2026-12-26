---
relationships:
  references: [library, profiles]
---

# Library API reference

Generated with `task lib:docs`. Import public symbols from `@wyrd-company/t3code-lib`.
The library targets stock T3 Code 0.1.18 with orchestration protocol 2.
See [profiles and credentials](user/t3c/profiles-and-credentials.md) for profile configuration and [the library overview](user/t3c/guide-overview.md) for how the facades fit together.
TypeScript declarations ship with the package.

## Classes

<dl>
<dt><a href="#T3Client">T3Client</a></dt>
<dd><p>Client composition root for HTTP, auth, RPC and server facades.</p>
</dd>
<dt><a href="#T3Error">T3Error</a></dt>
<dd><p>Base class for library failures with stable error codes.</p>
</dd>
<dt><a href="#T3StorageError">T3StorageError</a></dt>
<dd><p>Local profile configuration or credential backend I/O failed.</p>
</dd>
<dt><a href="#T3HttpError">T3HttpError</a></dt>
<dd><p>A non-2xx HTTP response. When the server sends a <code>Retry-After</code> header,
<code>retryAfter</code> holds its original value as seconds or an HTTP date.</p>
</dd>
<dt><a href="#T3AuthError">T3AuthError</a></dt>
<dd><p>401 (auth_invalid) or 403 (insufficient_scope), from HTTP or detected locally.</p>
</dd>
<dt><a href="#T3NotFoundError">T3NotFoundError</a></dt>
<dd><p>A missing resource from HTTP or exact local profile resolution; <code>reason</code> names what was missing.</p>
</dd>
<dt><a href="#T3RpcError">T3RpcError</a></dt>
<dd><p>The server answered an RPC with a tagged failure (<code>Exit</code> → <code>Fail</code>).</p>
</dd>
<dt><a href="#T3RpcDefectError">T3RpcDefectError</a></dt>
<dd><p>The server died while handling an RPC (<code>Exit</code> → <code>Die</code>), often a payload decode failure.</p>
</dd>
<dt><a href="#T3ConnectionError">T3ConnectionError</a></dt>
<dd><p>The socket is not usable: it failed to open, closed, timed out, or spoke garbage.</p>
</dd>
<dt><a href="#T3DecodeError">T3DecodeError</a></dt>
<dd><p>A server payload did not match the schema this library expects.</p>
</dd>
<dt><a href="#T3PreconditionError">T3PreconditionError</a></dt>
<dd><p>The caller asked for something this client can tell is wrong before talking to the server.</p>
</dd>
<dt><a href="#T3InterruptedError">T3InterruptedError</a></dt>
<dd><p>A call or stream was cancelled by the caller (abort signal or early return).</p>
</dd>
<dt><a href="#T3TimeoutError">T3TimeoutError</a></dt>
<dd><p>A caller-selected wait exceeded its time bound.</p>
</dd>
<dt><a href="#T3VaultCredentialError">T3VaultCredentialError</a></dt>
<dd><p>A credential store failure safe to display, including to a CLI user.</p>
</dd>
<dt><a href="#AuthClient">AuthClient</a></dt>
<dd><p>Auth control plane and the sole owner of credential-store access.</p>
</dd>
<dt><a href="#HttpRouteClient">HttpRouteClient</a></dt>
<dd><p>Every HTTP route of the target build by name, with validated input and a decoded answer.</p>
</dd>
<dt><a href="#ProjectsApi">ProjectsApi</a></dt>
<dd><p>Project discovery, creation, mutations and files.</p>
<p><code>projects.update(id, { pinned, archived })</code> sets or clears <code>pinnedAt</code> and
<code>archivedAt</code> on servers that advertise the <code>projectOrganization</code> environment
capability; older servers drop both fields. Archiving keeps threads and files,
and <code>projects.list</code> still returns an archived project with its <code>archivedAt</code>.</p>
<p>Project repository identities can include <code>origin.remoteUrl</code>, an optional
trimmed nonempty string naming the checkout remote when its repository differs
from the canonical repository. Omission does not imply a missing remote.</p>
<p><code>projects.files.read({ cwd, relativePath, allowMissing: true })</code> returns
empty contents, zero byteLength, truncated false and <code>exists: false</code> for an
absent file. Omitted or false <code>allowMissing</code> retains the missing-file error.
The optional boolean result field <code>exists</code> can be omitted by the server;
omission does not mean that the file is absent.</p>
<p>With <code>base64FileTransfer</code>, set <code>encoding: &quot;base64&quot;</code> to read or write
file bytes. Stock 0.1.18 accepts <code>ifRevisions</code> to keep a changed or deleted
file as it is, returning <code>changed_on_disk</code> when the write is refused.</p>
<p><code>projects.files.listIgnored({ cwd })</code> lists the untracked files git ignores
under <code>cwd</code>. Each entry has a nonempty <code>path</code> that preserves leading and trailing whitespace and a nonnegative integer <code>byteLength</code>.
The server leaves out wholly ignored folders and ignored
symbolic links, and caps the list; <code>truncated</code> is true when more files
matched than it returned. A directory outside a repository returns no files.
A malformed file entry is left out and the other entries remain. A missing or
non-directory <code>cwd</code> fails with <code>ProjectListEntriesError</code>.</p>
</dd>
<dt><a href="#ThreadsApi">ThreadsApi</a></dt>
<dd><p>Thread lifecycle, history, runs and pending requests.
App-thread records expose optional nullable <code>lastSnoozeWakeAt</code> through detail,
projection and thread-state watch events. Timestamp strings and null survive;
omission stays absent and nonstring nonnull values fail decoding. Unknown
metadata survives. This field records a manual wake without changing sort order.
Pending background tasks expose optional <code>parentTaskId</code> through provider-thread
projections, detail snapshots, provider-thread events and thread shells. It
identifies the subagent task that started the work and waits on it. Values are
trimmed nonempty strings for every kind, including fallback kinds. Omission
stays absent, malformed values fail decoding and unknown metadata survives.
Reading this field does not start work or change completion policy.
Pending subagent tasks also expose optional <code>providerInstanceId</code> through these
reads and events. Derived shell work identifies the owning provider thread&#39;s
instance. Values are trimmed provider slugs: at most 64 characters, starting
with a letter, then letters, digits, hyphens or underscores. Omission stays
absent; malformed subagent values fail decoding. Other task kinds preserve
this key as unknown metadata. Reading it does not select a provider or start work.
Provider-thread native metadata exposes optional <code>forkHeadMessageId</code> through
projections, detail snapshots and provider-thread events. It identifies the
native message at a fork head. Strings are trimmed and must be nonempty;
omission stays absent, malformed values fail decoding and unknown metadata
survives. Reading this field does not create or resume a fork.
Subagent turn-item <code>progress</code> is an optional string or null through projections,
detail snapshots, visible rows and turn-item events. Strings and null survive;
omission stays absent and other values fail decoding. Null represents unavailable
progress in stock server projections. Reading it does not stop work or change policy.
Approval-request turn items expose optional <code>fullAccessOverride</code> through
projections, detail snapshots and turn-item events. Known values <code>ask_rule</code>
and <code>provider_check</code> describe why the provider requested approval in full-access
mode. Future strings survive; omission stays absent and nonstrings fail decoding.
Reading this metadata does not answer an approval or change permissions.</p>
<p>Approval-request turn items expose optional string <code>reason</code> through projection,
detail and turn-item events. Empty and arbitrary strings are valid; omission
stays absent and malformed values fail decoding. Reading this metadata does
not answer an approval or change permissions.</p>
<p>User-input question options expose optional string <code>preview</code> through projections,
detail snapshots and turn-item events. Empty and arbitrary strings are valid;
provider reports and older servers can omit it. Reading it does not answer the
question or change its response policy.</p>
<p>Provider-thread context usage exposes optional <code>cost</code> in detail, projection
and provider-thread update events. Its amount is finite, including negative,
zero and fractional values; currency is trimmed, nonempty and at most 32
characters. Omission stays absent and unknown cost metadata survives.
Malformed values fail decoding. Reading cost does not price or convert usage.</p>
<p>Linked pull request snapshot authors expose optional boolean <code>isBot</code> in
detail, projection and link-update events. True and false survive; omission
stays absent and unknown actor metadata survives. Malformed values fail
decoding. Reading this metadata does not change author permissions.</p>
<p>Provider-turn token usage exposes optional positive integer <code>autoCompactThreshold</code>
through detail, projection and stream reads. It reports provider auto-compaction
metadata in tokens. Omission stays absent, malformed values fail decoding, and
unknown metadata survives. Reading it does not enforce compaction or change timing.
Provider-turn usage also exposes optional string <code>promptCacheExpiresAt</code> through
the same reads. It reports the provider&#39;s prompt cache expiry metadata. Empty
and other strings pass through; omission stays absent and malformed values fail
decoding. Reading the field does not expire a cache or schedule compaction.
<code>update</code> and <code>dispatch</code> accept optional nullable nonempty string <code>expectedBranch</code>
on metadata updates. The server rejects an update if its current branch differs;
null expects no branch, and omission leaves this precondition unsupplied.
String values are trimmed; malformed values fail before sending.
Linked pull requests expose optional nonempty string <code>repositoryWebUrl</code> metadata
in thread reads and link update events. It carries a browser or clone URL when
supplied; older links can omit it. Reading it does not fetch the repository.
Context transfers in projections, HTTP detail snapshots and context-transfer
events expose optional <code>sourceTokenUsage</code> with the provider-turn usage shape.
Native forks can retain source usage; older transfers and portable handoffs
can omit it. Nested usage is validated; unknown metadata survives. Reading it
does not enforce a context budget or perform a fork.</p>
<p>Linked pull requests also expose optional <code>endedWatch</code> records in thread reads
and link-update events. The record uses the existing watch timestamps, nullable
head SHA, check/remark arrays, pass/conflict flags and wake count. Omission
stays absent; missing <code>passedChecks</code> defaults to an empty array. Malformed
records fail decoding, and unknown metadata survives. Reading it does not restart a watch.
<code>dispatch</code> accepts optional nonempty string <code>repositoryWebUrl</code> on
<code>thread.pull-request.link</code>: browser or clone URLs and other nonempty strings
pass through, omission leaves it unsupplied, and malformed values fail before sending.
Unknown command metadata survives; sending the field does not fetch a repository.
The optional <code>link</code> on <code>thread.pull-request.watch</code> also accepts optional
nonempty string <code>repositoryWebUrl</code>; omission and unknown metadata survive,
and malformed values fail before sending. This metadata does not change watch policy.
Projection conversation messages and user-message turn items in projections,
history/transcript rows and turn-item updates expose optional boolean <code>workflowScript</code>
metadata: true marks a provider-native workflow script, false marks ordinary
text, and older servers or other producers can omit it. Reading this metadata
does not execute a workflow or change message text.
Workflow agents in projection/detail reads and subagent updates expose optional
nonnegative integer <code>completedAt</code> epoch milliseconds. Zero and omission are
preserved, malformed values fail decoding, and unknown metadata survives.
Reading it does not change workflow completion.
<code>dispatch</code> accepts the <code>thread.stop</code> command with <code>commandId</code>, <code>threadId</code> and
an optional <code>reason</code> string. Any string reason passes unchanged, omission stays
absent, unknown command metadata survives, and malformed fields fail before
sending. Servers that accept it advertise <code>threadStop</code>; <code>dispatch</code> does not
check that flag. <code>stop</code> still sends <code>run.interrupt</code> with <code>holdQueue</code>.
<code>dispatch</code> also accepts the <code>queued-run.start</code> command with <code>commandId</code>,
<code>threadId</code> and <code>runId</code>. Ids use the same trimmed normalization as the other
queued-run commands, unknown command metadata survives, and malformed or
missing ids fail before sending. The server starts only a queued plain user
message on a stopped thread; otherwise it fails with
<code>OrchestrationV2DispatchCommandError</code>. <code>startQueuedRun</code> sends it. Both it and
<code>resumeQueue</code> clear the hold on all queued runs; other queued messages may follow.
<code>dispatch</code> accepts <code>thread.tag.set</code> with <code>commandId</code>, <code>threadId</code>, <code>tag</code> and
boolean <code>tagged</code> (true adds, false removes). Tags are trimmed, nonempty, at
most 64 characters and one line, and match by exact spelling and case;
malformed fields fail before sending. The server records
<code>thread.tags-updated</code> with the whole thread. Threads, shells and projections
expose optional <code>tags</code>; a malformed stored list reads as empty.</p>
<p><code>watchCommandOutput</code> follows <code>orchestration.subscribeCommandOutput</code> for one
<code>command_execution</code> row (<code>{ threadId, itemId }</code>, trimmed nonempty ids). Each
frame has <code>kind</code> (<code>replace</code> carries the bounded tail, <code>append</code> extends it;
future strings survive), terminal <code>text</code> with its escapes passed through
unchanged, <code>truncated</code> and <code>running</code>. All four fields are required and
unknown fields survive. The stream ends after a frame with <code>running: false</code>;
a settled row sends one <code>replace</code> frame. A malformed frame is delivered as a
decode error, recognised by its <code>error</code> being a <code>T3DecodeError</code> because a
frame&#39;s <code>kind</code> is an open string, and later frames continue. A missing
thread, a missing row or a row that is not a command fails with
<code>OrchestrationV2CommandOutputError</code>. Returning early or aborting the signal
ends the subscription; there is no resubscription. Servers that support it
advertise <code>commandOutputStreaming</code>; check that flag before subscribing on an
older server. The library does not render terminal output.</p>
</dd>
<dt><a href="#ShellApi">ShellApi</a></dt>
<dd><p>Live and archived cross-thread snapshots. Thread shells carry optional
<code>latestRunStopRequested</code>: whether the latest run has an interruption request.
Optional <code>blockedOnThreadWait</code> reports whether the active run is blocked on
thread-wait work. Older servers can omit these fields. Reading them does not
request a stop or change wait behavior. Optional <code>lastErrorCode</code> is the current
provider failure code, or null when none applies; older servers can omit it.
A pending runtime request summary carries optional boolean <code>blocking</code>: false
for an async question the run can keep working past. Older servers can omit
it. Reading this metadata does not answer a request or change run behavior.
Linked pull request snapshot authors carry optional boolean <code>isBot</code> through
shell snapshots and updates. True, false, omission and unknown actor metadata
survive; malformed values fail decoding. This metadata does not grant permissions.
To request compact rows, use <code>orchestration.shellSnapshot</code> with <code>compactShell: &quot;1&quot;</code> and
<code>compactIds: &quot;1&quot;</code>. The library restores omitted defaults and interned IDs. On the typed
<code>orchestration.subscribeShell</code> stream, <code>acceptShellDeltas</code> enables <code>cursor</code> and <code>thread.patched</code>.
Merge patch fields into the cached row, and use the cursor to advance the replay position.</p>
</dd>
<dt><a href="#RequestsApi">RequestsApi</a></dt>
<dd><p>The approvals and questions a server&#39;s threads hold pending, as one read-only watch over the
shell and thread watches. Answering stays with <code>threads.respondToApproval</code>,
<code>threads.respondToUserInput</code> and <code>t3c thread respond</code>.</p>
</dd>
<dt><a href="#ServerApi">ServerApi</a></dt>
<dd><p>Server environment, configuration and providers.
Configuration reads, snapshots and <code>keybindingsUpdated</code> payloads type
<code>keybindings</code> as resolved rules with <code>command</code>, <code>shortcut</code> and optional
<code>whenAst</code>. Known command names keep their literal types; script and newer
commands remain strings. <code>shortcut.key</code> is trimmed to 1 to 64 characters and
the five modifier flags are required Booleans. <code>whenAst</code> is a recursive union
of <code>identifier</code>, <code>not</code>, <code>and</code> and <code>or</code> nodes without a depth bound; unknown node
types decode as <code>{ unknown: true, raw }</code> at any depth and extra metadata is
preserved. A node&#39;s <code>type</code> alone decides whether it is known, so <code>unknown</code>
and <code>raw</code> keys on a known node stay metadata. Malformed rules are omitted and later rules kept; more than 256
remaining rules or a non-array fail decoding, and later valid stream chunks
remain available. Reading keybindings does not add or remove a rule.
Configuration reads, snapshots and <code>keybindingsUpdated</code> payloads type
<code>issues</code>: <code>keybindings.malformed-config</code> with a trimmed nonempty <code>message</code>,
and <code>keybindings.invalid-entry</code> with the same <code>message</code> and a numeric
<code>index</code> without an integer or sign bound. Unknown kinds decode as
<code>{ unknown: true, raw }</code> and extra issue metadata is preserved. Malformed
records are omitted, later valid records and stream chunks remain available,
and a non-array <code>issues</code> fails decoding. Reading issues does not change keybindings.
Configuration reads, snapshots and settings updates expose optional
<code>settings.idleCompaction</code>: onReturn, beforeCacheExpires or off. Growing string
values, omission and unknown settings metadata are preserved. Non-string
values fail decoding; later valid stream chunks remain available. Reading
this metadata does not compact threads or change defaults or timing.
Configuration reads and snapshots expose optional <code>RemoteOpenTarget.username</code>
as a trimmed nonempty string without an extra format or length constraint.
Omission stays absent; unknown target metadata and growing kind strings remain.
Malformed usernames invalidate their target records; the existing compatible
array decoder omits those records and preserves later valid rows and chunks.
Reading this metadata does not look up a username or open an SSH connection.
Configuration reads and snapshots expose optional Boolean
<code>observability.otlpLogsEnabled</code>. False and omission stay intact; malformed
non-Booleans fail decoding, and later valid stream chunks remain available.
This metadata does not enable or configure log export.
Configuration reads and snapshots expose optional Boolean
<code>observability.otlpTracesEnabled</code>. False and omission stay intact; malformed
non-Booleans fail decoding, and later valid stream chunks remain available.
This metadata does not enable or configure trace export.
Configuration reads and snapshots expose optional Boolean
<code>observability.otlpMetricsEnabled</code>. False and omission stay intact; malformed
non-Booleans fail decoding, and later valid stream chunks remain available.
This metadata does not enable or configure metric export.
Configuration reads and snapshots expose optional Boolean
<code>observability.localTracingEnabled</code>. False and omission stay intact; malformed
non-Booleans fail decoding, and later valid stream chunks remain available.
This metadata does not enable or configure local tracing.
Configuration reads and snapshots expose optional <code>observability.logsDirectoryPath</code>:
the server log directory as a trimmed nonempty string without a path-format or
length restriction. Omission stays absent; null, blank and non-string values fail
decoding, and later valid stream chunks remain available. Reading this metadata
does not open, read or create the directory.
Configuration observability exposes optional <code>otlpTracesUrl</code>,
<code>otlpMetricsUrl</code> and <code>otlpLogsUrl</code>: trimmed nonempty strings without a URL-format
or length restriction. Omission stays
absent. Null, blank and non-string values fail configuration decoding;
unknown observability metadata is preserved. Configuration snapshots use
the same schema, and later valid stream chunks remain available after a
decode error. Reading this metadata does not configure telemetry or contact
an endpoint.
Configuration reads and snapshots expose optional <code>directEndpoints</code>: address
hints with <code>kind</code> (lan or tailnet) and nonempty <code>httpBaseUrl</code>. Empty arrays and
omission are distinct. Unknown kind strings and extra metadata are preserved;
malformed entries are dropped, while a non-array field fails decoding.
These are hints only: consumers must verify that an address answers as this
environment before using it. Reading them does not select or connect to one.
Configuration reads and configuration snapshots expose optional
<code>lastEventLoopStall</code>: the latest recent noticeable server event-loop stall.
It contains string <code>detectedAt</code>, nonnegative integer <code>durationMs</code>, positive
integer <code>cpuCount</code> and optional numeric <code>loadAverage</code> (absent on Windows).
Omission means no recent stall was supplied; null and malformed objects fail
decoding. Unknown metadata is preserved. The server controls detection and
expiry; reading this metadata does not cache it or change timing.
Environment capabilities include optional boolean <code>environmentThemes</code>: true
advertises environment-theme publication through configuration streams. False
and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding.
Provider auth records also expose optional <code>action</code> metadata with required
<code>elicitationId</code> (trimmed nonempty string, max 256), <code>url</code> (string, max 2048)
and <code>message</code> (string, max 1024). Optional <code>createdAt</code> and <code>expiresAt</code> are
strings of at most 128 characters. Only the elicitation id is trimmed;
other strings permit empty and arbitrary text. Omission and unknown nested
metadata are preserved. Malformed actions make provider records malformed;
existing arrays omit them while later valid records remain available.
Reading this metadata does not open a URL or change authentication state.
Provider auth records expose optional boolean <code>canLogout</code> metadata. True,
false and omission are preserved; omission does not advertise support.
Unknown auth and provider metadata is preserved. Non-boolean values make
the provider record malformed; existing forward-compatible arrays omit it
in reads and streams while later valid records remain available. Reading
this metadata does not log out or change authentication.
Provider records expose optional <code>nativeSessions</code> metadata. When present,
<code>canList</code>, <code>canLoad</code> and <code>canResume</code> are required booleans; <code>canDelete</code> is
optional. False and omission are preserved; omission does not advertise
support. Unknown nested and provider metadata is preserved. Malformed native
session metadata makes the provider record malformed; existing arrays omit
it in reads and streams while later valid records remain available. Reading
this metadata does not perform a native-session operation.
Provider records expose optional <code>supportedRuntimeModes</code> arrays using the
existing RuntimeMode literal set. Omission stays absent; empty arrays stay
empty. Known modes and unknown strings, including duplicates, retain order.
Malformed array entries are dropped. Non-array fields make a provider record
malformed; existing forward-compatible arrays omit it while later valid
records remain available. This metadata does not select a mode or change
runtime defaults or policy.
Provider records expose optional boolean <code>configurableProviders</code>: true
advertises that the provider accepts provider configuration. False and
omission are preserved; omission does not advertise support. Supplied
non-boolean values make the provider record malformed, and existing
forward-compatible arrays omit it in reads and streams. Reading this flag
does not add or call provider configuration operations.</p>
<p>Provider setup records expose optional <code>documentationUrl</code>: a trimmed nonempty
string of at most 2,048 characters. Setup and field omission stay absent.
Malformed provider records are omitted by existing forward-compatible arrays
in reads and streams; unknown setup metadata is preserved. Reading this
metadata does not fetch or open documentation.</p>
<p>Provider records expose optional <code>iconUrl</code>: a trimmed nonempty string of at
most 2,048 characters. Omission stays absent. Malformed provider records are
omitted by the existing forward-compatible arrays in config reads and streams.
Unknown provider metadata is preserved. This field does not fetch or render
an icon; consumers that display remote icons must validate the driver origin.
Published environment themes expose optional <code>canvas</code>: a seed color written
as #RGB or #RRGGBB, with either letter case preserved. Omission stays absent;
whitespace, other strings, null and non-string values fail decoding. Available
in configuration theme arrays and environmentThemesUpdated stream payloads.
Published themes also expose optional <code>accent</code> with the same #RGB/#RRGGBB
format, exact color and case preservation, omission and malformed-value rules
through configuration arrays and environmentThemesUpdated payloads.
Published themes expose optional <code>version</code>: the literal number 1. Omission
stays absent in configuration theme arrays and environmentThemesUpdated
stream payloads. This is theme-file metadata, not a server version check.
Published themes expose optional <code>colors</code>: a palette map whose keys match
/^[a-zA-Z][a-zA-Z0-9]{0,63}$/ and whose string values are trimmed, nonempty
and at most 64 characters after trimming. Empty maps are valid; omission stays
absent. Malformed maps fail decoding in config reads and snapshots; theme
streams report decode errors and continue. Values are not restricted to hex.
Published themes expose optional <code>variants</code> with independently optional <code>light</code>
and <code>dark</code> palette maps. Palette keys match /^[a-zA-Z][a-zA-Z0-9]{0,63}$/;
values are trimmed nonempty strings of at most 64 characters, including CSS
color forms beyond hex. Empty variants and empty palettes are valid. Omission
stays absent; malformed known palettes fail config decoding and produce
recoverable stream decode-errors. Unknown theme and variant metadata is preserved.
Reading these palette variants does not apply a theme.
Environment capabilities also include optional boolean <code>usageLimitSources</code>:
true advertises quota streaming from configured usage-limit sources. False
and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding.
Usage-limit source accounts expose optional <code>workspaceId</code>: the workspace the
quota belongs to, as a trimmed nonempty string without a format or length
restriction. They reach <code>watchConfig({ usageLimitSources: true })</code> updates and
configuration reads that carry <code>usageLimitSources</code>. Omission stays absent and
unknown account metadata is preserved. Malformed values invalidate their
account records; the existing compatible array decoder omits those accounts
and preserves later valid accounts, sources and stream chunks. Reading this
metadata does not select a workspace or change usage-limit polling.
Environment capabilities also include optional boolean <code>usagePriceOverrides</code>:
true advertises custom model rate persistence and application to usage summaries.
False and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This flag does not configure rates.
Environment capabilities also include optional boolean <code>usageModelAliases</code>:
true advertises model-name mapping through configured usage aliases. False
and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This flag does not configure aliases.
Environment capabilities also include optional boolean <code>threadPinning</code>:
true advertises support for pinning threads. False and omission are preserved;
omission does not advertise support. Available through environment reads,
configuration reads and configuration snapshots. Supplied non-boolean values
fail decoding. This metadata flag does not pin a thread.
Environment capabilities also include optional boolean <code>threadPinReorder</code>:
true advertises support for reordering pinned threads. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not reorder a thread.
Environment capabilities also include optional boolean <code>threadActiveReorder</code>:
true advertises persistence of manual Active thread order. False and omission
are preserved; omission does not advertise support. Available through
environment reads, configuration reads and configuration snapshots. Supplied
non-boolean values fail decoding. This metadata flag does not reorder a thread.
Environment capabilities also include optional boolean <code>threadAutoSettleOptOut</code>:
true advertises support for disabling auto-settle per thread. False and omission
are preserved; omission does not advertise support. Available through
environment reads, configuration reads and configuration snapshots. Supplied
non-boolean values fail decoding. This metadata flag does not change auto-settle.
Environment capabilities also include optional boolean <code>threadTitleRegeneration</code>:
true advertises support for regenerating thread titles through thread metadata
updates. False and omission are preserved; omission does not advertise support.
Available through environment reads, configuration reads and configuration
snapshots. Supplied non-boolean values fail decoding. This metadata flag does
not regenerate a title.
Environment capabilities also include optional boolean <code>threadPullRequestLinking</code>:
true advertises support for linking pull requests to threads. False and omission
are preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not link a pull request.
Environment capabilities also include optional boolean <code>threadPullRequests</code>:
true advertises support for thread pull requests. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding.
Environment capabilities also include optional boolean <code>pullRequestChecks</code>:
true advertises support for pull request checks. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not fetch or run checks.
Environment capabilities also include optional boolean <code>threadSnooze</code>:
true advertises support for snoozing threads. False and omission are preserved;
omission does not advertise support. Available through environment reads,
configuration reads and configuration snapshots. Supplied non-boolean values
fail decoding. This metadata flag does not snooze a thread.
Environment capabilities also include optional boolean <code>threadRestartContinuation</code>:
true advertises persistence of the opt-in for continuing interrupted threads
after restarts. False and omission are preserved; omission does not advertise
support. Available through environment reads, configuration reads and
configuration snapshots. Supplied non-boolean values fail decoding.
This metadata flag does not configure or trigger continuation.
Environment capabilities also include optional boolean <code>projectSettingsOverrides</code>:
true advertises support for resolving project settings overrides. False and
omission are preserved; omission does not advertise support. Available through
environment reads, configuration reads and configuration snapshots. Supplied
non-boolean values fail decoding. This metadata flag does not change settings.
Environment capabilities also include optional boolean <code>projectProviderInstanceOverrides</code>:
true advertises support for resolving a project&#39;s provider instance overrides.
False and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This metadata flag does not change
provider settings.
Environment capabilities also include optional boolean <code>projectCloneTracking</code>:
true advertises support for tracking project clones and streaming their progress.
False and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This metadata flag does not start or
track a clone.
Environment capabilities also include optional boolean <code>environmentIcon</code>:
true advertises support for a custom environment icon. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not select or change an icon.
Environment capabilities also include optional boolean <code>threadAutoSettlement</code>:
true advertises server evaluation of merge and inactivity settlement without a
client. False and omission are preserved; omission does not advertise support.
Available through environment reads, configuration reads and configuration
snapshots. Supplied non-boolean values fail decoding. This metadata flag does
not change settlement settings or settle a thread.
Environment capabilities also include optional boolean <code>requiredWorktreeBootstrap</code>:
true advertises support for required worktree bootstrap. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not enforce bootstrap or change
policy.
Environment capabilities also include optional boolean <code>commandOutputStreaming</code>:
true advertises support for streaming command output. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not subscribe to command output.
Environment capabilities also include optional boolean <code>ignoredFileListing</code>:
true advertises support for listing ignored files. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not list ignored files.
Provider <code>installedVersion</code> is an optional nullable trimmed nonempty string:
the installed CLI version for a local provider with a separate server.
Null means unknown; omission leaves legacy snapshots on <code>version</code>.
This metadata is available through configuration reads, provider lists and
configuration streams; it does not enforce a provider version policy.
Provider workspace snapshots expose optional <code>optionDescriptors</code> arrays using
the existing boolean/select descriptor union. Omission means no descriptor
snapshot was supplied; an empty array supplies no options. Unknown descriptor
types decode to <code>{ unknown: true, raw }</code>; malformed known types fail decoding.
Workspace <code>slashCommandsPending</code> is an optional boolean: true marks pending
slash-command discovery; false and omission are preserved without inference.
A pending snapshot can retain the previous slash commands.
Environment capabilities also include optional boolean <code>databaseStorage</code>:
true advertises streaming database size and reclaimable space. False and omission
are preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not read database storage.
Environment capabilities include optional boolean <code>storageCleanup</code>: true
advertises storage cleanup support. False and omission are preserved; omission
does not advertise support. Available through environment reads, configuration
reads and configuration snapshots. Supplied non-boolean values fail decoding.
This metadata flag does not perform storage cleanup.
Environment capabilities include optional boolean <code>storageCleanupRun</code>: true
advertises support for running storage cleanup. False and omission are preserved;
omission does not advertise support. Available through environment reads,
configuration reads and configuration snapshots. Supplied non-boolean values
fail decoding. This metadata flag does not run storage cleanup.
Environment capabilities also include optional boolean <code>otlpEndpointCheck</code>:
true advertises support for checking OTLP endpoints for telemetry export settings.
False and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This metadata flag does not check an endpoint.
Environment capabilities also include optional boolean <code>pullRequestStackActions</code>:
true advertises support for pull request stack actions. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not perform a pull request stack action.
Environment capabilities also include optional boolean <code>pullRequests</code>: true
advertises server pull request support. False and omission are preserved; omission
does not advertise support. Available through environment reads, configuration
reads and configuration snapshots. Supplied non-boolean values fail decoding.
This metadata flag performs no pull request operation.
Environment capabilities also include optional boolean <code>threadStop</code>:
true advertises support for the upstream thread-stop command. False and
omission are preserved; omission does not advertise support. Supplied
non-boolean values fail decoding. Available through environment reads,
configuration reads and configuration snapshots; unknown fields remain intact.
This metadata flag does not dispatch a command or change <code>threads.stop</code>.
Environment capabilities also include optional boolean <code>serverUpdateThreadContinuation</code>:
true advertises continuation of running provider turns after a server update.
False and omission are preserved; omission does not advertise support.
Supplied non-boolean values fail decoding. Unknown fields remain intact.
This metadata flag does not start an update, restart the server or continue a turn.</p>
<p>Environment capabilities also include optional <code>serverSelfUpdate</code>: <code>boot-service</code>,
<code>respawn</code> or <code>desktop-managed</code> identifies the advertised server update path.
Omission is preserved and advertises no update path. Unknown strings are preserved
for forward compatibility; supplied non-string values fail decoding. Available
through environment reads, configuration reads and configuration snapshots.
This metadata does not start an update or restart a server or desktop app.</p>
<p>Environment capabilities also include optional boolean <code>serverSelfUpdateProgress</code>:
true advertises streaming self-update progress before restart acknowledgement.
False and omission are preserved; omission does not advertise streaming support.
Available through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This metadata flag does not start
an update, subscribe to progress or restart the server.
Environment capabilities also include optional boolean <code>desktopAppUpdate</code>:
true advertises a desktop app update through the supervising desktop app.
False and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This metadata flag does not update
or restart the desktop app or server.
Environment capabilities also include optional boolean <code>agentActivityPublishing</code>:
true reports that agent activity publishing is enabled and relay link credentials
are configured. False and omission are preserved; older servers can omit this
field while still publishing. Available through environment reads, configuration
reads and configuration snapshots. Supplied non-boolean values fail decoding.
This metadata flag does not configure or publish agent activity.
<code>watchDatabaseStorage</code> follows <code>server.getDatabaseStorage</code>: each item is the
state database&#39;s <code>databaseBytes</code>, <code>reclaimableBytes</code>, <code>incrementalVacuumEnabled</code>
and <code>compactCommand</code>, or <code>null</code> until the server first reads the file. The
numbers are finite without an integer or sign bound and <code>compactCommand</code> is a
plain string; all four fields are required and unknown fields are preserved.
A malformed item is delivered as a decode error and later items continue.
Returning early or aborting the signal ends the subscription. Watching does not
reclaim space or run the compact command.</p>
<p>Environment capabilities also include optional booleans <code>sideChats</code>,
<code>threadForceStop</code>, <code>localServerStop</code> and <code>desktopAppChannelSwitch</code>. Omission is
preserved and advertises no support. The descriptor exposes optional
<code>databaseMigration</code>, the highest migration that the server database holds.
Configuration reads expose optional <code>secretProviderSettings</code> and <code>secretReferences</code>,
and <code>observability</code> exposes the optional source and variable of each OTLP endpoint.
A settings endpoint has a null variable. These flags and fields do not change a setting.</p>
<p>With <code>pastedSecretReferences</code>, <code>secrets.storePasted</code> can read a configured
secret provider once and write an owner-only file. Sending a reference needs
<code>orchestration:operate</code> and <code>providers:manage</code>.</p>
</dd>
<dt><a href="#VcsApi">VcsApi</a></dt>
<dd><p>Repository references, worktrees and status. A failed Git command rejects
with a <code>T3RpcError</code> whose <code>GitCommandError</code> record can carry optional
<code>reason</code>: a growing set of Git failure tags such as <code>branch_already_exists</code>
or <code>ref_not_found</code>. Omission means the server did not recognise the cause;
an unknown reason string is preserved.</p>
<p>With <code>reviewFileGroups</code>, call <code>review.getDiffPreview</code> with <code>files</code> and
<code>filesystem:read</code> to read patches for up to 32 files of one comparison.</p>
</dd>
<dt><a href="#ScheduledTasksApi">ScheduledTasksApi</a></dt>
<dd><p>Scheduled tasks: interval, fixed-time, one-time and webhook triggers that
start agent runs. A one-time trigger needs the <code>oneTimeSchedules</code> capability.
Reading needs orchestration:read; the server removes webhook endpoints
from a reader&#39;s results. Mutations, webhook endpoints and delivery records
need orchestration:operate. Signing secrets are write-only.</p>
</dd>
<dt><a href="#TerminalApi">TerminalApi</a></dt>
<dd><p>Server terminal operations and event streams.
<code>attach</code> accepts optional boolean <code>resume</code>. With <code>resume: true</code>, resubscriptions
preserve closed, exited and evicted terminals instead of restarting them,
even when <code>restartIfNotRunning: true</code>. Unknown terminal IDs can recover when
<code>cwd</code> is supplied, including after a server restart. Omission and <code>false</code>
retain ordinary attach behavior; unknown IDs without <code>cwd</code> fail lookup.</p>
</dd>
<dt><a href="#DiagnosticsApi">DiagnosticsApi</a></dt>
<dd><p>Read-only views of the server&#39;s own health: trace summaries, its backend processes,
host resources, resource history and the latest storage cleanup report. None of
these signal a process, run a cleanup or restart the resource monitor; those stay
on <code>client.rpc</code>. Trace causes, log messages and command lines are text that other
programs wrote, and can hold host paths.</p>
</dd>
<dt><a href="#LocalServersApi">LocalServersApi</a></dt>
<dd><p>The local servers that the server&#39;s preview discovery finds on its host: listeners
that it attributes to a thread terminal (<code>terminal</code>) or to the agent of a thread
(<code>agent</code>), of every thread, plus each configured URL that answers as a web server,
which can have no owner. Process names are text that other programs chose.</p>
</dd>
<dt><a href="#PeerLinksApi">PeerLinksApi</a></dt>
<dd><p>Links from this environment to other T3 Code environments (peers), so that
its agents can work there. <code>capabilities.peerLinks</code> advertises them. A
refusal rejects with a <code>T3RpcError</code> whose <code>PeerLinkError</code> record has a
<code>reason</code> such as <code>disabled</code>, <code>pairing_rejected</code>, <code>self</code> or <code>unreachable</code>.
Stock 0.1.16 enables linking by default. A managed policy can prevent links
from being made or used. Stock 0.1.15 needed <code>linkedEnvironmentsEnabled</code>
on both servers.</p>
</dd>
<dt><a href="#GuestSharesApi">GuestSharesApi</a></dt>
<dd><p>Guest links to a thread: one unauthenticated browser watches the thread over
T3 Connect and proposes messages that the owner sends or dismisses. The thread
record&#39;s <code>guestShare</code> holds the share, and a shell row&#39;s
<code>pendingGuestMessageCount</code> counts the waiting messages. The server setting
<code>guestSharingEnabled</code> is off by default. Off, <code>create</code> rejects with <code>disabled</code>
and existing links pause.</p>
</dd>
<dt><a href="#CommandDispatcher">CommandDispatcher</a></dt>
<dd><p>Validated orchestration dispatch and bookkeeping ids.</p>
</dd>
<dt><a href="#RpcClient">RpcClient</a></dt>
<dd><p>Typed RPC calls and streams with scope checks.</p>
</dd>
<dt><a href="#ProfileManager">ProfileManager</a></dt>
<dd><p>Named server configuration shared by command-line and MCP consumers.
Config and credential I/O rejects with T3StorageError (code: storage);
transport failures retain connection and rejected credentials retain auth_invalid.</p>
</dd>
</dl>

## Members

<dl>
<dt><a href="#messageId">messageId</a></dt>
<dd><p>The message the snippet is from. Older servers omit it.</p>
</dd>
<dt><a href="#runId">runId</a></dt>
<dd><p>The run that ignored Stop; the server refuses once a newer run has started.</p>
</dd>
<dt><a href="#threadId">threadId</a></dt>
<dd><p>The thread runs go to. A new task with no thread starts a new thread per
run. On an existing task, null or omitted keeps a stored one-thread mode and
its thread; set <code>threadMode: &quot;new_thread&quot;</code> to leave it.</p>
</dd>
</dl>

## Constants

<dl>
<dt><a href="#SPEECH_STREAM_PATH">SPEECH_STREAM_PATH</a></dt>
<dd><p>The socket path.</p>
</dd>
<dt><a href="#SPEECH_STREAM_MAX_CHUNK_BYTES">SPEECH_STREAM_MAX_CHUNK_BYTES</a></dt>
<dd><p>The largest binary audio message the server reads: one second of 16 kHz mono Float32 PCM.</p>
</dd>
<dt><a href="#SpeechAudioEncoding">SpeechAudioEncoding</a></dt>
<dd><p>Audio sample formats for the live voice socket.</p>
</dd>
<dt><a href="#SpeechStreamText">SpeechStreamText</a></dt>
<dd><p>The text so far: <code>committed</code> does not change again, <code>tentative</code> can.</p>
</dd>
<dt><a href="#SpeechStreamEvent">SpeechStreamEvent</a></dt>
<dd><p>A text message that the server sends. <code>ready</code> answers <code>start</code>, <code>update</code> answers each audio
message, <code>finished</code> answers <code>finish</code>, and <code>error</code> comes before the server closes with 1008.</p>
</dd>
<dt><a href="#httpRoutes">httpRoutes</a></dt>
<dd><p>Every HTTP route of the target build that has an entry, by upstream group and endpoint name.</p>
</dd>
<dt><a href="#SPEECH_MAX_OPTIONS_BYTES">SPEECH_MAX_OPTIONS_BYTES</a></dt>
<dd><p>The stock limit in bytes for HTTP options JSON or a speech stream start frame.</p>
</dd>
<dt><a href="#DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS">DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS</a></dt>
<dd><p>The default recognition preferences, as upstream&#39;s clients send them.</p>
</dd>
<dt><a href="#THREAD_SEARCH_MAX_LIMIT">THREAD_SEARCH_MAX_LIMIT</a></dt>
<dd><p>The server&#39;s default and maximum <code>orchestration.searchThreads</code> limit.</p>
</dd>
<dt><a href="#AuthEnvironmentScope">AuthEnvironmentScope</a></dt>
<dd><p>Strict: validates the scopes a caller asks for.</p>
</dd>
<dt><a href="#AuthLegacyScopes">AuthLegacyScopes</a></dt>
<dd><p>The scopes clients released before granular permissions knew. Servers
report <code>scopes</code> filtered to these and the full grant as <code>permissions</code>.</p>
</dd>
<dt><a href="#AuthWebSocketTicketUse">AuthWebSocketTicketUse</a></dt>
<dd><p>A ticket minted for one use is refused on the other route.</p>
</dd>
<dt><a href="#AuthBrowserSessionResult">AuthBrowserSessionResult</a></dt>
<dd><p>The session token itself is only in the response&#39;s HttpOnly cookie.</p>
</dd>
<dt><a href="#DpopPrivateJwk">DpopPrivateJwk</a></dt>
<dd><p>The P-256 key that a proof-bound session signs with. <code>d</code> is the private part.</p>
</dd>
<dt><a href="#TARGET_T3_CODE_VERSION">TARGET_T3_CODE_VERSION</a></dt>
<dd><p>T3 Code release targeted by this library, independent of the library version.</p>
</dd>
<dt><a href="#AuthReviewWriteScope">AuthReviewWriteScope</a></dt>
<dd><p>Retained for decoding existing credentials; grants no current RPC access.</p>
</dd>
<dt><a href="#SecretRef">SecretRef</a></dt>
<dd><p>A one-use handle to a secret the user entered for an agent; the agent never sees the value.</p>
</dd>
<dt><a href="#threadId">threadId</a></dt>
<dd><p>Brand a trusted string without validation. Use for ids this process generated or already decoded.</p>
</dd>
<dt><a href="#HomeWidget">HomeWidget</a></dt>
<dd><p>A Home Screen widget and, when known, the thread that last authored it.</p>
</dd>
<dt><a href="#HomeWidgetApplyEditsInput">HomeWidgetApplyEditsInput</a></dt>
<dd><p>Absolute checkbox and counter values. Stock skips a tap whose position and text no longer match.</p>
</dd>
<dt><a href="#ORCHESTRATION_PROTOCOL_VERSION">ORCHESTRATION_PROTOCOL_VERSION</a></dt>
<dd><p>The orchestration wire protocol this client speaks; the server refuses others.</p>
</dd>
<dt><a href="#ORCHESTRATION_PROTOCOL_QUERY_PARAM">ORCHESTRATION_PROTOCOL_QUERY_PARAM</a></dt>
<dd><p>Query parameter on the <code>/ws</code> upgrade that names the protocol.</p>
</dd>
<dt><a href="#ORCHESTRATION_PROTOCOL_HEADER">ORCHESTRATION_PROTOCOL_HEADER</a></dt>
<dd><p>Header on orchestration HTTP routes that names the protocol.</p>
</dd>
<dt><a href="#CLIENT_CAPABILITIES_QUERY_PARAM">CLIENT_CAPABILITIES_QUERY_PARAM</a></dt>
<dd><p>Query parameter on the <code>/ws</code> upgrade that lists the wire shapes a client understands, comma-separated.</p>
</dd>
<dt><a href="#SETTINGS_SECRET_REFERENCES_CAPABILITY">SETTINGS_SECRET_REFERENCES_CAPABILITY</a></dt>
<dd><p>Secret settings fields may hold a secret provider reference in place of a
string. A client that omits it sees a reference as a saved, redacted secret.</p>
</dd>
<dt><a href="#HTTP_USAGE_LIMIT_SOURCES_CAPABILITY">HTTP_USAGE_LIMIT_SOURCES_CAPABILITY</a></dt>
<dd><p>Usage limit sources may be of kind <code>http</code>, not only <code>cliproxy</code>; without it they are left out.</p>
</dd>
<dt><a href="#OrchestrationV2ThreadBoundedSnapshot">OrchestrationV2ThreadBoundedSnapshot</a></dt>
<dd><p>A bounded cold open: full control-plane arrays with a recent window of timeline rows.</p>
</dd>
<dt><a href="#OrchestrationV2ThreadHistoryPage">OrchestrationV2ThreadHistoryPage</a></dt>
<dd><p>An older timeline page for progressive history. Rows are chronological.</p>
</dd>
<dt><a href="#OrchestrationV2ThreadTranscript">OrchestrationV2ThreadTranscript</a></dt>
<dd><p>The thread&#39;s visible timeline in one read, for handing a conversation to another reader.</p>
</dd>
<dt><a href="#McpGatewayServersInput">McpGatewayServersInput</a></dt>
<dd><p>With a project id, reads that project&#39;s own servers.</p>
</dd>
<dt><a href="#McpGatewayServers">McpGatewayServers</a></dt>
<dd><p>A scoped response echoes the project id. Older servers may return the environment&#39;s servers.</p>
</dd>
<dt><a href="#IssueSummariesInput">IssueSummariesInput</a></dt>
<dd><p>One bounded batch of issue keys from the same tracker project. Unresolved keys are omitted.</p>
</dd>
<dt><a href="#IssueSummary">IssueSummary</a></dt>
<dd><p>One row of a listing. Carries everything a list needs and nothing a detail needs.</p>
</dd>
<dt><a href="#OrchestrationV2PendingBackgroundTask">OrchestrationV2PendingBackgroundTask</a></dt>
<dd><p>Provider-owned background work that can outlive the root turn. A kind this
build does not know, or none, loads as <code>background_task</code>, as upstream does.</p>
</dd>
<dt><a href="#OrchestrationV2ProviderTurnTokenUsage">OrchestrationV2ProviderTurnTokenUsage</a></dt>
<dd><p>Live context usage reported by the provider mid-turn.</p>
</dd>
<dt><a href="#OrchestrationV2RuntimeRequest">OrchestrationV2RuntimeRequest</a></dt>
<dd><p>An approval, question, or other request the provider raised and how it was answered.</p>
</dd>
<dt><a href="#TurnTokenUsage">TurnTokenUsage</a></dt>
<dd><p>Normalized main-agent usage for one turn. <code>complete</code> means the provider
supplied full input and output totals; <code>partial</code> means every included
count is valid but the full total is not known.</p>
</dd>
<dt><a href="#OrchestrationV2TurnItem">OrchestrationV2TurnItem</a></dt>
<dd><p>A turn item of any type, including a type this build does not know.</p>
</dd>
<dt><a href="#OrchestrationProjectShell">OrchestrationProjectShell</a></dt>
<dd><p>Project summary shared by the shell and the application project APIs.</p>
</dd>
<dt><a href="#OrchestrationV2OlderSettledThreads">OrchestrationV2OlderSettledThreads</a></dt>
<dd><p>Snapshots that leave out older settled threads name the cut and count them per project.
<code>asOfSequence</code> is the snapshot&#39;s own sequence: the counts are exact until a later change.</p>
</dd>
<dt><a href="#OrchestrationV2ThreadFamily">OrchestrationV2ThreadFamily</a></dt>
<dd><p>The active threads that share the requested thread&#39;s <code>lineage.rootThreadId</code>, in any run state.
An unknown thread has an empty family; a deleted one still names its root.</p>
</dd>
<dt><a href="#OrchestrationV2OlderSettledCursor">OrchestrationV2OlderSettledCursor</a></dt>
<dd><p>Where a page of older settled threads starts: below this settle time, then after this id.</p>
</dd>
<dt><a href="#OrchestrationV2OlderSettledThreadsPage">OrchestrationV2OlderSettledThreadsPage</a></dt>
<dd><p>Older settled threads below the cursor, newest settle first. A <code>limit: 0</code> read fills <code>counts</code>
instead, per project. A cursor without an id is strict.</p>
</dd>
<dt><a href="#OrchestrationV2ShellHttpSnapshot">OrchestrationV2ShellHttpSnapshot</a></dt>
<dd><p>The HTTP shell snapshot. <code>projectIdentities</code> names the projects&#39; repository identities; send it
back as <code>knownProjectIdentities</code> when subscribing from this snapshot&#39;s cursor.</p>
</dd>
<dt><a href="#OrchestrationV2ShellResumable">OrchestrationV2ShellResumable</a></dt>
<dd><p>The answer to <code>resumeFrom</code> when the socket can replay from that cursor: keep the rows held and
subscribe from the cursor.</p>
</dd>
<dt><a href="#OrchestrationV2ShellResumeAnswer">OrchestrationV2ShellResumeAnswer</a></dt>
<dd><p>A snapshot, or <code>resumable</code> when the server can replay from the cursor the client holds.</p>
</dd>
<dt><a href="#ProjectMutation">ProjectMutation</a></dt>
<dd><p>What <code>projects.mutate</code> and <code>POST /api/projects/mutate</code> accept.</p>
</dd>
<dt><a href="#ModelSelection">ModelSelection</a></dt>
<dd><p>The historical <code>{ provider, model }</code> shape still decodes; <code>instanceId</code> is the routing key.</p>
</dd>
<dt><a href="#ProviderUserInputAnswer">ProviderUserInputAnswer</a></dt>
<dd><p>One question&#39;s answer: any JSON value, as the contracts allow. The provider
adapters act on a single choice (a string), several choices (a string
array), or Codex&#39;s <code>{ answers: string[] }</code>.</p>
</dd>
<dt><a href="#ScheduledTaskWebhookEndpoint">ScheduledTaskWebhookEndpoint</a></dt>
<dd><p>A webhook task&#39;s endpoint. <code>path</code> carries the URL token and is relative to
the environment; <code>url</code> is the T3 Connect relay URL, null without one. The
server removes the whole endpoint for a caller without orchestration:operate.</p>
</dd>
<dt><a href="#ScheduledTaskWebhookDeliveryOutcome">ScheduledTaskWebhookDeliveryOutcome</a></dt>
<dd><p>What happened to one webhook request. The set grows; newer outcomes stay strings.</p>
</dd>
<dt><a href="#ScheduledTaskWebhookDelivery">ScheduledTaskWebhookDelivery</a></dt>
<dd><p>One recorded request with its query, headers, (possibly truncated) body and rendered prompt.</p>
</dd>
<dt><a href="#ScheduledTaskWebhookDedupe">ScheduledTaskWebhookDedupe</a></dt>
<dd><p>Replay key (kept 7 days), coalesce key and coalesce window in seconds (server default 120).</p>
</dd>
<dt><a href="#ScheduledTaskWebhookFilter">ScheduledTaskWebhookFilter</a></dt>
<dd><p>A filter as sent. Every filter must match for a request to run the task.</p>
</dd>
<dt><a href="#ScheduledTaskWebhookFilterRecord">ScheduledTaskWebhookFilterRecord</a></dt>
<dd><p>A stored filter; a newer operator decodes as <code>{ unknown: true, raw }</code>.</p>
</dd>
<dt><a href="#ScheduledTaskWebhookSignature">ScheduledTaskWebhookSignature</a></dt>
<dd><p>Stored HMAC-SHA256 check over the raw request body. The secret is never returned.</p>
</dd>
<dt><a href="#ScheduledTaskWebhookSignatureInput">ScheduledTaskWebhookSignatureInput</a></dt>
<dd><p>Signature check as sent. Omit <code>secret</code> and <code>secretRef</code> to keep the stored
secret; <code>secretRef</code> is consumed by the save that uses it.</p>
</dd>
<dt><a href="#ScheduledTaskSchedule">ScheduledTaskSchedule</a></dt>
<dd><p>A stored trigger. Sub-minute legacy intervals still decode so they can be
listed, disabled, edited or deleted. A newer trigger type decodes as
<code>{ unknown: true, raw }</code>.</p>
</dd>
<dt><a href="#ScheduledTaskUpsertSchedule">ScheduledTaskUpsertSchedule</a></dt>
<dd><p>A writable trigger; intervals are at least one minute.</p>
</dd>
<dt><a href="#UsageDay">UsageDay</a></dt>
<dd><p>Calendar day as <code>YYYY-MM-DD</code>.</p>
</dd>
<dt><a href="#UsageTokenTotals">UsageTokenTotals</a></dt>
<dd><p>Cached and cache-creation input tokens are disjoint from uncached input
tokens. <code>reasoningTokens</code> is a subset of <code>outputTokens</code>; never add it on top.</p>
</dd>
<dt><a href="#ServerProviderDelta">ServerProviderDelta</a></dt>
<dd><p>A provider whose lists are absent when they equal the reader&#39;s. No defaults fill them.</p>
</dd>
<dt><a href="#RpcErrorRecord">RpcErrorRecord</a></dt>
<dd><p>Every tagged failure a registered RPC method declares. A failure with an
unrecognised <code>_tag</code> decodes as <code>{ unknown: true, raw }</code>. Use
<code>decodeRpcErrorRecord</code> to decode without ever failing.</p>
</dd>
</dl>

## Functions

<dl>
<dt><a href="#isT3Error">isT3Error()</a></dt>
<dd><p>Test whether a value belongs to the library error hierarchy.</p>
<pre><code class="language-ts">export function isT3Error(value: unknown): value is T3Error;
</code></pre>
</dd>
<dt><a href="#memoryCredentialStore">memoryCredentialStore()</a></dt>
<dd><p>Create an isolated in-memory credential store.</p>
<pre><code class="language-ts">export function memoryCredentialStore(initial: StoredCredentials = {}): CredentialStore;
</code></pre>
</dd>
<dt><a href="#fileCredentialStore">fileCredentialStore()</a></dt>
<dd><p>Create an atomic JSON credential store with 0600 files; the parent directory must exist.</p>
<pre><code class="language-ts">export function fileCredentialStore(path: string): CredentialStore;
</code></pre>
</dd>
<dt><a href="#vaultCredentialSource">vaultCredentialSource()</a></dt>
<dd><p>Store profile credentials in OpenBao or Vault KV v2, including proof-bound keys.</p>
<pre><code class="language-ts">export function vaultCredentialSource(options: VaultCredentialSourceOptions): CredentialSource;
</code></pre>
</dd>
<dt><a href="#normalizeVaultAddress">normalizeVaultAddress()</a></dt>
<dd><p>Canonicalize an HTTPS origin and optional base path, or resolve a Unix socket path.</p>
<pre><code class="language-ts">export function normalizeVaultAddress(address: string, directory = process.cwd()): string;
</code></pre>
</dd>
<dt><a href="#generateDpopKey">generateDpopKey()</a></dt>
<dd><p>Generate a P-256 key. The caller owns it until a token exchange stores it.</p>
<pre><code class="language-ts">export function generateDpopKey(): DpopPrivateJwk;
</code></pre>
</dd>
<dt><a href="#createDpopProof">createDpopProof()</a></dt>
<dd><p>Sign a proof for one request. A socket URL is named as the HTTP request the server sees.</p>
<pre><code class="language-ts">export function createDpopProof(input: DpopProofInput): string;
</code></pre>
</dd>
<dt><a href="#currentDesktopBootstrapToken">currentDesktopBootstrapToken()</a></dt>
<dd><p>The token of the current window. The server also accepts the windows on each side.</p>
<pre><code class="language-ts">export function currentDesktopBootstrapToken(secret: string, nowMs: number = Date.now()): string;
</code></pre>
</dd>
<dt><a href="#assetUrlParams">assetUrlParams()</a></dt>
<dd><p>The <code>assets.read</code> params of a <code>relativeUrl</code> from <code>assets.createUrl</code>.</p>
<pre><code class="language-ts">export function assetUrlParams(relativeUrl: string): { token: string; path: string };
</code></pre>
</dd>
<dt><a href="#attachmentUploadUrlParams">attachmentUploadUrlParams()</a></dt>
<dd><p>The <code>attachments.upload</code> params of a <code>relativeUrl</code> from <code>attachments.createUploadUrl</code>.</p>
<pre><code class="language-ts">export function attachmentUploadUrlParams(relativeUrl: string): { token: string };
</code></pre>
</dd>
<dt><a href="#webhookUrlParams">webhookUrlParams()</a></dt>
<dd><p>The route params of a webhook endpoint&#39;s <code>path</code>, from <code>scheduledTasks.webhookEndpoint</code>.</p>
<pre><code class="language-ts">export function webhookUrlParams(path: string): { hookId: string; token: string };
</code></pre>
</dd>
<dt><a href="#encodeSpeechPcmRequest">encodeSpeechPcmRequest()</a></dt>
<dd><p>Frames audio and recognition options for <code>voice.transcribe</code> or <code>voice.transcribeCloud</code>.
Send <code>{ m4a }</code> to the local route when <code>voiceM4a</code> is <code>decode</code>, or to the cloud route when
it is <code>passthrough</code> or <code>decode</code>. M4A bytes are passed through to the server. Raises
<code>T3PreconditionError</code> for missing audio, incomplete PCM samples, or invalid or oversized options.</p>
<pre><code class="language-ts">export function encodeSpeechPcmRequest(
  upload: SpeechUpload,
  options: SpeechTranscriptionOptions = DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS,
): Uint8Array&lt;ArrayBuffer&gt;;
</code></pre>
</dd>
<dt><a href="#watchAccess">watchAccess()</a></dt>
<dd><p>Watch changes to access grants and authenticated clients.</p>
<pre><code class="language-ts">export function watchAccess(
  rpc: RpcClient&lt;RpcMethods&gt;,
  options?: { readonly signal?: AbortSignal },
): AsyncIterable&lt;DecodedStreamItem&lt;AuthAccessStreamEvent&gt;&gt;;
</code></pre>
</dd>
<dt><a href="#latestDiffTurnCount">latestDiffTurnCount()</a></dt>
<dd><p>The turn count of the latest completed run with a ready app checkpoint, or 0 if none qualifies.
With tracked repository scopes, a completed run with a missing app checkpoint also counts.</p>
<pre><code class="language-ts">export function latestDiffTurnCount(
  projection: Pick&lt;OrchestrationV2ThreadProjection, &quot;runs&quot; | &quot;checkpoints&quot;&gt; &amp;
    Partial&lt;Pick&lt;OrchestrationV2ThreadProjection, &quot;checkpointScopes&quot;&gt;&gt;,
): number;
</code></pre>
</dd>
<dt><a href="#applyThreadEvent">applyThreadEvent()</a></dt>
<dd><p>Applies one event to the projection. Events for other threads and unknown events leave it unchanged.</p>
<pre><code class="language-ts">export function applyThreadEvent(
  projection: Projection,
  event: OrchestrationV2DomainEvent,
): Projection;
</code></pre>
</dd>
<dt><a href="#pendingRequests">pendingRequests()</a></dt>
<dd><p>Requests the provider raised that nobody has answered, oldest first.</p>
<pre><code class="language-ts">export function pendingRequests(
  projection: Pick&lt;OrchestrationV2ThreadProjection, &quot;runtimeRequests&quot; | &quot;turnItems&quot;&gt;,
): PendingRequest[];
</code></pre>
</dd>
<dt><a href="#runOutcome">runOutcome()</a></dt>
<dd><p>The outcome of a settled run; <code>undefined</code> while the run is not terminal.</p>
<pre><code class="language-ts">export function runOutcome(
  projection: OrchestrationV2ThreadProjection,
  run: OrchestrationV2Run,
): TurnOutcome | undefined;
</code></pre>
</dd>
<dt><a href="#assistantMessageForRun">assistantMessageForRun()</a></dt>
<dd><p>The last assistant message of a run; a finished message is preferred over a streaming one.</p>
<pre><code class="language-ts">export function assistantMessageForRun(
  projection: Pick&lt;OrchestrationV2ThreadProjection, &quot;messages&quot;&gt;,
  runId: RunId,
): OrchestrationV2ConversationMessage | undefined;
</code></pre>
</dd>
<dt><a href="#activeRun">activeRun()</a></dt>
<dd><p>The run an interrupt targets: the highest-ordinal run that is preparing,
starting, running, or waiting. A queued run has not started, so it is not
the active run.</p>
<pre><code class="language-ts">export function activeRun(
  projection: Pick&lt;OrchestrationV2ThreadProjection, &quot;runs&quot;&gt;,
): OrchestrationV2Run | undefined;
</code></pre>
</dd>
<dt><a href="#threadPhase">threadPhase()</a></dt>
<dd><p>Pure classification of a shell thread.</p>
<pre><code class="language-ts">export function threadPhase(shell: OrchestrationV2ThreadShell): ThreadPhase;
</code></pre>
</dd>
<dt><a href="#watchThread">watchThread()</a></dt>
<dd><p>Watch a thread with replay, reconnection and derived run events.</p>
<pre><code class="language-ts">export function watchThread(
  rpc: ThreadWatchRpc,
  threadId: ThreadId,
  options: ThreadWatchOptions = {},
): AsyncIterable&lt;ThreadWatchItem&gt;;
</code></pre>
</dd>
<dt><a href="#grantedScopes">grantedScopes()</a></dt>
<dd><p>Read granular permissions when present, otherwise the legacy scopes.</p>
<pre><code class="language-ts">export function grantedScopes(response: {
  readonly scopes?: readonly AuthGrantedScope[] | undefined;
  readonly permissions?: readonly AuthGrantedScope[] | undefined;
}): AuthGrantedScope[];
</code></pre>
</dd>
<dt><a href="#consoleLogger">consoleLogger()</a></dt>
<dd><p>Create a logger that writes prefixed messages to the Node console.</p>
<pre><code class="language-ts">export function consoleLogger(prefix = &quot;t3code-client&quot;): Logger;
</code></pre>
</dd>
<dt><a href="#mcpClientScopes">mcpClientScopes()</a></dt>
<dd><p>The scopes an MCP client at <code>access</code> holds, as <code>mcpClientScopes</code> in upstream <code>auth.ts</code>.</p>
<pre><code class="language-ts">export function mcpClientScopes(access: AuthMcpClientAccess): readonly AuthEnvironmentScope[];
</code></pre>
</dd>
<dt><a href="#hasScope">hasScope()</a></dt>
<dd><p><code>granted</code> is what the server reported and may hold scopes this client does not know.</p>
<pre><code class="language-ts">export function hasScope(
  granted: readonly AuthGrantedScope[] | undefined,
  required: AuthEnvironmentScope,
): boolean;
</code></pre>
</dd>
<dt><a href="#ensureScopes">ensureScopes()</a></dt>
<dd><p>Require every named scope; throw T3AuthError for the first missing scope.</p>
<pre><code class="language-ts">export function ensureScopes(
  granted: readonly AuthGrantedScope[] | undefined,
  required: readonly AuthEnvironmentScope[],
  context = &quot;operation&quot;,
): void;
</code></pre>
</dd>
<dt><a href="#isRunTerminalStatus">isRunTerminalStatus()</a></dt>
<dd><p>Narrow a run status to a terminal status.</p>
<pre><code class="language-ts">export function isRunTerminalStatus(status: string): status is OrchestrationV2RunTerminalStatus;
</code></pre>
</dd>
<dt><a href="#isRunActiveStatus">isRunActiveStatus()</a></dt>
<dd><p>Queued runs wait their turn; preparing, starting, running, and waiting runs hold the thread.</p>
<pre><code class="language-ts">export function isRunActiveStatus(status: string): boolean;
</code></pre>
</dd>
<dt><a href="#isTurnItemOfType">isTurnItemOfType()</a></dt>
<dd><p>Narrow a known timeline item to the requested item type.</p>
<pre><code class="language-ts">export function isTurnItemOfType&lt;const T extends OrchestrationV2TurnItemType&gt;(
  item: OrchestrationV2TurnItem,
  type: T,
): item is OrchestrationV2TurnItemOfType&lt;T&gt;;
</code></pre>
</dd>
<dt><a href="#applyServerProviderDeltas">applyServerProviderDeltas()</a></dt>
<dd><p>Rebuilds the provider list from the one held and the deltas received. A provider whose list
the reader never held cannot be rebuilt and is left out, as upstream drops it.</p>
<pre><code class="language-ts">export function applyServerProviderDeltas(
  previous: readonly ServerProvider[],
  deltas: readonly ServerProviderDelta[],
): ServerProvider[];
</code></pre>
</dd>
<dt><a href="#isRpcErrorOfTag">isRpcErrorOfTag()</a></dt>
<dd><p>Narrow a decoded RPC failure to a recognized tagged error.</p>
<pre><code class="language-ts">export function isRpcErrorOfTag&lt;const Tag extends RpcErrorTag&gt;(
  record: RpcErrorRecord,
  tag: Tag,
): record is RpcErrorOfTag&lt;Tag&gt;;
</code></pre>
</dd>
</dl>

<a name="T3Client"></a>

## T3Client

Client composition root for HTTP, auth, RPC and server facades.

**Kind**: global class

- [T3Client](#T3Client)
  - _instance_
    - [.requests](#T3Client+requests)
    - [.openPreviewViewer()](#T3Client+openPreviewViewer)
    - [.openPreviewTunnel()](#T3Client+openPreviewTunnel)
    - [.openSpeechStream()](#T3Client+openSpeechStream)
    - [.connect()](#T3Client+connect)
    - [.close()](#T3Client+close)
  - _static_
    - [.create()](#T3Client.create)

<a name="T3Client+requests"></a>

### t3Client.requests

Pending approvals and questions across every thread, read-only.

**Kind**: instance property of [<code>T3Client</code>](#T3Client)  
<a name="T3Client+openPreviewViewer"></a>

### t3Client.openPreviewViewer()

Attach to a tab that runs in the server's browser, with a new ticket for the
`media` use. Each viewer is its own socket, and `close()` of this client does not
end it. Start with `paused: true` to defer image frames, and send `resume` or `pause`
on the viewer to change frame delivery. The server opens the socket once it has attached the viewer. On T3 Code 0.1.9 a
viewer opened while a new tab loads its first page can fail to open, and later viewers of
that tab wait behind it: open one after `preview.list` reports the tab's `navStatus` as
`Success`, and pass a `signal` to give up on one that does not open.

```ts
async openPreviewViewer(
    target: PreviewViewerTarget,
    signal?: AbortSignal,
  ): Promise<PreviewViewer>;
```

**Kind**: instance method of [<code>T3Client</code>](#T3Client)  
<a name="T3Client+openPreviewTunnel"></a>

### t3Client.openPreviewTunnel()

Open a preview port on the environment's loopback interface. Sends and receives binary
chunks with a fresh media ticket and requires terminal:operate. Close the tunnel when done.

```ts
async openPreviewTunnel(port: number, signal?: AbortSignal): Promise<PreviewTunnel>;
```

**Kind**: instance method of [<code>T3Client</code>](#T3Client)  
<a name="T3Client+openSpeechStream"></a>

### t3Client.openSpeechStream()

Start one live transcription on `/ws/voice`, with a new ticket for the `media` use and
`orchestration:operate`. Each stream is its own socket, and `close()` of this client does
not end it. Choose `audioEncoding: "pcm16"` when voice status reports `supportsStreamPcm16`.
Set `partialText: false` to receive chunk acknowledgements with null text.

```ts
async openSpeechStream(
    options: SpeechStreamOptions = DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS,
    signal?: AbortSignal,
  ): Promise<SpeechStream>;
```

**Kind**: instance method of [<code>T3Client</code>](#T3Client)  
<a name="T3Client+connect"></a>

### t3Client.connect()

Optional eager connect; every RPC connects on demand otherwise.

```ts
connect(signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>T3Client</code>](#T3Client)  
<a name="T3Client+close"></a>

### t3Client.close()

Stops reconnecting, fails everything in flight, and closes the socket.

```ts
close(): Promise<void>;
```

**Kind**: instance method of [<code>T3Client</code>](#T3Client)  
<a name="T3Client.create"></a>

### T3Client.create()

Compose a client with lazy connections and the selected credential store.

```ts
static create(options: T3ClientOptions): T3Client;
```

**Kind**: static method of [<code>T3Client</code>](#T3Client)  
<a name="T3Error"></a>

## T3Error

Base class for library failures with stable error codes.

**Kind**: global class  
<a name="T3StorageError"></a>

## T3StorageError

Local profile configuration or credential backend I/O failed.

**Kind**: global class  
<a name="T3HttpError"></a>

## T3HttpError

A non-2xx HTTP response. When the server sends a `Retry-After` header,
`retryAfter` holds its original value as seconds or an HTTP date.

**Kind**: global class  
<a name="T3AuthError"></a>

## T3AuthError

401 (auth_invalid) or 403 (insufficient_scope), from HTTP or detected locally.

**Kind**: global class  
<a name="T3AuthError.insufficientScope"></a>

### T3AuthError.insufficientScope()

A scope check that failed before any request was sent.

```ts
static insufficientScope(requiredScope: string, context: string): T3AuthError;
```

**Kind**: static method of [<code>T3AuthError</code>](#T3AuthError)  
<a name="T3NotFoundError"></a>

## T3NotFoundError

A missing resource from HTTP or exact local profile resolution; `reason` names what was missing.

**Kind**: global class  
<a name="T3RpcError"></a>

## T3RpcError

The server answered an RPC with a tagged failure (`Exit` → `Fail`).

**Kind**: global class

- [T3RpcError](#T3RpcError)
  - [.tag](#T3RpcError+tag)
  - [.detail](#T3RpcError+detail)
  - [.record](#T3RpcError+record)
  - [.is()](#T3RpcError+is)

<a name="T3RpcError+tag"></a>

### t3RpcError.tag

The server error's `_tag`, for example `OrchestrationDispatchCommandError`.

**Kind**: instance property of [<code>T3RpcError</code>](#T3RpcError)  
<a name="T3RpcError+detail"></a>

### t3RpcError.detail

The whole error record as received, with credential-shaped values redacted.

**Kind**: instance property of [<code>T3RpcError</code>](#T3RpcError)  
<a name="T3RpcError+record"></a>

### t3RpcError.record

The error record decoded against the method's declared error schemas.
`{ unknown: true, raw }` when the tag is not recognised or its fields do
not match. Narrow it with `is`.

**Kind**: instance property of [<code>T3RpcError</code>](#T3RpcError)  
<a name="T3RpcError+is"></a>

### t3RpcError.is()

`true` when the failure is a recognised `tag` whose fields matched its schema.

```ts
is<const Tag extends RpcErrorTag>(
    tag: Tag,
  ): this is T3RpcError & { readonly record: RpcErrorOfTag<Tag> };
```

**Kind**: instance method of [<code>T3RpcError</code>](#T3RpcError)  
<a name="T3RpcDefectError"></a>

## T3RpcDefectError

The server died while handling an RPC (`Exit` → `Die`), often a payload decode failure.

**Kind**: global class  
<a name="T3ConnectionError"></a>

## T3ConnectionError

The socket is not usable: it failed to open, closed, timed out, or spoke garbage.

**Kind**: global class  
<a name="T3DecodeError"></a>

## T3DecodeError

A server payload did not match the schema this library expects.

**Kind**: global class

- [T3DecodeError](#T3DecodeError)
  - [.source](#T3DecodeError+source)
  - [.raw](#T3DecodeError+raw)

<a name="T3DecodeError+source"></a>

### t3DecodeError.source

Where the payload came from, for example `orchestration.subscribeThread` or `GET /api/orchestration/shell`.

**Kind**: instance property of [<code>T3DecodeError</code>](#T3DecodeError)  
<a name="T3DecodeError+raw"></a>

### t3DecodeError.raw

The payload that failed to decode, with credential-shaped values redacted.

**Kind**: instance property of [<code>T3DecodeError</code>](#T3DecodeError)  
<a name="T3PreconditionError"></a>

## T3PreconditionError

The caller asked for something this client can tell is wrong before talking to the server.

**Kind**: global class  
<a name="T3InterruptedError"></a>

## T3InterruptedError

A call or stream was cancelled by the caller (abort signal or early return).

**Kind**: global class  
<a name="T3TimeoutError"></a>

## T3TimeoutError

A caller-selected wait exceeded its time bound.

**Kind**: global class  
<a name="T3VaultCredentialError"></a>

## T3VaultCredentialError

A credential store failure safe to display, including to a CLI user.

**Kind**: global class  
<a name="AuthClient"></a>

## AuthClient

Auth control plane and the sole owner of credential-store access.

**Kind**: global class

- [AuthClient](#AuthClient)
  - [.credentialsVersion](#AuthClient+credentialsVersion)
  - [.onCredentialsChange()](#AuthClient+onCredentialsChange)
  - [.scopesSync()](#AuthClient+scopesSync)
  - [.descriptor()](#AuthClient+descriptor)
  - [.sessionState()](#AuthClient+sessionState)
  - [.exchangePairingToken()](#AuthClient+exchangePairingToken)
  - [.renewAccessToken()](#AuthClient+renewAccessToken)
  - [.setAccessToken()](#AuthClient+setAccessToken)
  - [.clearCredentials()](#AuthClient+clearCredentials)
  - [.websocketTicket()](#AuthClient+websocketTicket)
  - [.createPairingCredential()](#AuthClient+createPairingCredential)
  - [.revokePairingLink()](#AuthClient+revokePairingLink)
  - [.revokeClient()](#AuthClient+revokeClient)
  - [.revokeOtherClients()](#AuthClient+revokeOtherClients)
  - [.currentAccessToken()](#AuthClient+currentAccessToken)
  - [.currentDpopKey()](#AuthClient+currentDpopKey)
  - [.requestCredential()](#AuthClient+requestCredential)
  - [.currentScopes()](#AuthClient+currentScopes)
  - [.hasScope()](#AuthClient+hasScope)
  - [.ensureScopes()](#AuthClient+ensureScopes)

<a name="AuthClient+credentialsVersion"></a>

### authClient.credentialsVersion

Increments every time this client saves or clears a different credential.

```ts
get credentialsVersion(): number;
```

**Kind**: instance property of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+onCredentialsChange"></a>

### authClient.onCredentialsChange()

Called after a stored credential changes. A renewal keeps the current session and grants.

```ts
onCredentialsChange(handler: (change: "replacement" | "renewal") => void): () => void;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+scopesSync"></a>

### authClient.scopesSync()

Scopes of the last credential loaded or saved; `undefined` until one is known.

```ts
scopesSync(): AuthGrantedScopeType[] | undefined;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+descriptor"></a>

### authClient.descriptor()

Read the public environment descriptor without authentication.

```ts
descriptor(signal?: AbortSignal): Promise<ExecutionEnvironmentDescriptorType>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+sessionState"></a>

### authClient.sessionState()

Read the session state using the stored token when present.

```ts
sessionState(signal?: AbortSignal): Promise<AuthSessionStateType>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+exchangePairingToken"></a>

### authClient.exchangePairingToken()

Exchange a bootstrap credential and save the resulting session. A pairing
token is single use; a desktop bootstrap token can be exchanged again.

```ts
async exchangePairingToken(
    pairingToken: string,
    options: ExchangePairingTokenOptions = {},
  ): Promise<AuthAccessTokenResultType>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+renewAccessToken"></a>

### authClient.renewAccessToken()

Renews a DPoP pairing session on demand, including after the access token expires.

```ts
renewAccessToken(): Promise<AuthAccessTokenResultType>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+setAccessToken"></a>

### authClient.setAccessToken()

Validate an issued token before saving its session metadata.

```ts
async setAccessToken(
    token: string,
    options: SetAccessTokenOptions = {},
  ): Promise<AuthSessionStateType>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+clearCredentials"></a>

### authClient.clearCredentials()

Forgets the stored credential.

```ts
async clearCredentials(): Promise<void>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+websocketTicket"></a>

### authClient.websocketTicket()

Issue a short-lived WebSocket ticket for the stored credential.

```ts
websocketTicket(signal?: AbortSignal): Promise<AuthWebSocketTicketResultType>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+createPairingCredential"></a>

### authClient.createPairingCredential()

Create a pairing credential with the requested scopes. Requires `access:write`.
With `bindToSessionKey: true`, only the issuing session's DPoP key can redeem the code.
Requires a server advertising `sessionKeyPairing` and a proof-bound issuing session.

```ts
createPairingCredential(
    input: AuthCreatePairingCredentialInputType,
  ): Promise<AuthPairingCredentialResultType>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+revokePairingLink"></a>

### authClient.revokePairingLink()

Revoke a pairing link; return whether it was revoked.

```ts
async revokePairingLink(id: string): Promise<boolean>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+revokeClient"></a>

### authClient.revokeClient()

Revoke the selected client session.

```ts
async revokeClient(sessionId: AuthSessionId): Promise<boolean>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+revokeOtherClients"></a>

### authClient.revokeOtherClients()

Revoke other sessions; return the number revoked.

```ts
async revokeOtherClients(): Promise<number>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+currentAccessToken"></a>

### authClient.currentAccessToken()

Load the current bearer token through the credential store.

```ts
async currentAccessToken(): Promise<string | undefined>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+currentDpopKey"></a>

### authClient.currentDpopKey()

The key of a proof-bound session; `undefined` for a bearer session.

```ts
async currentDpopKey(): Promise<DpopPrivateJwk | undefined>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+requestCredential"></a>

### authClient.requestCredential()

Load the token and proof key together, renewing a configured pairing session when due.

```ts
async requestCredential(): Promise<StoredCredentials>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+currentScopes"></a>

### authClient.currentScopes()

Load and return the scopes granted to the current credential.

```ts
async currentScopes(): Promise<AuthGrantedScopeType[] | undefined>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+hasScope"></a>

### authClient.hasScope()

Check whether the credential grants the requested scope.

```ts
async hasScope(scope: AuthEnvironmentScopeType): Promise<boolean>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="AuthClient+ensureScopes"></a>

### authClient.ensureScopes()

Throw T3AuthError when a required scope is missing.

```ts
async ensureScopes(required: AuthEnvironmentScopeType[]): Promise<void>;
```

**Kind**: instance method of [<code>AuthClient</code>](#AuthClient)  
<a name="HttpRouteClient"></a>

## HttpRouteClient

Every HTTP route of the target build by name, with validated input and a decoded answer.

**Kind**: global class

- [HttpRouteClient](#HttpRouteClient)
  - [.call()](#HttpRouteClient+call)
  - [.stream()](#HttpRouteClient+stream)

<a name="HttpRouteClient+call"></a>

### httpRouteClient.call()

Validate the input, check the known scopes, send the request and decode the answer.

```ts
async call<N extends keyof Table & string>(
    name: N,
    ...args: undefined extends HttpRouteInput<Table, N>
      ? [input?: HttpRouteInput<Table, N>, signal?: AbortSignal]
      : [input: HttpRouteInput<Table, N>, signal?: AbortSignal]
  ): Promise<HttpRouteSuccess<Table, N>>;
```

**Kind**: instance method of [<code>HttpRouteClient</code>](#HttpRouteClient)  
<a name="HttpRouteClient+stream"></a>

### httpRouteClient.stream()

Validate the input, check the known scopes, and read the events of an event stream route. An
event that does not decode is a `decode-error` item, and the stream continues. Ending the
iteration or aborting `signal` closes the request. An abort raises `T3InterruptedError`, and a
lost connection raises `T3ConnectionError`.

```ts
async *stream<N extends HttpEventStreamRouteName<Table>>(
    name: N,
    ...args: undefined extends HttpRouteInput<Table, N>
      ? [input?: HttpRouteInput<Table, N>, signal?: AbortSignal]
      : [input: HttpRouteInput<Table, N>, signal?: AbortSignal]
  ): AsyncGenerator<StreamItem<HttpRouteSuccess<Table, N>>>;
```

**Kind**: instance method of [<code>HttpRouteClient</code>](#HttpRouteClient)  
<a name="ProjectsApi"></a>

## ProjectsApi

Project discovery, creation, mutations and files.

`projects.update(id, { pinned, archived })` sets or clears `pinnedAt` and
`archivedAt` on servers that advertise the `projectOrganization` environment
capability; older servers drop both fields. Archiving keeps threads and files,
and `projects.list` still returns an archived project with its `archivedAt`.

Project repository identities can include `origin.remoteUrl`, an optional
trimmed nonempty string naming the checkout remote when its repository differs
from the canonical repository. Omission does not imply a missing remote.

`projects.files.read({ cwd, relativePath, allowMissing: true })` returns
empty contents, zero byteLength, truncated false and `exists: false` for an
absent file. Omitted or false `allowMissing` retains the missing-file error.
The optional boolean result field `exists` can be omitted by the server;
omission does not mean that the file is absent.

With `base64FileTransfer`, set `encoding: "base64"` to read or write
file bytes. Stock 0.1.18 accepts `ifRevisions` to keep a changed or deleted
file as it is, returning `changed_on_disk` when the write is refused.

`projects.files.listIgnored({ cwd })` lists the untracked files git ignores
under `cwd`. Each entry has a nonempty `path` that preserves leading and trailing whitespace and a nonnegative integer `byteLength`.
The server leaves out wholly ignored folders and ignored
symbolic links, and caps the list; `truncated` is true when more files
matched than it returned. A directory outside a repository returns no files.
A malformed file entry is left out and the other entries remain. A missing or
non-directory `cwd` fails with `ProjectListEntriesError`.

**Kind**: global class

- [ProjectsApi](#ProjectsApi)
  - [.list()](#ProjectsApi+list)
  - [.snapshot()](#ProjectsApi+snapshot)
  - [.get()](#ProjectsApi+get)
  - [.findByWorkspaceRoot()](#ProjectsApi+findByWorkspaceRoot)
  - [.create()](#ProjectsApi+create)
  - [.ensure()](#ProjectsApi+ensure)
  - [.ensureScratch()](#ProjectsApi+ensureScratch)
  - [.createNew()](#ProjectsApi+createNew)
  - [.createFromThread()](#ProjectsApi+createFromThread)
  - [.update()](#ProjectsApi+update)
  - [.delete()](#ProjectsApi+delete)

<a name="ProjectsApi+list"></a>

### projectsApi.list()

List active project summaries from the shell snapshot.

```ts
async list(signal?: AbortSignal): Promise<OrchestrationProjectShell[]>;
```

**Kind**: instance method of [<code>ProjectsApi</code>](#ProjectsApi)  
<a name="ProjectsApi+snapshot"></a>

### projectsApi.snapshot()

The full project records over `GET /api/projects`.

```ts
snapshot(signal?: AbortSignal): Promise<ProjectSnapshot>;
```

**Kind**: instance method of [<code>ProjectsApi</code>](#ProjectsApi)  
<a name="ProjectsApi+get"></a>

### projectsApi.get()

Find a project summary by id; return undefined when absent.

```ts
async get(
    projectId: ProjectId,
    signal?: AbortSignal,
  ): Promise<OrchestrationProjectShell | undefined>;
```

**Kind**: instance method of [<code>ProjectsApi</code>](#ProjectsApi)  
<a name="ProjectsApi+findByWorkspaceRoot"></a>

### projectsApi.findByWorkspaceRoot()

Find a project using its normalized absolute workspace root.

```ts
async findByWorkspaceRoot(
    workspaceRoot: string,
    signal?: AbortSignal,
  ): Promise<OrchestrationProjectShell | undefined>;
```

**Kind**: instance method of [<code>ProjectsApi</code>](#ProjectsApi)  
<a name="ProjectsApi+create"></a>

### projectsApi.create()

Create a project with a generated id unless the caller supplies one.

```ts
create(input: ProjectCreateInput, signal?: AbortSignal): Promise<Project>;
```

**Kind**: instance method of [<code>ProjectsApi</code>](#ProjectsApi)  
<a name="ProjectsApi+ensure"></a>

### projectsApi.ensure()

Finds the project for `workspaceRoot` or creates it; renames it only when the title differs.

```ts
async ensure(
    input: ProjectEnsureInput,
    signal?: AbortSignal,
  ): Promise<OrchestrationProjectShell>;
```

**Kind**: instance method of [<code>ProjectsApi</code>](#ProjectsApi)  
<a name="ProjectsApi+ensureScratch"></a>

### projectsApi.ensureScratch()

Finds or creates the environment's Scratch project, rooted at
`ServerConfig.scratchWorkspaceRoot`. Fails with
`OrchestrationDispatchCommandError` when the server offers no Scratch folder.

```ts
ensureScratch(signal?: AbortSignal): Promise<ProjectEnsureScratchResult>;
```

**Kind**: instance method of [<code>ProjectsApi</code>](#ProjectsApi)  
<a name="ProjectsApi+createNew"></a>

### projectsApi.createNew()

Creates a project from just a name: the server makes a folder under
`ServerConfig.newProjectsRoot` with a first commit, then the project.
`commitError` says why the commit failed; the project exists either way.

```ts
createNew(input: ProjectCreateNewInput, signal?: AbortSignal): Promise<ProjectCreateNewResult>;
```

**Kind**: instance method of [<code>ProjectsApi</code>](#ProjectsApi)  
<a name="ProjectsApi+createFromThread"></a>

### projectsApi.createFromThread()

Turns a No project thread's own folder into a project, in place, and moves every
thread working in that folder into it. Calling it again finishes a partial move.
Fails with `OrchestrationDispatchCommandError` when the thread has no own Scratch
folder or a thread to move still has work in progress. Servers advertise this with
the `threadProjectFromScratch` environment capability.

```ts
createFromThread(
    input: ProjectCreateFromThreadInput,
    signal?: AbortSignal,
  ): Promise<ProjectCreateFromThreadResult>;
```

**Kind**: instance method of [<code>ProjectsApi</code>](#ProjectsApi)  
<a name="ProjectsApi+update"></a>

### projectsApi.update()

Update the selected project metadata.

```ts
update(projectId: ProjectId, patch: ProjectMetaUpdate, signal?: AbortSignal): Promise<Project>;
```

**Kind**: instance method of [<code>ProjectsApi</code>](#ProjectsApi)  
<a name="ProjectsApi+delete"></a>

### projectsApi.delete()

Delete the project and, with force, its threads. Requires orchestration:operate.
Resolves when the project is already gone.
Pass the confirmed thread IDs and their shell snapshot sequence together to
guard against deleting an unconfirmed thread that changed after the snapshot.

```ts
async delete(
    projectId: ProjectId,
    options: {
      readonly force?: boolean;
      readonly expectedThreadIds?: readonly ThreadId[];
      readonly snapshotSequence?: number;
    } = {},
    signal?: AbortSignal,
  ): Promise<void>;
```

**Kind**: instance method of [<code>ProjectsApi</code>](#ProjectsApi)  
<a name="ThreadsApi"></a>

## ThreadsApi

Thread lifecycle, history, runs and pending requests.
App-thread records expose optional nullable `lastSnoozeWakeAt` through detail,
projection and thread-state watch events. Timestamp strings and null survive;
omission stays absent and nonstring nonnull values fail decoding. Unknown
metadata survives. This field records a manual wake without changing sort order.
Pending background tasks expose optional `parentTaskId` through provider-thread
projections, detail snapshots, provider-thread events and thread shells. It
identifies the subagent task that started the work and waits on it. Values are
trimmed nonempty strings for every kind, including fallback kinds. Omission
stays absent, malformed values fail decoding and unknown metadata survives.
Reading this field does not start work or change completion policy.
Pending subagent tasks also expose optional `providerInstanceId` through these
reads and events. Derived shell work identifies the owning provider thread's
instance. Values are trimmed provider slugs: at most 64 characters, starting
with a letter, then letters, digits, hyphens or underscores. Omission stays
absent; malformed subagent values fail decoding. Other task kinds preserve
this key as unknown metadata. Reading it does not select a provider or start work.
Provider-thread native metadata exposes optional `forkHeadMessageId` through
projections, detail snapshots and provider-thread events. It identifies the
native message at a fork head. Strings are trimmed and must be nonempty;
omission stays absent, malformed values fail decoding and unknown metadata
survives. Reading this field does not create or resume a fork.
Subagent turn-item `progress` is an optional string or null through projections,
detail snapshots, visible rows and turn-item events. Strings and null survive;
omission stays absent and other values fail decoding. Null represents unavailable
progress in stock server projections. Reading it does not stop work or change policy.
Approval-request turn items expose optional `fullAccessOverride` through
projections, detail snapshots and turn-item events. Known values `ask_rule`
and `provider_check` describe why the provider requested approval in full-access
mode. Future strings survive; omission stays absent and nonstrings fail decoding.
Reading this metadata does not answer an approval or change permissions.

Approval-request turn items expose optional string `reason` through projection,
detail and turn-item events. Empty and arbitrary strings are valid; omission
stays absent and malformed values fail decoding. Reading this metadata does
not answer an approval or change permissions.

User-input question options expose optional string `preview` through projections,
detail snapshots and turn-item events. Empty and arbitrary strings are valid;
provider reports and older servers can omit it. Reading it does not answer the
question or change its response policy.

Provider-thread context usage exposes optional `cost` in detail, projection
and provider-thread update events. Its amount is finite, including negative,
zero and fractional values; currency is trimmed, nonempty and at most 32
characters. Omission stays absent and unknown cost metadata survives.
Malformed values fail decoding. Reading cost does not price or convert usage.

Linked pull request snapshot authors expose optional boolean `isBot` in
detail, projection and link-update events. True and false survive; omission
stays absent and unknown actor metadata survives. Malformed values fail
decoding. Reading this metadata does not change author permissions.

Provider-turn token usage exposes optional positive integer `autoCompactThreshold`
through detail, projection and stream reads. It reports provider auto-compaction
metadata in tokens. Omission stays absent, malformed values fail decoding, and
unknown metadata survives. Reading it does not enforce compaction or change timing.
Provider-turn usage also exposes optional string `promptCacheExpiresAt` through
the same reads. It reports the provider's prompt cache expiry metadata. Empty
and other strings pass through; omission stays absent and malformed values fail
decoding. Reading the field does not expire a cache or schedule compaction.
`update` and `dispatch` accept optional nullable nonempty string `expectedBranch`
on metadata updates. The server rejects an update if its current branch differs;
null expects no branch, and omission leaves this precondition unsupplied.
String values are trimmed; malformed values fail before sending.
Linked pull requests expose optional nonempty string `repositoryWebUrl` metadata
in thread reads and link update events. It carries a browser or clone URL when
supplied; older links can omit it. Reading it does not fetch the repository.
Context transfers in projections, HTTP detail snapshots and context-transfer
events expose optional `sourceTokenUsage` with the provider-turn usage shape.
Native forks can retain source usage; older transfers and portable handoffs
can omit it. Nested usage is validated; unknown metadata survives. Reading it
does not enforce a context budget or perform a fork.

Linked pull requests also expose optional `endedWatch` records in thread reads
and link-update events. The record uses the existing watch timestamps, nullable
head SHA, check/remark arrays, pass/conflict flags and wake count. Omission
stays absent; missing `passedChecks` defaults to an empty array. Malformed
records fail decoding, and unknown metadata survives. Reading it does not restart a watch.
`dispatch` accepts optional nonempty string `repositoryWebUrl` on
`thread.pull-request.link`: browser or clone URLs and other nonempty strings
pass through, omission leaves it unsupplied, and malformed values fail before sending.
Unknown command metadata survives; sending the field does not fetch a repository.
The optional `link` on `thread.pull-request.watch` also accepts optional
nonempty string `repositoryWebUrl`; omission and unknown metadata survive,
and malformed values fail before sending. This metadata does not change watch policy.
Projection conversation messages and user-message turn items in projections,
history/transcript rows and turn-item updates expose optional boolean `workflowScript`
metadata: true marks a provider-native workflow script, false marks ordinary
text, and older servers or other producers can omit it. Reading this metadata
does not execute a workflow or change message text.
Workflow agents in projection/detail reads and subagent updates expose optional
nonnegative integer `completedAt` epoch milliseconds. Zero and omission are
preserved, malformed values fail decoding, and unknown metadata survives.
Reading it does not change workflow completion.
`dispatch` accepts the `thread.stop` command with `commandId`, `threadId` and
an optional `reason` string. Any string reason passes unchanged, omission stays
absent, unknown command metadata survives, and malformed fields fail before
sending. Servers that accept it advertise `threadStop`; `dispatch` does not
check that flag. `stop` still sends `run.interrupt` with `holdQueue`.
`dispatch` also accepts the `queued-run.start` command with `commandId`,
`threadId` and `runId`. Ids use the same trimmed normalization as the other
queued-run commands, unknown command metadata survives, and malformed or
missing ids fail before sending. The server starts only a queued plain user
message on a stopped thread; otherwise it fails with
`OrchestrationV2DispatchCommandError`. `startQueuedRun` sends it. Both it and
`resumeQueue` clear the hold on all queued runs; other queued messages may follow.
`dispatch` accepts `thread.tag.set` with `commandId`, `threadId`, `tag` and
boolean `tagged` (true adds, false removes). Tags are trimmed, nonempty, at
most 64 characters and one line, and match by exact spelling and case;
malformed fields fail before sending. The server records
`thread.tags-updated` with the whole thread. Threads, shells and projections
expose optional `tags`; a malformed stored list reads as empty.

`watchCommandOutput` follows `orchestration.subscribeCommandOutput` for one
`command_execution` row (`{ threadId, itemId }`, trimmed nonempty ids). Each
frame has `kind` (`replace` carries the bounded tail, `append` extends it;
future strings survive), terminal `text` with its escapes passed through
unchanged, `truncated` and `running`. All four fields are required and
unknown fields survive. The stream ends after a frame with `running: false`;
a settled row sends one `replace` frame. A malformed frame is delivered as a
decode error, recognised by its `error` being a `T3DecodeError` because a
frame's `kind` is an open string, and later frames continue. A missing
thread, a missing row or a row that is not a command fails with
`OrchestrationV2CommandOutputError`. Returning early or aborting the signal
ends the subscription; there is no resubscription. Servers that support it
advertise `commandOutputStreaming`; check that flag before subscribing on an
older server. The library does not render terminal output.

**Kind**: global class

- [ThreadsApi](#ThreadsApi)
  - [.list()](#ThreadsApi+list)
  - [.get()](#ThreadsApi+get)
  - [.findByNativeSession()](#ThreadsApi+findByNativeSession)
  - [.detail()](#ThreadsApi+detail)
  - [.projection()](#ThreadsApi+projection)
  - [.historyPage()](#ThreadsApi+historyPage)
  - [.transcript()](#ThreadsApi+transcript)
  - [.create()](#ThreadsApi+create)
  - [.ensure()](#ThreadsApi+ensure)
  - [.launch()](#ThreadsApi+launch)
  - [.update()](#ThreadsApi+update)
  - [.archive()](#ThreadsApi+archive)
  - [.unarchive()](#ThreadsApi+unarchive)
  - [.settle()](#ThreadsApi+settle)
  - [.unsettle()](#ThreadsApi+unsettle)
  - [.setTag()](#ThreadsApi+setTag)
  - [.setGroup()](#ThreadsApi+setGroup)
  - [.delete()](#ThreadsApi+delete)
  - [.setRuntimeMode()](#ThreadsApi+setRuntimeMode)
  - [.setInteractionMode()](#ThreadsApi+setInteractionMode)
  - [.setModelSelection()](#ThreadsApi+setModelSelection)
  - [.startTurn()](#ThreadsApi+startTurn)
  - [.interrupt()](#ThreadsApi+interrupt)
  - [.forceStop()](#ThreadsApi+forceStop)
  - [.stop()](#ThreadsApi+stop)
  - [.stopThread()](#ThreadsApi+stopThread)
  - [.resumeQueue()](#ThreadsApi+resumeQueue)
  - [.startQueuedRun()](#ThreadsApi+startQueuedRun)
  - [.respondToApproval()](#ThreadsApi+respondToApproval)
  - [.respondToUserInput()](#ThreadsApi+respondToUserInput)
  - [.dismissUserInput()](#ThreadsApi+dismissUserInput)
  - [.pendingRequests()](#ThreadsApi+pendingRequests)
  - [.status()](#ThreadsApi+status)
  - [.usage()](#ThreadsApi+usage)
  - [.diff()](#ThreadsApi+diff)
  - [.search()](#ThreadsApi+search)
  - [.searchContent()](#ThreadsApi+searchContent)
  - [.watch()](#ThreadsApi+watch)
  - [.watchCommandOutput()](#ThreadsApi+watchCommandOutput)
  - [.phase()](#ThreadsApi+phase)
  - [.dispatch()](#ThreadsApi+dispatch)

<a name="ThreadsApi+list"></a>

### threadsApi.list()

Active threads from the shell; with `includeArchived`, archived threads
as well, read from the archived shell over RPC. With `tag`, only threads
that carry it, matched by exact spelling and case after trimming.

```ts
list(
    options: ThreadListOptions = {},
    signal?: AbortSignal,
  ): Promise<OrchestrationV2ThreadShell[]>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+get"></a>

### threadsApi.get()

Active threads first; archived threads are consulted only when the id is not active.

```ts
get(threadId: ThreadId, signal?: AbortSignal): Promise<OrchestrationV2ThreadShell | undefined>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+findByNativeSession"></a>

### threadsApi.findByNativeSession()

Resolve a provider instance and its native session id to a T3 Code thread id.
Searches active and archived threads, including earlier provider sessions.
Returns null only when no match exists; multiple matching threads raise
T3PreconditionError. Read and transport failures propagate. This reads the
shell and each full HTTP thread detail; it does not resume or import a session.

```ts
findByNativeSession(
    providerInstanceId: ProviderInstanceId,
    nativeSessionId: string,
    signal?: AbortSignal,
  ): Promise<ThreadId | null>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+detail"></a>

### threadsApi.detail()

The full thread over HTTP. Raises `T3NotFoundError` when the thread does not exist.

```ts
detail(threadId: ThreadId, signal?: AbortSignal): Promise<OrchestrationV2ThreadDetailSnapshot>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+projection"></a>

### threadsApi.projection()

The thread's projection over RPC, with a bounded timeline window.

```ts
projection(threadId: ThreadId, signal?: AbortSignal): Promise<OrchestrationV2ThreadProjection>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+historyPage"></a>

### threadsApi.historyPage()

An older timeline page for a bounded snapshot's `historyCursor` or `historyGapCursor`.
`throughEntryId` targets that entry and `throughStart: "1"` targets the first entry.
The `conversation` view keeps only conversation rows. Requires `orchestration:read`.

```ts
historyPage(
    threadId: ThreadId,
    cursor: string,
    options: ThreadHistoryPageOptions = {},
    signal?: AbortSignal,
  ): Promise<OrchestrationV2ThreadHistoryPage>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+transcript"></a>

### threadsApi.transcript()

The thread's visible timeline in one HTTP read. Raises `T3NotFoundError`
when the thread does not exist, and `T3HttpError` with reason
`thread_transcript_too_large` when it exceeds the server's file attachment limit.

```ts
transcript(threadId: ThreadId, signal?: AbortSignal): Promise<OrchestrationV2ThreadTranscript>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+create"></a>

### threadsApi.create()

Create a thread with a generated id unless the caller supplies one.

```ts
async create(
    input: ThreadCreateInput,
    signal?: AbortSignal,
  ): Promise<OrchestrationV2ThreadShell>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+ensure"></a>

### threadsApi.ensure()

Returns the existing thread for `threadId` untouched, or creates it.

```ts
async ensure(
    input: ThreadCreateInput & { readonly threadId: ThreadId },
    signal?: AbortSignal,
  ): Promise<OrchestrationV2ThreadShell>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+launch"></a>

### threadsApi.launch()

Requires orchestration:operate. Creates the thread, prepares its workspace, and starts the
first run when given a message. Worktree preparation can create Git branches and checkouts.
Supply the command, thread and first message IDs to recover an accepted launch with a retry.

```ts
launch(
    input: ThreadLaunchInput,
    signal?: AbortSignal,
  ): Promise<OrchestrationV2ThreadLaunchResult>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+update"></a>

### threadsApi.update()

Update thread metadata. Requires orchestration:operate.
A continuation can interrupt and resume the active run with the workspace change.

```ts
async update(threadId: ThreadId, patch: ThreadMetaUpdate, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+archive"></a>

### threadsApi.archive()

Resolves when the thread is archived, including when it is missing or already archived.

```ts
async archive(threadId: ThreadId, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+unarchive"></a>

### threadsApi.unarchive()

Restore an archived thread.

```ts
async unarchive(threadId: ThreadId, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+settle"></a>

### threadsApi.settle()

Mark a thread settled.

```ts
async settle(threadId: ThreadId, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+unsettle"></a>

### threadsApi.unsettle()

Mark a thread unsettled.

```ts
async unsettle(threadId: ThreadId, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+setTag"></a>

### threadsApi.setTag()

Add (`tagged: true`) or remove one tag, then return the thread's tags read
back from the shell. Adding a present tag or removing an absent one changes
nothing. Clients can hide tagged threads (`hiddenThreadTags`).

```ts
async setTag(
    threadId: ThreadId,
    tag: string,
    tagged: boolean,
    signal?: AbortSignal,
  ): Promise<string[]>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+setGroup"></a>

### threadsApi.setGroup()

Join a group or pass null to leave it. Pass expectedGroup to guard the edit against current
membership, or null to require no group. Requires orchestration:operate and thread groups on.
An unknown icon from a read is omitted on the wire. Supply a known icon to set it.
When all unsettled group members are asleep, joining can snooze the thread too.

```ts
async setGroup(
    threadId: ThreadId,
    group: ThreadGroup | null,
    { expectedGroup }: { readonly expectedGroup?: ThreadGroup | null } = {},
    signal?: AbortSignal,
  ): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+delete"></a>

### threadsApi.delete()

Resolves when the thread is gone, including when it never existed.

```ts
async delete(threadId: ThreadId, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+setRuntimeMode"></a>

### threadsApi.setRuntimeMode()

Set the thread runtime mode.

```ts
async setRuntimeMode(
    threadId: ThreadId,
    runtimeMode: RuntimeMode,
    signal?: AbortSignal,
  ): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+setInteractionMode"></a>

### threadsApi.setInteractionMode()

Set the thread interaction mode.

```ts
async setInteractionMode(
    threadId: ThreadId,
    interactionMode: ProviderInteractionMode,
    signal?: AbortSignal,
  ): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+setModelSelection"></a>

### threadsApi.setModelSelection()

Set the provider instance and model for a thread.

```ts
async setModelSelection(
    threadId: ThreadId,
    modelSelection: ModelSelection,
    signal?: AbortSignal,
  ): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+startTurn"></a>

### threadsApi.startTurn()

Dispatches `message.dispatch` and returns a handle that follows the run it starts or joins.
`delivery: "queue"` marks an explicit queue entry. The server can steer a later automatic
agent message into the active run while the explicitly queued message still waits.
Supply the command and message IDs to recover an accepted send with a retry.

```ts
startTurn(input: StartTurnInput): Promise<TurnHandle>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+interrupt"></a>

### threadsApi.interrupt()

Interrupts `runId`, or the thread's active run when omitted; nothing active is a no-op.

```ts
async interrupt(
    threadId: ThreadId,
    runId?: RunId,
    options: InterruptOptions = {},
    signal?: AbortSignal,
  ): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+forceStop"></a>

### threadsApi.forceStop()

Force stop for an agent that ignored Stop: ends the turn and kills or releases its agent
process. With `runId`, fails `OrchestrationV2ForceStopThreadError` with reason `superseded`
and stops nothing once another run is the latest.

```ts
forceStop(
    threadId: ThreadId,
    options: ForceStopThreadOptions = {},
    signal?: AbortSignal,
  ): Promise<OrchestrationV2ForceStopThreadResult>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+stop"></a>

### threadsApi.stop()

Legacy stop: interrupts the active run and holds the queue. Nothing active is a no-op.

```ts
stop(threadId: ThreadId, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+stopThread"></a>

### threadsApi.stopThread()

Request native Stop, including idle, queued and background work, without an
active-run lookup. Resolves on command acknowledgement, not terminal state.
Any reason string is preserved. No capability gate or fallback is applied.

```ts
async stopThread(
    threadId: ThreadId,
    options: StopThreadOptions = {},
    signal?: AbortSignal,
  ): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+resumeQueue"></a>

### threadsApi.resumeQueue()

Resume the queue, clearing the hold on all queued runs. Acknowledgement only.

```ts
async resumeQueue(threadId: ThreadId, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+startQueuedRun"></a>

### threadsApi.startQueuedRun()

Start a selected queued plain user message on a stopped thread. The server
clears the hold on all queued runs, so other messages may follow. Resolves
on acknowledgement; invalid selections propagate the server's dispatch error.
Select runId from status().queuedRuns or stock MCP queuedRunId.

```ts
async startQueuedRun(threadId: ThreadId, runId: RunId, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+respondToApproval"></a>

### threadsApi.respondToApproval()

Answer a pending approval request.

```ts
async respondToApproval(input: ApprovalResponseInput, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+respondToUserInput"></a>

### threadsApi.respondToUserInput()

Answer a pending user-input request. Requires orchestration:operate.
A message-mode answer can start a run on an idle thread, using modelSelection when supplied.

```ts
async respondToUserInput(input: UserInputResponseInput, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+dismissUserInput"></a>

### threadsApi.dismissUserInput()

Dismiss a pending user-input request.

```ts
async dismissUserInput(input: UserInputDismissInput, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+pendingRequests"></a>

### threadsApi.pendingRequests()

Open approval and user-input requests, derived from the thread's projection.

```ts
async pendingRequests(threadId: ThreadId, signal?: AbortSignal): Promise<PendingRequest[]>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+status"></a>

### threadsApi.status()

Runs, queue, pending request counts and background work from the full HTTP
detail, with the shell's derived background work. Raises `T3NotFoundError`
when the thread does not exist.

```ts
async status(threadId: ThreadId, signal?: AbortSignal): Promise<ThreadStatus>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+usage"></a>

### threadsApi.usage()

Provider-thread context usage and provider-turn usage with owning ids, from the full detail.

```ts
async usage(threadId: ThreadId, signal?: AbortSignal): Promise<ThreadUsage>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+diff"></a>

### threadsApi.diff()

The checkpoint diff for `range`; without one, the full-thread diff through the
latest completed run checkpoint. Server checkpoint errors propagate.

```ts
async diff(
    threadId: ThreadId,
    range?: ThreadDiffRange,
    signal?: AbortSignal,
  ): Promise<ThreadDiff>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+search"></a>

### threadsApi.search()

Substring search of active threads' finished user and assistant messages: one
match per thread, at most `limit` (default and maximum 50). `titlesOnly` skips
message search. `olderSettledBefore` also returns in `threads` the rows of the
best matching threads settled before it; send it, `projectIds`,
`environmentLabel` and `titlesOnly` only to servers that advertise
`shellOlderSettled`.

```ts
search(input: ThreadSearchInput, signal?: AbortSignal): Promise<ThreadSearchResult>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+searchContent"></a>

### threadsApi.searchContent()

Find the selected match, ordinal and total within a thread with `orchestration:read`.
With `threadFind` on stock 0.1.18, `noneSelectedLabel` changes the searchable label of empty answers.

```ts
searchContent(
    input: ThreadContentSearchInput,
    signal?: AbortSignal,
  ): Promise<ThreadContentSearchResult>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+watch"></a>

### threadsApi.watch()

Resumable live view; the projection is seeded from the HTTP detail when resuming.

```ts
watch(threadId: ThreadId, options: WatchOptions = {}): AsyncIterable<ThreadWatchItem>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+watchCommandOutput"></a>

### threadsApi.watchCommandOutput()

Follow one command row's output; decode failures remain stream items.

```ts
watchCommandOutput(
    input: OrchestrationV2SubscribeCommandOutputInput,
    options: WatchCommandOutputOptions = {},
  ): AsyncIterable<DecodedStreamItem<OrchestrationV2CommandOutputFrame>>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+phase"></a>

### threadsApi.phase()

Derive the visible phase from a thread summary.

```ts
phase(thread: OrchestrationV2ThreadShell): ThreadPhase;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ThreadsApi+dispatch"></a>

### threadsApi.dispatch()

Send an orchestration command over the socket with `orchestration:operate`.
Stock 0.1.18 records `stoppedBy` on stops and `answeredBy` on recorded user-input answers.

```ts
dispatch(command: OrchestrationV2Command, signal?: AbortSignal): Promise<DispatchResult>;
```

**Kind**: instance method of [<code>ThreadsApi</code>](#ThreadsApi)  
<a name="ShellApi"></a>

## ShellApi

Live and archived cross-thread snapshots. Thread shells carry optional
`latestRunStopRequested`: whether the latest run has an interruption request.
Optional `blockedOnThreadWait` reports whether the active run is blocked on
thread-wait work. Older servers can omit these fields. Reading them does not
request a stop or change wait behavior. Optional `lastErrorCode` is the current
provider failure code, or null when none applies; older servers can omit it.
A pending runtime request summary carries optional boolean `blocking`: false
for an async question the run can keep working past. Older servers can omit
it. Reading this metadata does not answer a request or change run behavior.
Linked pull request snapshot authors carry optional boolean `isBot` through
shell snapshots and updates. True, false, omission and unknown actor metadata
survive; malformed values fail decoding. This metadata does not grant permissions.
To request compact rows, use `orchestration.shellSnapshot` with `compactShell: "1"` and
`compactIds: "1"`. The library restores omitted defaults and interned IDs. On the typed
`orchestration.subscribeShell` stream, `acceptShellDeltas` enables `cursor` and `thread.patched`.
Merge patch fields into the cached row, and use the cursor to advance the replay position.

**Kind**: global class

- [ShellApi](#ShellApi)
  - [.snapshot()](#ShellApi+snapshot)
  - [.archivedSnapshot()](#ShellApi+archivedSnapshot)
  - [.threadFamily()](#ShellApi+threadFamily)
  - [.worktreeThreadIds()](#ShellApi+worktreeThreadIds)
  - [.olderSettledThreads()](#ShellApi+olderSettledThreads)
  - [.watch()](#ShellApi+watch)

<a name="ShellApi+snapshot"></a>

### shellApi.snapshot()

Projects plus active and archived thread shells, over HTTP.

```ts
snapshot(
    signal?: AbortSignal,
    options?: ShellOmitOptions,
  ): Promise<OrchestrationV2ShellSnapshot>;
```

**Kind**: instance method of [<code>ShellApi</code>](#ShellApi)  
<a name="ShellApi+archivedSnapshot"></a>

### shellApi.archivedSnapshot()

Archived thread shells and projects, over RPC. The server has no live archived stream.

```ts
archivedSnapshot(signal?: AbortSignal): Promise<OrchestrationV2ArchivedShellSnapshot>;
```

**Kind**: instance method of [<code>ShellApi</code>](#ShellApi)  
<a name="ShellApi+threadFamily"></a>

### shellApi.threadFamily()

The active threads that share this thread's root, in any run state: the root, its forks and
their subagent trees. An unknown thread has an empty family.

```ts
threadFamily(threadId: ThreadId, signal?: AbortSignal): Promise<OrchestrationV2ThreadFamily>;
```

**Kind**: instance method of [<code>ShellApi</code>](#ShellApi)  
<a name="ShellApi+worktreeThreadIds"></a>

### shellApi.worktreeThreadIds()

Threads on a worktree path, including subagent children a snapshot can leave out.
Stock T3 Code 0.1.14 includes archived threads. Older servers may omit them.

```ts
async worktreeThreadIds(worktreePath: string, signal?: AbortSignal): Promise<ThreadId[]>;
```

**Kind**: instance method of [<code>ShellApi</code>](#ShellApi)  
<a name="ShellApi+olderSettledThreads"></a>

### shellApi.olderSettledThreads()

A page of older settled threads below the cursor; `limit: 0` fills only `counts`.

```ts
olderSettledThreads(
    input: OrchestrationV2GetOlderSettledThreadsInput,
    signal?: AbortSignal,
  ): Promise<OrchestrationV2OlderSettledThreadsPage>;
```

**Kind**: instance method of [<code>ShellApi</code>](#ShellApi)  
<a name="ShellApi+watch"></a>

### shellApi.watch()

Subscribes with `orchestration.subscribeShell`. After a dropped socket it resubscribes from the last cursor and yields `reconnected` first. The cursor moves on an authoritative snapshot, a sequenced update, or a `synchronized` marker with a verified `throughSequence`.

Start from `afterSequence` to replay changes from a cursor. If the server cannot replay the gap, it sends a socket snapshot by default. With `httpSnapshotFallback`, it sends one `snapshot-required` item and ends the subscription. Read `snapshot()` and watch again with its `snapshotSequence` as `afterSequence` and its `eventLogId` when present.

`omitIdleSubagents` and `omitOlderSettled` leave rows out as `snapshot` does. Abort with `signal` to end the watch quietly.

```ts
watch(options: ShellWatchOptions = {}): AsyncIterable<ShellWatchItem>;
```

**Kind**: instance method of [<code>ShellApi</code>](#ShellApi)  
<a name="RequestsApi"></a>

## RequestsApi

The approvals and questions a server's threads hold pending, as one read-only watch over the
shell and thread watches. Answering stays with `threads.respondToApproval`,
`threads.respondToUserInput` and `t3c thread respond`.

**Kind**: global class  
<a name="RequestsApi+watch"></a>

### requestsApi.watch()

Every selected request the watch sees pending, once per run. Read-only.

Options, each optional; with none, every request of every thread is selected:

- `projectIds`: only threads in these projects.
- `kind`: `"approval"` or `"user-input"`, only requests of this kind.
- `excludeThreadIds`: never the threads with exactly these ids. A subagent thread has its
  own id, so excluding a manager does not exclude its workers.
- `excludeTags`: never the threads that carry one of these tags, compared after trimming.
- `signal`: aborting it ends the iteration quietly and stops every subscription at once.

The filters are checked again on the thread record of the view that holds a request just
before it is reported. A malformed option (an empty id, an unknown kind, a tag that is not a
single line of at most 64 characters) raises `T3PreconditionError` before anything is
subscribed.

Items, by `kind`:

- `request`: `request` is a `ReportedRequest`, the `PendingRequest` that
  `threads.pendingRequests` returns (`kind`, `requestId`, the runtime `request` record, its
  timeline card `item` or `undefined`, and `questions` for a question) plus
  `thread: { id, title, tags }` and `project: { id, title }`, where `title` is null until
  the watch has seen the project. `request.status` is `pending`, or the settled status of a
  request that settled while its report waited up to two seconds for its card.
- `synchronized`: once, after every request pending at the start has been reported.
- `reconnected`: after each resync (a dropped socket, a server restart, a gap the server
  cannot replay), once every request pending then has been reported.
- `thread-error`: `threadId` and `error`, a thread watch that failed and is retried.
- `decode-error`: `error`, a shell or thread item this client could not decode.

Every thread is covered, including threads created and archived while the watch runs, and
a request raised during an outage that is still pending at the reconnect. Not reported: a
request that settles before the watch sees it pending, settled history, and requests
already pending in archived threads at the start. `client.close()` and a rejected
credential end the iteration with their error; every other failure is retried with the
transport's backoff.

```ts
watch(options: RequestWatchOptions = {}): AsyncIterable<RequestWatchItem>;
```

**Kind**: instance method of [<code>RequestsApi</code>](#RequestsApi)  
<a name="ServerApi"></a>

## ServerApi

Server environment, configuration and providers.
Configuration reads, snapshots and `keybindingsUpdated` payloads type
`keybindings` as resolved rules with `command`, `shortcut` and optional
`whenAst`. Known command names keep their literal types; script and newer
commands remain strings. `shortcut.key` is trimmed to 1 to 64 characters and
the five modifier flags are required Booleans. `whenAst` is a recursive union
of `identifier`, `not`, `and` and `or` nodes without a depth bound; unknown node
types decode as `{ unknown: true, raw }` at any depth and extra metadata is
preserved. A node's `type` alone decides whether it is known, so `unknown`
and `raw` keys on a known node stay metadata. Malformed rules are omitted and later rules kept; more than 256
remaining rules or a non-array fail decoding, and later valid stream chunks
remain available. Reading keybindings does not add or remove a rule.
Configuration reads, snapshots and `keybindingsUpdated` payloads type
`issues`: `keybindings.malformed-config` with a trimmed nonempty `message`,
and `keybindings.invalid-entry` with the same `message` and a numeric
`index` without an integer or sign bound. Unknown kinds decode as
`{ unknown: true, raw }` and extra issue metadata is preserved. Malformed
records are omitted, later valid records and stream chunks remain available,
and a non-array `issues` fails decoding. Reading issues does not change keybindings.
Configuration reads, snapshots and settings updates expose optional
`settings.idleCompaction`: onReturn, beforeCacheExpires or off. Growing string
values, omission and unknown settings metadata are preserved. Non-string
values fail decoding; later valid stream chunks remain available. Reading
this metadata does not compact threads or change defaults or timing.
Configuration reads and snapshots expose optional `RemoteOpenTarget.username`
as a trimmed nonempty string without an extra format or length constraint.
Omission stays absent; unknown target metadata and growing kind strings remain.
Malformed usernames invalidate their target records; the existing compatible
array decoder omits those records and preserves later valid rows and chunks.
Reading this metadata does not look up a username or open an SSH connection.
Configuration reads and snapshots expose optional Boolean
`observability.otlpLogsEnabled`. False and omission stay intact; malformed
non-Booleans fail decoding, and later valid stream chunks remain available.
This metadata does not enable or configure log export.
Configuration reads and snapshots expose optional Boolean
`observability.otlpTracesEnabled`. False and omission stay intact; malformed
non-Booleans fail decoding, and later valid stream chunks remain available.
This metadata does not enable or configure trace export.
Configuration reads and snapshots expose optional Boolean
`observability.otlpMetricsEnabled`. False and omission stay intact; malformed
non-Booleans fail decoding, and later valid stream chunks remain available.
This metadata does not enable or configure metric export.
Configuration reads and snapshots expose optional Boolean
`observability.localTracingEnabled`. False and omission stay intact; malformed
non-Booleans fail decoding, and later valid stream chunks remain available.
This metadata does not enable or configure local tracing.
Configuration reads and snapshots expose optional `observability.logsDirectoryPath`:
the server log directory as a trimmed nonempty string without a path-format or
length restriction. Omission stays absent; null, blank and non-string values fail
decoding, and later valid stream chunks remain available. Reading this metadata
does not open, read or create the directory.
Configuration observability exposes optional `otlpTracesUrl`,
`otlpMetricsUrl` and `otlpLogsUrl`: trimmed nonempty strings without a URL-format
or length restriction. Omission stays
absent. Null, blank and non-string values fail configuration decoding;
unknown observability metadata is preserved. Configuration snapshots use
the same schema, and later valid stream chunks remain available after a
decode error. Reading this metadata does not configure telemetry or contact
an endpoint.
Configuration reads and snapshots expose optional `directEndpoints`: address
hints with `kind` (lan or tailnet) and nonempty `httpBaseUrl`. Empty arrays and
omission are distinct. Unknown kind strings and extra metadata are preserved;
malformed entries are dropped, while a non-array field fails decoding.
These are hints only: consumers must verify that an address answers as this
environment before using it. Reading them does not select or connect to one.
Configuration reads and configuration snapshots expose optional
`lastEventLoopStall`: the latest recent noticeable server event-loop stall.
It contains string `detectedAt`, nonnegative integer `durationMs`, positive
integer `cpuCount` and optional numeric `loadAverage` (absent on Windows).
Omission means no recent stall was supplied; null and malformed objects fail
decoding. Unknown metadata is preserved. The server controls detection and
expiry; reading this metadata does not cache it or change timing.
Environment capabilities include optional boolean `environmentThemes`: true
advertises environment-theme publication through configuration streams. False
and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding.
Provider auth records also expose optional `action` metadata with required
`elicitationId` (trimmed nonempty string, max 256), `url` (string, max 2048)
and `message` (string, max 1024). Optional `createdAt` and `expiresAt` are
strings of at most 128 characters. Only the elicitation id is trimmed;
other strings permit empty and arbitrary text. Omission and unknown nested
metadata are preserved. Malformed actions make provider records malformed;
existing arrays omit them while later valid records remain available.
Reading this metadata does not open a URL or change authentication state.
Provider auth records expose optional boolean `canLogout` metadata. True,
false and omission are preserved; omission does not advertise support.
Unknown auth and provider metadata is preserved. Non-boolean values make
the provider record malformed; existing forward-compatible arrays omit it
in reads and streams while later valid records remain available. Reading
this metadata does not log out or change authentication.
Provider records expose optional `nativeSessions` metadata. When present,
`canList`, `canLoad` and `canResume` are required booleans; `canDelete` is
optional. False and omission are preserved; omission does not advertise
support. Unknown nested and provider metadata is preserved. Malformed native
session metadata makes the provider record malformed; existing arrays omit
it in reads and streams while later valid records remain available. Reading
this metadata does not perform a native-session operation.
Provider records expose optional `supportedRuntimeModes` arrays using the
existing RuntimeMode literal set. Omission stays absent; empty arrays stay
empty. Known modes and unknown strings, including duplicates, retain order.
Malformed array entries are dropped. Non-array fields make a provider record
malformed; existing forward-compatible arrays omit it while later valid
records remain available. This metadata does not select a mode or change
runtime defaults or policy.
Provider records expose optional boolean `configurableProviders`: true
advertises that the provider accepts provider configuration. False and
omission are preserved; omission does not advertise support. Supplied
non-boolean values make the provider record malformed, and existing
forward-compatible arrays omit it in reads and streams. Reading this flag
does not add or call provider configuration operations.

Provider setup records expose optional `documentationUrl`: a trimmed nonempty
string of at most 2,048 characters. Setup and field omission stay absent.
Malformed provider records are omitted by existing forward-compatible arrays
in reads and streams; unknown setup metadata is preserved. Reading this
metadata does not fetch or open documentation.

Provider records expose optional `iconUrl`: a trimmed nonempty string of at
most 2,048 characters. Omission stays absent. Malformed provider records are
omitted by the existing forward-compatible arrays in config reads and streams.
Unknown provider metadata is preserved. This field does not fetch or render
an icon; consumers that display remote icons must validate the driver origin.
Published environment themes expose optional `canvas`: a seed color written
as #RGB or #RRGGBB, with either letter case preserved. Omission stays absent;
whitespace, other strings, null and non-string values fail decoding. Available
in configuration theme arrays and environmentThemesUpdated stream payloads.
Published themes also expose optional `accent` with the same #RGB/#RRGGBB
format, exact color and case preservation, omission and malformed-value rules
through configuration arrays and environmentThemesUpdated payloads.
Published themes expose optional `version`: the literal number 1. Omission
stays absent in configuration theme arrays and environmentThemesUpdated
stream payloads. This is theme-file metadata, not a server version check.
Published themes expose optional `colors`: a palette map whose keys match
/^[a-zA-Z][a-zA-Z0-9]{0,63}$/ and whose string values are trimmed, nonempty
and at most 64 characters after trimming. Empty maps are valid; omission stays
absent. Malformed maps fail decoding in config reads and snapshots; theme
streams report decode errors and continue. Values are not restricted to hex.
Published themes expose optional `variants` with independently optional `light`
and `dark` palette maps. Palette keys match /^[a-zA-Z][a-zA-Z0-9]{0,63}$/;
values are trimmed nonempty strings of at most 64 characters, including CSS
color forms beyond hex. Empty variants and empty palettes are valid. Omission
stays absent; malformed known palettes fail config decoding and produce
recoverable stream decode-errors. Unknown theme and variant metadata is preserved.
Reading these palette variants does not apply a theme.
Environment capabilities also include optional boolean `usageLimitSources`:
true advertises quota streaming from configured usage-limit sources. False
and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding.
Usage-limit source accounts expose optional `workspaceId`: the workspace the
quota belongs to, as a trimmed nonempty string without a format or length
restriction. They reach `watchConfig({ usageLimitSources: true })` updates and
configuration reads that carry `usageLimitSources`. Omission stays absent and
unknown account metadata is preserved. Malformed values invalidate their
account records; the existing compatible array decoder omits those accounts
and preserves later valid accounts, sources and stream chunks. Reading this
metadata does not select a workspace or change usage-limit polling.
Environment capabilities also include optional boolean `usagePriceOverrides`:
true advertises custom model rate persistence and application to usage summaries.
False and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This flag does not configure rates.
Environment capabilities also include optional boolean `usageModelAliases`:
true advertises model-name mapping through configured usage aliases. False
and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This flag does not configure aliases.
Environment capabilities also include optional boolean `threadPinning`:
true advertises support for pinning threads. False and omission are preserved;
omission does not advertise support. Available through environment reads,
configuration reads and configuration snapshots. Supplied non-boolean values
fail decoding. This metadata flag does not pin a thread.
Environment capabilities also include optional boolean `threadPinReorder`:
true advertises support for reordering pinned threads. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not reorder a thread.
Environment capabilities also include optional boolean `threadActiveReorder`:
true advertises persistence of manual Active thread order. False and omission
are preserved; omission does not advertise support. Available through
environment reads, configuration reads and configuration snapshots. Supplied
non-boolean values fail decoding. This metadata flag does not reorder a thread.
Environment capabilities also include optional boolean `threadAutoSettleOptOut`:
true advertises support for disabling auto-settle per thread. False and omission
are preserved; omission does not advertise support. Available through
environment reads, configuration reads and configuration snapshots. Supplied
non-boolean values fail decoding. This metadata flag does not change auto-settle.
Environment capabilities also include optional boolean `threadTitleRegeneration`:
true advertises support for regenerating thread titles through thread metadata
updates. False and omission are preserved; omission does not advertise support.
Available through environment reads, configuration reads and configuration
snapshots. Supplied non-boolean values fail decoding. This metadata flag does
not regenerate a title.
Environment capabilities also include optional boolean `threadPullRequestLinking`:
true advertises support for linking pull requests to threads. False and omission
are preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not link a pull request.
Environment capabilities also include optional boolean `threadPullRequests`:
true advertises support for thread pull requests. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding.
Environment capabilities also include optional boolean `pullRequestChecks`:
true advertises support for pull request checks. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not fetch or run checks.
Environment capabilities also include optional boolean `threadSnooze`:
true advertises support for snoozing threads. False and omission are preserved;
omission does not advertise support. Available through environment reads,
configuration reads and configuration snapshots. Supplied non-boolean values
fail decoding. This metadata flag does not snooze a thread.
Environment capabilities also include optional boolean `threadRestartContinuation`:
true advertises persistence of the opt-in for continuing interrupted threads
after restarts. False and omission are preserved; omission does not advertise
support. Available through environment reads, configuration reads and
configuration snapshots. Supplied non-boolean values fail decoding.
This metadata flag does not configure or trigger continuation.
Environment capabilities also include optional boolean `projectSettingsOverrides`:
true advertises support for resolving project settings overrides. False and
omission are preserved; omission does not advertise support. Available through
environment reads, configuration reads and configuration snapshots. Supplied
non-boolean values fail decoding. This metadata flag does not change settings.
Environment capabilities also include optional boolean `projectProviderInstanceOverrides`:
true advertises support for resolving a project's provider instance overrides.
False and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This metadata flag does not change
provider settings.
Environment capabilities also include optional boolean `projectCloneTracking`:
true advertises support for tracking project clones and streaming their progress.
False and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This metadata flag does not start or
track a clone.
Environment capabilities also include optional boolean `environmentIcon`:
true advertises support for a custom environment icon. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not select or change an icon.
Environment capabilities also include optional boolean `threadAutoSettlement`:
true advertises server evaluation of merge and inactivity settlement without a
client. False and omission are preserved; omission does not advertise support.
Available through environment reads, configuration reads and configuration
snapshots. Supplied non-boolean values fail decoding. This metadata flag does
not change settlement settings or settle a thread.
Environment capabilities also include optional boolean `requiredWorktreeBootstrap`:
true advertises support for required worktree bootstrap. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not enforce bootstrap or change
policy.
Environment capabilities also include optional boolean `commandOutputStreaming`:
true advertises support for streaming command output. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not subscribe to command output.
Environment capabilities also include optional boolean `ignoredFileListing`:
true advertises support for listing ignored files. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not list ignored files.
Provider `installedVersion` is an optional nullable trimmed nonempty string:
the installed CLI version for a local provider with a separate server.
Null means unknown; omission leaves legacy snapshots on `version`.
This metadata is available through configuration reads, provider lists and
configuration streams; it does not enforce a provider version policy.
Provider workspace snapshots expose optional `optionDescriptors` arrays using
the existing boolean/select descriptor union. Omission means no descriptor
snapshot was supplied; an empty array supplies no options. Unknown descriptor
types decode to `{ unknown: true, raw }`; malformed known types fail decoding.
Workspace `slashCommandsPending` is an optional boolean: true marks pending
slash-command discovery; false and omission are preserved without inference.
A pending snapshot can retain the previous slash commands.
Environment capabilities also include optional boolean `databaseStorage`:
true advertises streaming database size and reclaimable space. False and omission
are preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not read database storage.
Environment capabilities include optional boolean `storageCleanup`: true
advertises storage cleanup support. False and omission are preserved; omission
does not advertise support. Available through environment reads, configuration
reads and configuration snapshots. Supplied non-boolean values fail decoding.
This metadata flag does not perform storage cleanup.
Environment capabilities include optional boolean `storageCleanupRun`: true
advertises support for running storage cleanup. False and omission are preserved;
omission does not advertise support. Available through environment reads,
configuration reads and configuration snapshots. Supplied non-boolean values
fail decoding. This metadata flag does not run storage cleanup.
Environment capabilities also include optional boolean `otlpEndpointCheck`:
true advertises support for checking OTLP endpoints for telemetry export settings.
False and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This metadata flag does not check an endpoint.
Environment capabilities also include optional boolean `pullRequestStackActions`:
true advertises support for pull request stack actions. False and omission are
preserved; omission does not advertise support. Available through environment
reads, configuration reads and configuration snapshots. Supplied non-boolean
values fail decoding. This metadata flag does not perform a pull request stack action.
Environment capabilities also include optional boolean `pullRequests`: true
advertises server pull request support. False and omission are preserved; omission
does not advertise support. Available through environment reads, configuration
reads and configuration snapshots. Supplied non-boolean values fail decoding.
This metadata flag performs no pull request operation.
Environment capabilities also include optional boolean `threadStop`:
true advertises support for the upstream thread-stop command. False and
omission are preserved; omission does not advertise support. Supplied
non-boolean values fail decoding. Available through environment reads,
configuration reads and configuration snapshots; unknown fields remain intact.
This metadata flag does not dispatch a command or change `threads.stop`.
Environment capabilities also include optional boolean `serverUpdateThreadContinuation`:
true advertises continuation of running provider turns after a server update.
False and omission are preserved; omission does not advertise support.
Supplied non-boolean values fail decoding. Unknown fields remain intact.
This metadata flag does not start an update, restart the server or continue a turn.

Environment capabilities also include optional `serverSelfUpdate`: `boot-service`,
`respawn` or `desktop-managed` identifies the advertised server update path.
Omission is preserved and advertises no update path. Unknown strings are preserved
for forward compatibility; supplied non-string values fail decoding. Available
through environment reads, configuration reads and configuration snapshots.
This metadata does not start an update or restart a server or desktop app.

Environment capabilities also include optional boolean `serverSelfUpdateProgress`:
true advertises streaming self-update progress before restart acknowledgement.
False and omission are preserved; omission does not advertise streaming support.
Available through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This metadata flag does not start
an update, subscribe to progress or restart the server.
Environment capabilities also include optional boolean `desktopAppUpdate`:
true advertises a desktop app update through the supervising desktop app.
False and omission are preserved; omission does not advertise support. Available
through environment reads, configuration reads and configuration snapshots.
Supplied non-boolean values fail decoding. This metadata flag does not update
or restart the desktop app or server.
Environment capabilities also include optional boolean `agentActivityPublishing`:
true reports that agent activity publishing is enabled and relay link credentials
are configured. False and omission are preserved; older servers can omit this
field while still publishing. Available through environment reads, configuration
reads and configuration snapshots. Supplied non-boolean values fail decoding.
This metadata flag does not configure or publish agent activity.
`watchDatabaseStorage` follows `server.getDatabaseStorage`: each item is the
state database's `databaseBytes`, `reclaimableBytes`, `incrementalVacuumEnabled`
and `compactCommand`, or `null` until the server first reads the file. The
numbers are finite without an integer or sign bound and `compactCommand` is a
plain string; all four fields are required and unknown fields are preserved.
A malformed item is delivered as a decode error and later items continue.
Returning early or aborting the signal ends the subscription. Watching does not
reclaim space or run the compact command.

Environment capabilities also include optional booleans `sideChats`,
`threadForceStop`, `localServerStop` and `desktopAppChannelSwitch`. Omission is
preserved and advertises no support. The descriptor exposes optional
`databaseMigration`, the highest migration that the server database holds.
Configuration reads expose optional `secretProviderSettings` and `secretReferences`,
and `observability` exposes the optional source and variable of each OTLP endpoint.
A settings endpoint has a null variable. These flags and fields do not change a setting.

With `pastedSecretReferences`, `secrets.storePasted` can read a configured
secret provider once and write an owner-only file. Sending a reference needs
`orchestration:operate` and `providers:manage`.

**Kind**: global class

- [ServerApi](#ServerApi)
  - [.probe()](#ServerApi+probe)
  - [.getConfig()](#ServerApi+getConfig)
  - [.getSettings()](#ServerApi+getSettings)
  - [.getWrappedHistory()](#ServerApi+getWrappedHistory)
  - [.reportClientError()](#ServerApi+reportClientError)
  - [.setTelemetryTier()](#ServerApi+setTelemetryTier)
  - [.refreshProviders()](#ServerApi+refreshProviders)
  - [.getProviderRuntimeModeLimits()](#ServerApi+getProviderRuntimeModeLimits)
  - [.getNpmRelease()](#ServerApi+getNpmRelease)
  - [.prepareTriage()](#ServerApi+prepareTriage)
  - [.watchConfig()](#ServerApi+watchConfig)
  - [.watchLifecycle()](#ServerApi+watchLifecycle)
  - [.watchDatabaseStorage()](#ServerApi+watchDatabaseStorage)
  - [.environment()](#ServerApi+environment)
  - [.providers()](#ServerApi+providers)
  - [.providerStatus()](#ServerApi+providerStatus)
  - [.usageSummary()](#ServerApi+usageSummary)
  - [.findModel()](#ServerApi+findModel)

<a name="ServerApi+probe"></a>

### serverApi.probe()

Probe server health through RPC.

```ts
async probe(signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+getConfig"></a>

### serverApi.getConfig()

Read server configuration, including provider instances and models.

```ts
getConfig(signal?: AbortSignal): Promise<RpcSuccess<RpcMethods, "server.getConfig">>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+getSettings"></a>

### serverApi.getSettings()

Read server settings, which the server serves as part of its configuration.

```ts
async getSettings(signal?: AbortSignal): Promise<ServerSettings>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+getWrappedHistory"></a>

### serverApi.getWrappedHistory()

Read this host's annual activity and estimated API-price spend when the server advertises `wrappedHistory`. Requires `diagnostics:read` and `orchestration:read`. Rows use indexes into `threads` and `models`. The server can fetch public model prices when its cached table is stale and omits `spend` when rates are unavailable.

```ts
getWrappedHistory(
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "server.getWrappedHistory">>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+reportClientError"></a>

### serverApi.reportClientError()

Report a web or desktop error with `orchestration:read`. Pass an error class as `errorTag`. At Full telemetry the server can queue the error class and app frames for delivery to T3 Code. The result is false below Full or when the server throttles a repeat.

```ts
reportClientError(
    input: RpcPayload<RpcMethods, "server.reportClientError">,
    signal?: AbortSignal,
  ): Promise<boolean>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+setTelemetryTier"></a>

### serverApi.setTelemetryTier()

Save the host's telemetry choice with `settings:write` when the server advertises `telemetryTiers`. The server drops queued data the lower tier disallows. Set `raise` after the user opts into more data being sent from this host. A successful call can return the previous status when the host skips the write. Compare `configuredTier` with the requested tier. An environment or policy lock yields `TelemetryLockedError`.

```ts
setTelemetryTier(
    input: RpcPayload<RpcMethods, "server.setTelemetryTier">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "server.setTelemetryTier">>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+refreshProviders"></a>

### serverApi.refreshProviders()

Refresh the selected provider instances. `reloadSecrets` reads secret
references again and can prompt on the host. `workspaceSnapshotsOnDemand`
replies without snapshots or, with `instanceId` and `cwd`, with only that
instance's snapshot of that folder and empty `models`, `slashCommands` and
`skills`. `usageLimitsCommand` adds /usage-limits to that reply.
`providerCatalogsOnDemand` replies with the machine catalog as a pending
snapshot when the workspace scan fails. `modelCatalogOnly` refetches a stale
model manifest and ignores the other fields; `watchConfig` carries the result.

```ts
refreshProviders(
    input: RpcPayload<RpcMethods, "server.refreshProviders"> = {},
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "server.refreshProviders">>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+getProviderRuntimeModeLimits"></a>

### serverApi.getProviderRuntimeModeLimits()

Read the provider runtime modes that settings make unavailable in a workspace.

```ts
getProviderRuntimeModeLimits(
    input: RpcPayload<RpcMethods, "server.getProviderRuntimeModeLimits">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "server.getProviderRuntimeModeLimits">>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+getNpmRelease"></a>

### serverApi.getNpmRelease()

Find a `t3` release in the npm registry that the server is configured to use.
`spec` is `latest`, `nightly` or an exact version. Resolves to `null` when
there is no such release, and fails with `ServerNpmReleaseError` when the
lookup cannot complete. Servers that advertise `npmReleaseLookup` answer it.

```ts
getNpmRelease(
    input: RpcPayload<RpcMethods, "server.getNpmRelease">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "server.getNpmRelease">>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+prepareTriage"></a>

### serverApi.prepareTriage()

Write triage session files on the server and get composer text that links
them, for a new thread. The server also starts to clone the T3 Code source in
its own folder when it can. `client` names this client in the session.
Servers that advertise `triage` answer it.

```ts
prepareTriage(
    input: RpcPayload<RpcMethods, "server.prepareTriage">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "server.prepareTriage">>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+watchConfig"></a>

### serverApi.watchConfig()

Watch configuration changes with inline model options. Decode failures remain stream items.

Use `serverConfigSnapshotDigest` with the same subscription options to reuse a full snapshot. If stock replies with `snapshotUnchanged`, apply it to the cached config with `expandSnapshotUnchangedConfig`.

```ts
async *watchConfig(
    options: WatchServerConfigOptions = {},
  ): AsyncIterable<DecodedStreamItem<ServerConfigWatchEvent>>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+watchLifecycle"></a>

### serverApi.watchLifecycle()

Subscribe to server lifecycle events.

```ts
watchLifecycle(
    options: WatchServerLifecycleOptions = {},
  ): AsyncIterable<DecodedStreamItem<RpcSuccess<RpcMethods, "subscribeServerLifecycle">>>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+watchDatabaseStorage"></a>

### serverApi.watchDatabaseStorage()

Follow the state database's size and reclaimable space; decode failures remain stream items.

```ts
watchDatabaseStorage(
    options: WatchDatabaseStorageOptions = {},
  ): AsyncIterable<DecodedStreamItem<RpcSuccess<RpcMethods, "server.getDatabaseStorage">>>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+environment"></a>

### serverApi.environment()

Read the public environment descriptor over HTTP.

```ts
environment(signal?: AbortSignal): Promise<ExecutionEnvironmentDescriptorType>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+providers"></a>

### serverApi.providers()

List configured provider instances.

```ts
async providers(signal?: AbortSignal): Promise<ServerProvider[]>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+providerStatus"></a>

### serverApi.providerStatus()

Current provider records with auth, installation, availability and usage
limits, from the live configuration. `instanceId` selects one instance
exactly; an unknown id yields an empty list. Reading does not log in,
install, refresh or consume reset credits.

```ts
async providerStatus(instanceId?: string, signal?: AbortSignal): Promise<ServerProvider[]>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+usageSummary"></a>

### serverApi.usageSummary()

Historical token usage and cost from provider transcripts (diagnostics:read).
Buckets keep provider, model and cost source; sources report scan status.
The result has no grand total: costs from different sources, and tokens
of different kinds, are not added together. `modelFilter` keeps or drops
records by provider and original model id; settings `usageModelFilter`
holds the filter a user saved, and the result echoes the filter applied.

```ts
usageSummary(input: UsageSummaryInput, signal?: AbortSignal): Promise<UsageSummary>;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="ServerApi+findModel"></a>

### serverApi.findModel()

Find a provider model by slug or alias; return undefined when absent.

```ts
async findModel(
    instanceId: string,
    model: string,
  ): Promise<
    { readonly provider: ServerProvider; readonly model: ServerProviderModel } | undefined
  >;
```

**Kind**: instance method of [<code>ServerApi</code>](#ServerApi)  
<a name="VcsApi"></a>

## VcsApi

Repository references, worktrees and status. A failed Git command rejects
with a `T3RpcError` whose `GitCommandError` record can carry optional
`reason`: a growing set of Git failure tags such as `branch_already_exists`
or `ref_not_found`. Omission means the server did not recognise the cause;
an unknown reason string is preserved.

With `reviewFileGroups`, call `review.getDiffPreview` with `files` and
`filesystem:read` to read patches for up to 32 files of one comparison.

**Kind**: global class

- [VcsApi](#VcsApi)
  - [.listRefs()](#VcsApi+listRefs)
  - [.status()](#VcsApi+status)
  - [.createWorktree()](#VcsApi+createWorktree)
  - [.removeWorktree()](#VcsApi+removeWorktree)
  - [.createRef()](#VcsApi+createRef)
  - [.switchRef()](#VcsApi+switchRef)
  - [.watchStatus()](#VcsApi+watchStatus)

<a name="VcsApi+listRefs"></a>

### vcsApi.listRefs()

List repository references. The optional boolean `isAtRepositoryRoot`
reports whether `cwd` is the repository root. Omission does not mean false.
Each reference can include `upstreamRef`, an optional trimmed nonempty string
containing the full Git ref (for example `refs/remotes/origin/main`).
The field can be omitted; callers must handle omission.

```ts
listRefs(
    input: RpcPayload<RpcMethods, "vcs.listRefs">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "vcs.listRefs">>;
```

**Kind**: instance method of [<code>VcsApi</code>](#VcsApi)  
<a name="VcsApi+status"></a>

### vcsApi.status()

Refresh repository status. `workingTree.rootPath` is an optional nonempty
string containing the absolute worktree root on the server environment.
Each `workingTree.files[].path` is relative to that root. Paths preserve
whitespace; the root is omitted when the server cannot resolve it.
`localOnly` refreshes only the local state and does not contact the remote.

```ts
status(
    input: RpcPayload<RpcMethods, "vcs.refreshStatus"> & { omitResult?: false | undefined },
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "vcs.refreshStatus">>;
```

**Kind**: instance method of [<code>VcsApi</code>](#VcsApi)  
<a name="VcsApi+createWorktree"></a>

### vcsApi.createWorktree()

Create a worktree in the server's managed folder with `source-control:write`. Supply `path: null`.
With `createWorktreeAhead`, `ahead: true` prepares a checkout and waits for use or cleanup.
`startFromOrigin: true` on that request can fetch from the branch's upstream remote or origin.

```ts
createWorktree(
    input: RpcPayload<RpcMethods, "vcs.createWorktree">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "vcs.createWorktree">>;
```

**Kind**: instance method of [<code>VcsApi</code>](#VcsApi)  
<a name="VcsApi+removeWorktree"></a>

### vcsApi.removeWorktree()

Remove a worktree through the server.

```ts
removeWorktree(
    input: RpcPayload<RpcMethods, "vcs.removeWorktree">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "vcs.removeWorktree">>;
```

**Kind**: instance method of [<code>VcsApi</code>](#VcsApi)  
<a name="VcsApi+createRef"></a>

### vcsApi.createRef()

Create a repository reference.

```ts
createRef(
    input: RpcPayload<RpcMethods, "vcs.createRef">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "vcs.createRef">>;
```

**Kind**: instance method of [<code>VcsApi</code>](#VcsApi)  
<a name="VcsApi+switchRef"></a>

### vcsApi.switchRef()

Switch the selected repository reference.

```ts
switchRef(
    input: RpcPayload<RpcMethods, "vcs.switchRef">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "vcs.switchRef">>;
```

**Kind**: instance method of [<code>VcsApi</code>](#VcsApi)  
<a name="VcsApi+watchStatus"></a>

### vcsApi.watchStatus()

Subscribe to repository status changes. Local status in snapshots and updates
carries the same optional `workingTree.rootPath` contract as `status`:
the absolute server-side root for relative file paths, omitted if unresolved.

```ts
watchStatus(
    input: RpcPayload<RpcMethods, "subscribeVcsStatus">,
    options?: { readonly signal?: AbortSignal },
  ): AsyncIterable<DecodedStreamItem<RpcSuccess<RpcMethods, "subscribeVcsStatus">>>;
```

**Kind**: instance method of [<code>VcsApi</code>](#VcsApi)  
<a name="ScheduledTasksApi"></a>

## ScheduledTasksApi

Scheduled tasks: interval, fixed-time, one-time and webhook triggers that
start agent runs. A one-time trigger needs the `oneTimeSchedules` capability.
Reading needs orchestration:read; the server removes webhook endpoints
from a reader's results. Mutations, webhook endpoints and delivery records
need orchestration:operate. Signing secrets are write-only.

**Kind**: global class

- [ScheduledTasksApi](#ScheduledTasksApi)
  - [.list()](#ScheduledTasksApi+list)
  - [.get()](#ScheduledTasksApi+get)
  - [.upsert()](#ScheduledTasksApi+upsert)
  - [.update()](#ScheduledTasksApi+update)
  - [.validateTarget()](#ScheduledTasksApi+validateTarget)
  - [.setEnabled()](#ScheduledTasksApi+setEnabled)
  - [.delete()](#ScheduledTasksApi+delete)
  - [.runNow()](#ScheduledTasksApi+runNow)
  - [.rotateWebhookToken()](#ScheduledTasksApi+rotateWebhookToken)
  - [.listWebhookDeliveries()](#ScheduledTasksApi+listWebhookDeliveries)
  - [.getWebhookDelivery()](#ScheduledTasksApi+getWebhookDelivery)
  - [.watch()](#ScheduledTasksApi+watch)
  - [.webhookEndpoint()](#ScheduledTasksApi+webhookEndpoint)

<a name="ScheduledTasksApi+list"></a>

### scheduledTasksApi.list()

Every task this client can decode; a task with an unfamiliar shape is left out.

```ts
async list(signal?: AbortSignal): Promise<ScheduledTask[]>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="ScheduledTasksApi+get"></a>

### scheduledTasksApi.get()

One task, or undefined when no task has `id`.

```ts
async get(id: ScheduledTaskId, signal?: AbortSignal): Promise<ScheduledTask | undefined>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="ScheduledTasksApi+upsert"></a>

### scheduledTasksApi.upsert()

Create a task, or replace one by `id`, with the server's upsert semantics.
Requires `orchestration:operate`. A `gateScript` runs before each timed occurrence and must exit zero for it to proceed.
Check `environment.capabilities.scheduledTaskGateScripts` first. Older servers without this capability ignore the gate and proceed with timed runs.
Omit the script to keep the stored one, or pass null to clear it. Manual runs and webhook deliveries bypass the gate.
For a task that continues a thread, sendMode "auto" allows a later delivery to steer an eligible active run.
Omit sendMode to keep the stored mode or default to "queue" for a new task.
Stock 0.1.18 records `createdFrom` on creation and keeps it on subsequent saves.

```ts
async upsert(input: ScheduledTaskUpsertInput, signal?: AbortSignal): Promise<ScheduledTask>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="ScheduledTasksApi+update"></a>

### scheduledTasksApi.update()

Change the given properties of an existing task and keep the rest. This
reads the task and then saves it with `requireExisting: true`; a task
deleted in between fails, and a concurrent edit can be overwritten. Pass null to clear a gate.
Requires orchestration:read and orchestration:operate. Pass sendMode to change future delivery to a continuing thread.

```ts
async update(
    id: ScheduledTaskId,
    patch: ScheduledTaskPatch,
    signal?: AbortSignal,
  ): Promise<ScheduledTask>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="ScheduledTasksApi+validateTarget"></a>

### scheduledTasksApi.validateTarget()

Check that an existing target thread belongs to the selected project.
A null or omitted thread starts a new thread per run and needs no read.
Bound threads use orchestration:read; missing threads, permission errors
and cancellation propagate. Native upsert remains a thin operate-only call.

```ts
async validateTarget(input: ScheduledTaskTarget, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="ScheduledTasksApi+setEnabled"></a>

### scheduledTasksApi.setEnabled()

Enable or disable a task without changing its execution settings.

```ts
async setEnabled(
    id: ScheduledTaskId,
    enabled: boolean,
    signal?: AbortSignal,
  ): Promise<ScheduledTask>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="ScheduledTasksApi+delete"></a>

### scheduledTasksApi.delete()

Delete a scheduled task through the server's native mutation.

```ts
async delete(id: ScheduledTaskId, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="ScheduledTasksApi+runNow"></a>

### scheduledTasksApi.runNow()

Start a run now. The server refuses webhook tasks and a task that is already running.

```ts
async runNow(id: ScheduledTaskId, signal?: AbortSignal): Promise<ScheduledTask>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="ScheduledTasksApi+rotateWebhookToken"></a>

### scheduledTasksApi.rotateWebhookToken()

Replace a webhook task's URL token; the previous URL stops working.

```ts
async rotateWebhookToken(id: ScheduledTaskId, signal?: AbortSignal): Promise<ScheduledTask>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="ScheduledTasksApi+listWebhookDeliveries"></a>

### scheduledTasksApi.listWebhookDeliveries()

Recorded webhook requests; outcomes newer than this client stay strings.

```ts
async listWebhookDeliveries(
    id: ScheduledTaskId,
    signal?: AbortSignal,
  ): Promise<ScheduledTaskWebhookDeliverySummary[]>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="ScheduledTasksApi+getWebhookDelivery"></a>

### scheduledTasksApi.getWebhookDelivery()

Read one webhook request's diagnostic record, including its body and headers.

```ts
async getWebhookDelivery(
    id: ScheduledTaskId,
    deliveryId: ScheduledTaskWebhookDeliveryId,
    signal?: AbortSignal,
  ): Promise<ScheduledTaskWebhookDelivery>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="ScheduledTasksApi+watch"></a>

### scheduledTasksApi.watch()

The full task list now and after every change; decode failures remain stream items.

```ts
watch(
    options: WatchScheduledTasksOptions = {},
  ): AsyncIterable<DecodedStreamItem<ScheduledTaskListResult>>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="ScheduledTasksApi+webhookEndpoint"></a>

### scheduledTasksApi.webhookEndpoint()

A webhook task's endpoint. A missing task fails as not found and another
trigger type as a precondition. A caller without orchestration:operate
fails with insufficient scope; the endpoint is never reconstructed.

```ts
async webhookEndpoint(
    id: ScheduledTaskId,
    signal?: AbortSignal,
  ): Promise<ScheduledTaskWebhookEndpointInfo>;
```

**Kind**: instance method of [<code>ScheduledTasksApi</code>](#ScheduledTasksApi)  
<a name="TerminalApi"></a>

## TerminalApi

Server terminal operations and event streams.
`attach` accepts optional boolean `resume`. With `resume: true`, resubscriptions
preserve closed, exited and evicted terminals instead of restarting them,
even when `restartIfNotRunning: true`. Unknown terminal IDs can recover when
`cwd` is supplied, including after a server restart. Omission and `false`
retain ordinary attach behavior; unknown IDs without `cwd` fail lookup.

**Kind**: global class

- [TerminalApi](#TerminalApi)
  - [.open()](#TerminalApi+open)
  - [.attach()](#TerminalApi+attach)
  - [.write()](#TerminalApi+write)
  - [.resize()](#TerminalApi+resize)
  - [.close()](#TerminalApi+close)
  - [.observe()](#TerminalApi+observe)
  - [.watchMetadata()](#TerminalApi+watchMetadata)
  - [.list()](#TerminalApi+list)
  - [.read()](#TerminalApi+read)

<a name="TerminalApi+open"></a>

### terminalApi.open()

Open a server terminal.

```ts
open(
    input: RpcPayload<RpcMethods, "terminal.open">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "terminal.open">>;
```

**Kind**: instance method of [<code>TerminalApi</code>](#TerminalApi)  
<a name="TerminalApi+attach"></a>

### terminalApi.attach()

Attach to a terminal output stream.

```ts
attach(
    input: RpcPayload<RpcMethods, "terminal.attach">,
    options?: { readonly signal?: AbortSignal },
  ): AsyncIterable<DecodedStreamItem<RpcSuccess<RpcMethods, "terminal.attach">>>;
```

**Kind**: instance method of [<code>TerminalApi</code>](#TerminalApi)  
<a name="TerminalApi+write"></a>

### terminalApi.write()

Write input to a server terminal. A snapshot with `supportsConditionalWrites`
allows `expectedPid` to guard a write against a terminal restart. A mismatch
fails with `TerminalProcessChangedError`. Use `bracketedPaste` or `plainWrite`
to mark the phases of an input sent in chunks.

```ts
write(
    input: RpcPayload<RpcMethods, "terminal.write">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "terminal.write">>;
```

**Kind**: instance method of [<code>TerminalApi</code>](#TerminalApi)  
<a name="TerminalApi+resize"></a>

### terminalApi.resize()

Resize a server terminal.

```ts
resize(
    input: RpcPayload<RpcMethods, "terminal.resize">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "terminal.resize">>;
```

**Kind**: instance method of [<code>TerminalApi</code>](#TerminalApi)  
<a name="TerminalApi+close"></a>

### terminalApi.close()

Close a server terminal.

```ts
close(
    input: RpcPayload<RpcMethods, "terminal.close">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "terminal.close">>;
```

**Kind**: instance method of [<code>TerminalApi</code>](#TerminalApi)  
<a name="TerminalApi+observe"></a>

### terminalApi.observe()

Follow one terminal without starting it: a `snapshot` with its retained history,
then output and state events. Needs only `terminal:read`. An unknown terminal fails
with `TerminalSessionLookupError`.

```ts
observe(
    input: RpcPayload<RpcMethods, "terminal.observe">,
    options?: { readonly signal?: AbortSignal },
  ): AsyncIterable<DecodedStreamItem<RpcSuccess<RpcMethods, "terminal.observe">>>;
```

**Kind**: instance method of [<code>TerminalApi</code>](#TerminalApi)  
<a name="TerminalApi+watchMetadata"></a>

### terminalApi.watchMetadata()

Follow every terminal: a `snapshot` of all of them, then `upsert` and `remove` events.

```ts
watchMetadata(options?: {
    readonly signal?: AbortSignal;
  }): AsyncIterable<DecodedStreamItem<RpcSuccess<RpcMethods, "subscribeTerminalMetadata">>>;
```

**Kind**: instance method of [<code>TerminalApi</code>](#TerminalApi)  
<a name="TerminalApi+list"></a>

### terminalApi.list()

Every terminal the server keeps, from the first metadata snapshot.

```ts
async list(signal?: AbortSignal): Promise<TerminalSummary[]>;
```

**Kind**: instance method of [<code>TerminalApi</code>](#TerminalApi)  
<a name="TerminalApi+read"></a>

### terminalApi.read()

One terminal's current snapshot, with the history the server retains. Does not
start or attach to the terminal. An unknown terminal fails with
`TerminalSessionLookupError`.

```ts
async read(
    input: RpcPayload<RpcMethods, "terminal.observe">,
    signal?: AbortSignal,
  ): Promise<TerminalSessionSnapshot>;
```

**Kind**: instance method of [<code>TerminalApi</code>](#TerminalApi)  
<a name="DiagnosticsApi"></a>

## DiagnosticsApi

Read-only views of the server's own health: trace summaries, its backend processes,
host resources, resource history and the latest storage cleanup report. None of
these signal a process, run a cleanup or restart the resource monitor; those stay
on `client.rpc`. Trace causes, log messages and command lines are text that other
programs wrote, and can hold host paths.

**Kind**: global class

- [DiagnosticsApi](#DiagnosticsApi)
  - [.traces()](#DiagnosticsApi+traces)
  - [.processes()](#DiagnosticsApi+processes)
  - [.hostResources()](#DiagnosticsApi+hostResources)
  - [.resourceHistory()](#DiagnosticsApi+resourceHistory)
  - [.storageCleanupReport()](#DiagnosticsApi+storageCleanupReport)

<a name="DiagnosticsApi+traces"></a>

### diagnosticsApi.traces()

Span and failure summaries from the server's trace files (diagnostics:read). A
read failure keeps the partial counts and sets `error`.

```ts
traces(signal?: AbortSignal): Promise<ServerTraceDiagnosticsResult>;
```

**Kind**: instance method of [<code>DiagnosticsApi</code>](#DiagnosticsApi)  
<a name="DiagnosticsApi+processes"></a>

### diagnosticsApi.processes()

The server's signalable descendants, with CPU and memory (diagnostics:read):
child processes and the root processes of agents and terminals. The server
process itself is not in `processes` or the totals; `resourceHistory` covers it.

```ts
processes(signal?: AbortSignal): Promise<ServerProcessDiagnosticsResult>;
```

**Kind**: instance method of [<code>DiagnosticsApi</code>](#DiagnosticsApi)  
<a name="DiagnosticsApi+hostResources"></a>

### diagnosticsApi.hostResources()

CPU and memory of the server host (orchestration:read).

```ts
hostResources(signal?: AbortSignal): Promise<HostResourcesSnapshot>;
```

**Kind**: instance method of [<code>DiagnosticsApi</code>](#DiagnosticsApi)  
<a name="DiagnosticsApi+resourceHistory"></a>

### diagnosticsApi.resourceHistory()

Resource use of the server's processes over `windowMs`, in buckets of
`bucketMs`, with the top processes and monitor health (diagnostics:read).

```ts
resourceHistory(
    input: ResourceTelemetryHistoryInput,
    signal?: AbortSignal,
  ): Promise<ResourceTelemetryHistory>;
```

**Kind**: instance method of [<code>DiagnosticsApi</code>](#DiagnosticsApi)  
<a name="DiagnosticsApi+storageCleanupReport"></a>

### diagnosticsApi.storageCleanupReport()

The latest storage cleanup report, or `null` before the first cleanup
(orchestration:read). Reads the first item of the report stream and closes it.

```ts
storageCleanupReport(signal?: AbortSignal): Promise<StorageCleanupReportUpdate>;
```

**Kind**: instance method of [<code>DiagnosticsApi</code>](#DiagnosticsApi)  
<a name="LocalServersApi"></a>

## LocalServersApi

The local servers that the server's preview discovery finds on its host: listeners
that it attributes to a thread terminal (`terminal`) or to the agent of a thread
(`agent`), of every thread, plus each configured URL that answers as a web server,
which can have no owner. Process names are text that other programs chose.

**Kind**: global class

- [LocalServersApi](#LocalServersApi)
  - [.watch()](#LocalServersApi+watch)
  - [.list()](#LocalServersApi+list)
  - [.stop()](#LocalServersApi+stop)

<a name="LocalServersApi+watch"></a>

### localServersApi.watch()

Follow the listeners (orchestration:read): a fresh scan, then each change. The
server also probes `configuredUrls`.

```ts
watch(
    input: SubscribeDiscoveredLocalServersInput = {},
    options?: { readonly signal?: AbortSignal },
  ): AsyncIterable<DecodedStreamItem<DiscoveredLocalServerList>>;
```

**Kind**: instance method of [<code>LocalServersApi</code>](#LocalServersApi)  
<a name="LocalServersApi+list"></a>

### localServersApi.list()

The listeners of one fresh scan (orchestration:read), from the first watch item.

```ts
list(
    input: SubscribeDiscoveredLocalServersInput = {},
    signal?: AbortSignal,
  ): Promise<DiscoveredLocalServerList>;
```

**Kind**: instance method of [<code>LocalServersApi</code>](#LocalServersApi)  
<a name="LocalServersApi+stop"></a>

### localServersApi.stop()

Stop a listener's process group (terminal:operate): SIGTERM, then SIGKILL after a
grace period. The server scans again and signals only a listener with this pid and
port that it attributes to a terminal or an agent; otherwise it fails with
`PreviewStopLocalServerError` reason `not-found`. A process group shared with the
server fails with reason `shared-group`.

```ts
async stop(input: PreviewStopLocalServerInput, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>LocalServersApi</code>](#LocalServersApi)  
<a name="PeerLinksApi"></a>

## PeerLinksApi

Links from this environment to other T3 Code environments (peers), so that
its agents can work there. `capabilities.peerLinks` advertises them. A
refusal rejects with a `T3RpcError` whose `PeerLinkError` record has a
`reason` such as `disabled`, `pairing_rejected`, `self` or `unreachable`.
Stock 0.1.16 enables linking by default. A managed policy can prevent links
from being made or used. Stock 0.1.15 needed `linkedEnvironmentsEnabled`
on both servers.

**Kind**: global class

- [PeerLinksApi](#PeerLinksApi)
  - [.list()](#PeerLinksApi+list)
  - [.link()](#PeerLinksApi+link)
  - [.unlink()](#PeerLinksApi+unlink)
  - [.answerRequest()](#PeerLinksApi+answerRequest)

<a name="PeerLinksApi+list"></a>

### peerLinksApi.list()

List the links with their current status. The server checks each peer. Needs `access:read`.

```ts
async list(signal?: AbortSignal): Promise<readonly PeerLinkSummary[]>;
```

**Kind**: instance method of [<code>PeerLinksApi</code>](#PeerLinksApi)  
<a name="PeerLinksApi+link"></a>

### peerLinksApi.link()

Link a peer with a pairing code from that peer. The code must carry the
scopes of `access`. Linking a peer again replaces its link. Needs `access:write`.

```ts
link(
    input: RpcPayload<RpcMethods, "peerLinks.link">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "peerLinks.link">>;
```

**Kind**: instance method of [<code>PeerLinksApi</code>](#PeerLinksApi)  
<a name="PeerLinksApi+unlink"></a>

### peerLinksApi.unlink()

Remove a link; return whether one was removed. Needs `access:write`.

```ts
async unlink(environmentId: EnvironmentId, signal?: AbortSignal): Promise<boolean>;
```

**Kind**: instance method of [<code>PeerLinksApi</code>](#PeerLinksApi)  
<a name="PeerLinksApi+answerRequest"></a>

### peerLinksApi.answerRequest()

Answer an agent's `link_request` turn item: `link`, `use-existing` or
`decline`. A link that the peer refuses resolves, and the turn item records
it as `failed`. A request that is gone or already answered rejects with a
`PeerLinkRequestError` record. Its reason `record_failed` can come after the
link was made, so check `list` after it. A `link` answer that names an
environment, to a request that an older server recorded with both `url` and
`environmentId`, ends `failed`: ask for the link again. Needs `access:write`.

```ts
answerRequest(
    input: RpcPayload<RpcMethods, "peerLinks.answerRequest">,
    signal?: AbortSignal,
  ): Promise<void>;
```

**Kind**: instance method of [<code>PeerLinksApi</code>](#PeerLinksApi)  
<a name="GuestSharesApi"></a>

## GuestSharesApi

Guest links to a thread: one unauthenticated browser watches the thread over
T3 Connect and proposes messages that the owner sends or dismisses. The thread
record's `guestShare` holds the share, and a shell row's
`pendingGuestMessageCount` counts the waiting messages. The server setting
`guestSharingEnabled` is off by default. Off, `create` rejects with `disabled`
and existing links pause.

**Kind**: global class

- [GuestSharesApi](#GuestSharesApi)
  - [.create()](#GuestSharesApi+create)
  - [.close()](#GuestSharesApi+close)
  - [.sendMessage()](#GuestSharesApi+sendMessage)
  - [.dismissMessage()](#GuestSharesApi+dismissMessage)

<a name="GuestSharesApi+create"></a>

### guestSharesApi.create()

Open a 24 hour guest link. It replaces the thread's earlier link. The `url`
holds the guest's credential, so treat it as a secret. A refusal rejects with
a `T3RpcError` whose `GuestShareCreateError` record has a `reason`, such as
`disabled` or `connect_unavailable`. Needs `access:write`. Starting with T3 Code 0.1.12,
the server also requires `orchestration:read`. The local check requires
only `access:write` so it also works with T3 Code 0.1.11.

```ts
create(threadId: ThreadId, signal?: AbortSignal): Promise<GuestShareCreateResult>;
```

**Kind**: instance method of [<code>GuestSharesApi</code>](#GuestSharesApi)  
<a name="GuestSharesApi+close"></a>

### guestSharesApi.close()

Revoke the thread's link. Resolves when the thread has no link.

```ts
async close(threadId: ThreadId, signal?: AbortSignal): Promise<void>;
```

**Kind**: instance method of [<code>GuestSharesApi</code>](#GuestSharesApi)  
<a name="GuestSharesApi+sendMessage"></a>

### guestSharesApi.sendMessage()

Send a pending guest message to the agent, after any active run. The server
uses the guest's text and files, and names the guest in the text that the
agent reads. Returns the id of the new user message. A message that is not
pending rejects.

```ts
async sendMessage(
    threadId: ThreadId,
    guestMessageId: GuestMessageId,
    signal?: AbortSignal,
  ): Promise<MessageId>;
```

**Kind**: instance method of [<code>GuestSharesApi</code>](#GuestSharesApi)  
<a name="GuestSharesApi+dismissMessage"></a>

### guestSharesApi.dismissMessage()

Dismiss a pending guest message. A message that is not pending rejects.

```ts
async dismissMessage(
    threadId: ThreadId,
    guestMessageId: GuestMessageId,
    signal?: AbortSignal,
  ): Promise<void>;
```

**Kind**: instance method of [<code>GuestSharesApi</code>](#GuestSharesApi)  
<a name="CommandDispatcher"></a>

## CommandDispatcher

Validated orchestration dispatch and bookkeeping ids.

**Kind**: global class

- [CommandDispatcher](#CommandDispatcher)
  - [.newCommandId()](#CommandDispatcher+newCommandId)
  - [.newMessageId()](#CommandDispatcher+newMessageId)
  - [.newThreadId()](#CommandDispatcher+newThreadId)
  - [.newProjectId()](#CommandDispatcher+newProjectId)
  - [.now()](#CommandDispatcher+now)
  - [.dispatch()](#CommandDispatcher+dispatch)

<a name="CommandDispatcher+newCommandId"></a>

### commandDispatcher.newCommandId()

Generate a fresh command ID for a new operation.

```ts
newCommandId(): CommandId;
```

**Kind**: instance method of [<code>CommandDispatcher</code>](#CommandDispatcher)  
<a name="CommandDispatcher+newMessageId"></a>

### commandDispatcher.newMessageId()

Generate a message id.

```ts
newMessageId(): MessageId;
```

**Kind**: instance method of [<code>CommandDispatcher</code>](#CommandDispatcher)  
<a name="CommandDispatcher+newThreadId"></a>

### commandDispatcher.newThreadId()

Generate a thread id.

```ts
newThreadId(): ThreadId;
```

**Kind**: instance method of [<code>CommandDispatcher</code>](#CommandDispatcher)  
<a name="CommandDispatcher+newProjectId"></a>

### commandDispatcher.newProjectId()

Generate a project id.

```ts
newProjectId(): ProjectId;
```

**Kind**: instance method of [<code>CommandDispatcher</code>](#CommandDispatcher)  
<a name="CommandDispatcher+now"></a>

### commandDispatcher.now()

Return the current timestamp in ISO format.

```ts
now(): string;
```

**Kind**: instance method of [<code>CommandDispatcher</code>](#CommandDispatcher)  
<a name="CommandDispatcher+dispatch"></a>

### commandDispatcher.dispatch()

Validate and dispatch one orchestration command.

```ts
async dispatch(command: OrchestrationV2Command, signal?: AbortSignal): Promise<DispatchResult>;
```

**Kind**: instance method of [<code>CommandDispatcher</code>](#CommandDispatcher)  
<a name="RpcClient"></a>

## RpcClient

Typed RPC calls and streams with scope checks.

**Kind**: global class

- [RpcClient](#RpcClient)
  - [.connection](#RpcClient+connection)
  - [.has()](#RpcClient+has)
  - [.call()](#RpcClient+call)
  - [.stream()](#RpcClient+stream)
  - [.callRaw()](#RpcClient+callRaw)
  - [.streamRaw()](#RpcClient+streamRaw)

<a name="RpcClient+connection"></a>

### rpcClient.connection

The underlying RPC connection for lifecycle inspection.

```ts
get connection(): RpcConnection;
```

**Kind**: instance property of [<code>RpcClient</code>](#RpcClient)  
<a name="RpcClient+has"></a>

### rpcClient.has()

`true` when the table has an entry for `method`.

```ts
has(method: string): method is keyof Table & string;
```

**Kind**: instance method of [<code>RpcClient</code>](#RpcClient)  
<a name="RpcClient+call"></a>

### rpcClient.call()

Validate a typed unary payload and decode its result.

```ts
async call<
    M extends UnaryMethodName<Table>,
    P extends RpcPayload<Table, M> = RpcPayload<Table, M>,
  >(
    method: M,
    payload: P & RpcPayload<Table, M>,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<Table, M, P>>;
```

**Kind**: instance method of [<code>RpcClient</code>](#RpcClient)  
<a name="RpcClient+stream"></a>

### rpcClient.stream()

Stream decoded values; malformed items are yielded as decode errors.

```ts
stream<M extends StreamMethodName<Table>, P extends RpcPayload<Table, M> = RpcPayload<Table, M>>(
    method: M,
    payload: P & RpcPayload<Table, M>,
    options?: RpcStreamOptions,
  ): AsyncIterable<StreamItem<RpcSuccess<Table, M, P>>>;
```

**Kind**: instance method of [<code>RpcClient</code>](#RpcClient)  
<a name="RpcClient+callRaw"></a>

### rpcClient.callRaw()

Any method by tag, no validation, no decoding.

```ts
callRaw(tag: string, payload: unknown, signal?: AbortSignal): Promise<unknown>;
```

**Kind**: instance method of [<code>RpcClient</code>](#RpcClient)  
<a name="RpcClient+streamRaw"></a>

### rpcClient.streamRaw()

Stream an unregistered method without schema validation.

```ts
streamRaw(tag: string, payload: unknown, options?: RpcStreamOptions): AsyncIterable<unknown>;
```

**Kind**: instance method of [<code>RpcClient</code>](#RpcClient)  
<a name="ProfileManager"></a>

## ProfileManager

Named server configuration shared by command-line and MCP consumers.
Config and credential I/O rejects with T3StorageError (code: storage);
transport failures retain connection and rejected credentials retain auth_invalid.

**Kind**: global class

- [ProfileManager](#ProfileManager)
  - [.list()](#ProfileManager+list)
  - [.getCurrent()](#ProfileManager+getCurrent)
  - [.requestWatchDefaults()](#ProfileManager+requestWatchDefaults)
  - [.resolveProfile()](#ProfileManager+resolveProfile)
  - [.resolve()](#ProfileManager+resolve)
  - [.pair()](#ProfileManager+pair)
  - [.setAccessToken()](#ProfileManager+setAccessToken)
  - [.switch()](#ProfileManager+switch)
  - [.logout()](#ProfileManager+logout)

<a name="ProfileManager+list"></a>

### profileManager.list()

List configured servers without loading their credentials.

```ts
async list(): Promise<Profile[]>;
```

**Kind**: instance method of [<code>ProfileManager</code>](#ProfileManager)  
<a name="ProfileManager+getCurrent"></a>

### profileManager.getCurrent()

Return the current profile, or undefined before one is selected.

```ts
async getCurrent(): Promise<Profile | undefined>;
```

**Kind**: instance method of [<code>ProfileManager</code>](#ProfileManager)  
<a name="ProfileManager+requestWatchDefaults"></a>

### profileManager.requestWatchDefaults()

Read the named profile's request watch filters. An absent requestWatch entry gives no filters.

```ts
async requestWatchDefaults(name: string): Promise<RequestWatchFilters>;
```

**Kind**: instance method of [<code>ProfileManager</code>](#ProfileManager)  
**Throws**:

- [<code>T3PreconditionError</code>](#T3PreconditionError) The profile does not exist or its watch defaults are malformed.

<a name="ProfileManager+resolveProfile"></a>

### profileManager.resolveProfile()

Resolve one exact named profile without applying flag or environment overrides.

```ts
async resolveProfile(name: string): Promise<ResolvedProfile>;
```

**Kind**: instance method of [<code>ProfileManager</code>](#ProfileManager)  
**Throws**:

- [<code>T3NotFoundError</code>](#T3NotFoundError) The named profile does not exist.

<a name="ProfileManager+resolve"></a>

### profileManager.resolve()

Resolve flags, environment and current profile into connection options.

```ts
async resolve(options: ProfileResolveOptions = {}): Promise<ResolvedProfile>;
```

**Kind**: instance method of [<code>ProfileManager</code>](#ProfileManager)  
<a name="ProfileManager+pair"></a>

### profileManager.pair()

Exchange a pairing token, then register its profile; first success selects current.

```ts
async pair(
    profile: Profile,
    pairingToken: string,
    options?: ExchangePairingTokenOptions,
  ): Promise<Profile>;
```

**Kind**: instance method of [<code>ProfileManager</code>](#ProfileManager)  
<a name="ProfileManager+setAccessToken"></a>

### profileManager.setAccessToken()

Validate an issued session token, then register its profile.

```ts
async setAccessToken(profile: Profile, token: string): Promise<Profile>;
```

**Kind**: instance method of [<code>ProfileManager</code>](#ProfileManager)  
<a name="ProfileManager+switch"></a>

### profileManager.switch()

Select an existing profile without changing its credentials.

```ts
async switch(name: string): Promise<void>;
```

**Kind**: instance method of [<code>ProfileManager</code>](#ProfileManager)  
<a name="ProfileManager+logout"></a>

### profileManager.logout()

Remove a profile and clear its local credential; does not revoke the server session.

```ts
async logout(name?: string): Promise<void>;
```

**Kind**: instance method of [<code>ProfileManager</code>](#ProfileManager)  
<a name="messageId"></a>

## messageId

The message the snippet is from. Older servers omit it.

**Kind**: global variable  
<a name="runId"></a>

## runId

The run that ignored Stop; the server refuses once a newer run has started.

**Kind**: global variable  
<a name="threadId"></a>

## threadId

The thread runs go to. A new task with no thread starts a new thread per
run. On an existing task, null or omitted keeps a stored one-thread mode and
its thread; set `threadMode: "new_thread"` to leave it.

**Kind**: global variable  
<a name="SPEECH_STREAM_PATH"></a>

## SPEECH\_STREAM\_PATH

The socket path.

**Kind**: global constant  
<a name="SPEECH_STREAM_MAX_CHUNK_BYTES"></a>

## SPEECH\_STREAM\_MAX\_CHUNK\_BYTES

The largest binary audio message the server reads: one second of 16 kHz mono Float32 PCM.

**Kind**: global constant  
<a name="SpeechAudioEncoding"></a>

## SpeechAudioEncoding

Audio sample formats for the live voice socket.

**Kind**: global constant  
<a name="SpeechStreamText"></a>

## SpeechStreamText

The text so far: `committed` does not change again, `tentative` can.

**Kind**: global constant  
<a name="SpeechStreamEvent"></a>

## SpeechStreamEvent

A text message that the server sends. `ready` answers `start`, `update` answers each audio
message, `finished` answers `finish`, and `error` comes before the server closes with 1008.

**Kind**: global constant  
<a name="httpRoutes"></a>

## httpRoutes

Every HTTP route of the target build that has an entry, by upstream group and endpoint name.

**Kind**: global constant  
<a name="SPEECH_MAX_OPTIONS_BYTES"></a>

## SPEECH\_MAX\_OPTIONS\_BYTES

The stock limit in bytes for HTTP options JSON or a speech stream start frame.

**Kind**: global constant  
<a name="DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS"></a>

## DEFAULT\_SPEECH\_TRANSCRIPTION\_OPTIONS

The default recognition preferences, as upstream's clients send them.

**Kind**: global constant  
<a name="THREAD_SEARCH_MAX_LIMIT"></a>

## THREAD\_SEARCH\_MAX\_LIMIT

The server's default and maximum `orchestration.searchThreads` limit.

**Kind**: global constant  
<a name="AuthEnvironmentScope"></a>

## AuthEnvironmentScope

Strict: validates the scopes a caller asks for.

**Kind**: global constant  
<a name="AuthLegacyScopes"></a>

## AuthLegacyScopes

The scopes clients released before granular permissions knew. Servers
report `scopes` filtered to these and the full grant as `permissions`.

**Kind**: global constant  
<a name="AuthWebSocketTicketUse"></a>

## AuthWebSocketTicketUse

A ticket minted for one use is refused on the other route.

**Kind**: global constant  
<a name="AuthBrowserSessionResult"></a>

## AuthBrowserSessionResult

The session token itself is only in the response's HttpOnly cookie.

**Kind**: global constant  
<a name="DpopPrivateJwk"></a>

## DpopPrivateJwk

The P-256 key that a proof-bound session signs with. `d` is the private part.

**Kind**: global constant  
<a name="TARGET_T3_CODE_VERSION"></a>

## TARGET\_T3\_CODE\_VERSION

T3 Code release targeted by this library, independent of the library version.

**Kind**: global constant  
<a name="AuthReviewWriteScope"></a>

## AuthReviewWriteScope

Retained for decoding existing credentials; grants no current RPC access.

**Kind**: global constant  
<a name="SecretRef"></a>

## SecretRef

A one-use handle to a secret the user entered for an agent; the agent never sees the value.

**Kind**: global constant  
<a name="threadId"></a>

## threadId

Brand a trusted string without validation. Use for ids this process generated or already decoded.

**Kind**: global constant  
<a name="HomeWidget"></a>

## HomeWidget

A Home Screen widget and, when known, the thread that last authored it.

**Kind**: global constant  
<a name="HomeWidgetApplyEditsInput"></a>

## HomeWidgetApplyEditsInput

Absolute checkbox and counter values. Stock skips a tap whose position and text no longer match.

**Kind**: global constant  
<a name="ORCHESTRATION_PROTOCOL_VERSION"></a>

## ORCHESTRATION\_PROTOCOL\_VERSION

The orchestration wire protocol this client speaks; the server refuses others.

**Kind**: global constant  
<a name="ORCHESTRATION_PROTOCOL_QUERY_PARAM"></a>

## ORCHESTRATION\_PROTOCOL\_QUERY\_PARAM

Query parameter on the `/ws` upgrade that names the protocol.

**Kind**: global constant  
<a name="ORCHESTRATION_PROTOCOL_HEADER"></a>

## ORCHESTRATION\_PROTOCOL\_HEADER

Header on orchestration HTTP routes that names the protocol.

**Kind**: global constant  
<a name="CLIENT_CAPABILITIES_QUERY_PARAM"></a>

## CLIENT\_CAPABILITIES\_QUERY\_PARAM

Query parameter on the `/ws` upgrade that lists the wire shapes a client understands, comma-separated.

**Kind**: global constant  
<a name="SETTINGS_SECRET_REFERENCES_CAPABILITY"></a>

## SETTINGS\_SECRET\_REFERENCES\_CAPABILITY

Secret settings fields may hold a secret provider reference in place of a
string. A client that omits it sees a reference as a saved, redacted secret.

**Kind**: global constant  
<a name="HTTP_USAGE_LIMIT_SOURCES_CAPABILITY"></a>

## HTTP\_USAGE\_LIMIT\_SOURCES\_CAPABILITY

Usage limit sources may be of kind `http`, not only `cliproxy`; without it they are left out.

**Kind**: global constant  
<a name="OrchestrationV2ThreadBoundedSnapshot"></a>

## OrchestrationV2ThreadBoundedSnapshot

A bounded cold open: full control-plane arrays with a recent window of timeline rows.

**Kind**: global constant  
<a name="OrchestrationV2ThreadHistoryPage"></a>

## OrchestrationV2ThreadHistoryPage

An older timeline page for progressive history. Rows are chronological.

**Kind**: global constant  
<a name="OrchestrationV2ThreadTranscript"></a>

## OrchestrationV2ThreadTranscript

The thread's visible timeline in one read, for handing a conversation to another reader.

**Kind**: global constant  
<a name="McpGatewayServersInput"></a>

## McpGatewayServersInput

With a project id, reads that project's own servers.

**Kind**: global constant  
<a name="McpGatewayServers"></a>

## McpGatewayServers

A scoped response echoes the project id. Older servers may return the environment's servers.

**Kind**: global constant  
<a name="IssueSummariesInput"></a>

## IssueSummariesInput

One bounded batch of issue keys from the same tracker project. Unresolved keys are omitted.

**Kind**: global constant  
<a name="IssueSummary"></a>

## IssueSummary

One row of a listing. Carries everything a list needs and nothing a detail needs.

**Kind**: global constant  
<a name="OrchestrationV2PendingBackgroundTask"></a>

## OrchestrationV2PendingBackgroundTask

Provider-owned background work that can outlive the root turn. A kind this
build does not know, or none, loads as `background_task`, as upstream does.

**Kind**: global constant  
<a name="OrchestrationV2ProviderTurnTokenUsage"></a>

## OrchestrationV2ProviderTurnTokenUsage

Live context usage reported by the provider mid-turn.

**Kind**: global constant  
<a name="OrchestrationV2RuntimeRequest"></a>

## OrchestrationV2RuntimeRequest

An approval, question, or other request the provider raised and how it was answered.

**Kind**: global constant  
<a name="TurnTokenUsage"></a>

## TurnTokenUsage

Normalized main-agent usage for one turn. `complete` means the provider
supplied full input and output totals; `partial` means every included
count is valid but the full total is not known.

**Kind**: global constant  
<a name="OrchestrationV2TurnItem"></a>

## OrchestrationV2TurnItem

A turn item of any type, including a type this build does not know.

**Kind**: global constant  
<a name="OrchestrationProjectShell"></a>

## OrchestrationProjectShell

Project summary shared by the shell and the application project APIs.

**Kind**: global constant  
<a name="OrchestrationV2OlderSettledThreads"></a>

## OrchestrationV2OlderSettledThreads

Snapshots that leave out older settled threads name the cut and count them per project.
`asOfSequence` is the snapshot's own sequence: the counts are exact until a later change.

**Kind**: global constant  
<a name="OrchestrationV2ThreadFamily"></a>

## OrchestrationV2ThreadFamily

The active threads that share the requested thread's `lineage.rootThreadId`, in any run state.
An unknown thread has an empty family; a deleted one still names its root.

**Kind**: global constant  
<a name="OrchestrationV2OlderSettledCursor"></a>

## OrchestrationV2OlderSettledCursor

Where a page of older settled threads starts: below this settle time, then after this id.

**Kind**: global constant  
<a name="OrchestrationV2OlderSettledThreadsPage"></a>

## OrchestrationV2OlderSettledThreadsPage

Older settled threads below the cursor, newest settle first. A `limit: 0` read fills `counts`
instead, per project. A cursor without an id is strict.

**Kind**: global constant  
<a name="OrchestrationV2ShellHttpSnapshot"></a>

## OrchestrationV2ShellHttpSnapshot

The HTTP shell snapshot. `projectIdentities` names the projects' repository identities; send it
back as `knownProjectIdentities` when subscribing from this snapshot's cursor.

**Kind**: global constant  
<a name="OrchestrationV2ShellResumable"></a>

## OrchestrationV2ShellResumable

The answer to `resumeFrom` when the socket can replay from that cursor: keep the rows held and
subscribe from the cursor.

**Kind**: global constant  
<a name="OrchestrationV2ShellResumeAnswer"></a>

## OrchestrationV2ShellResumeAnswer

A snapshot, or `resumable` when the server can replay from the cursor the client holds.

**Kind**: global constant  
<a name="ProjectMutation"></a>

## ProjectMutation

What `projects.mutate` and `POST /api/projects/mutate` accept.

**Kind**: global constant  
<a name="ModelSelection"></a>

## ModelSelection

The historical `{ provider, model }` shape still decodes; `instanceId` is the routing key.

**Kind**: global constant  
<a name="ProviderUserInputAnswer"></a>

## ProviderUserInputAnswer

One question's answer: any JSON value, as the contracts allow. The provider
adapters act on a single choice (a string), several choices (a string
array), or Codex's `{ answers: string[] }`.

**Kind**: global constant  
<a name="ScheduledTaskWebhookEndpoint"></a>

## ScheduledTaskWebhookEndpoint

A webhook task's endpoint. `path` carries the URL token and is relative to
the environment; `url` is the T3 Connect relay URL, null without one. The
server removes the whole endpoint for a caller without orchestration:operate.

**Kind**: global constant  
<a name="ScheduledTaskWebhookDeliveryOutcome"></a>

## ScheduledTaskWebhookDeliveryOutcome

What happened to one webhook request. The set grows; newer outcomes stay strings.

**Kind**: global constant  
<a name="ScheduledTaskWebhookDelivery"></a>

## ScheduledTaskWebhookDelivery

One recorded request with its query, headers, (possibly truncated) body and rendered prompt.

**Kind**: global constant  
<a name="ScheduledTaskWebhookDedupe"></a>

## ScheduledTaskWebhookDedupe

Replay key (kept 7 days), coalesce key and coalesce window in seconds (server default 120).

**Kind**: global constant  
<a name="ScheduledTaskWebhookFilter"></a>

## ScheduledTaskWebhookFilter

A filter as sent. Every filter must match for a request to run the task.

**Kind**: global constant  
<a name="ScheduledTaskWebhookFilterRecord"></a>

## ScheduledTaskWebhookFilterRecord

A stored filter; a newer operator decodes as `{ unknown: true, raw }`.

**Kind**: global constant  
<a name="ScheduledTaskWebhookSignature"></a>

## ScheduledTaskWebhookSignature

Stored HMAC-SHA256 check over the raw request body. The secret is never returned.

**Kind**: global constant  
<a name="ScheduledTaskWebhookSignatureInput"></a>

## ScheduledTaskWebhookSignatureInput

Signature check as sent. Omit `secret` and `secretRef` to keep the stored
secret; `secretRef` is consumed by the save that uses it.

**Kind**: global constant  
<a name="ScheduledTaskSchedule"></a>

## ScheduledTaskSchedule

A stored trigger. Sub-minute legacy intervals still decode so they can be
listed, disabled, edited or deleted. A newer trigger type decodes as
`{ unknown: true, raw }`.

**Kind**: global constant  
<a name="ScheduledTaskUpsertSchedule"></a>

## ScheduledTaskUpsertSchedule

A writable trigger; intervals are at least one minute.

**Kind**: global constant  
<a name="UsageDay"></a>

## UsageDay

Calendar day as `YYYY-MM-DD`.

**Kind**: global constant  
<a name="UsageTokenTotals"></a>

## UsageTokenTotals

Cached and cache-creation input tokens are disjoint from uncached input
tokens. `reasoningTokens` is a subset of `outputTokens`; never add it on top.

**Kind**: global constant  
<a name="ServerProviderDelta"></a>

## ServerProviderDelta

A provider whose lists are absent when they equal the reader's. No defaults fill them.

**Kind**: global constant  
<a name="RpcErrorRecord"></a>

## RpcErrorRecord

Every tagged failure a registered RPC method declares. A failure with an
unrecognised `_tag` decodes as `{ unknown: true, raw }`. Use
`decodeRpcErrorRecord` to decode without ever failing.

**Kind**: global constant  
<a name="isT3Error"></a>

## isT3Error()

Test whether a value belongs to the library error hierarchy.

```ts
export function isT3Error(value: unknown): value is T3Error;
```

**Kind**: global function  
<a name="memoryCredentialStore"></a>

## memoryCredentialStore()

Create an isolated in-memory credential store.

```ts
export function memoryCredentialStore(initial: StoredCredentials = {}): CredentialStore;
```

**Kind**: global function  
<a name="fileCredentialStore"></a>

## fileCredentialStore()

Create an atomic JSON credential store with 0600 files; the parent directory must exist.

```ts
export function fileCredentialStore(path: string): CredentialStore;
```

**Kind**: global function  
<a name="vaultCredentialSource"></a>

## vaultCredentialSource()

Store profile credentials in OpenBao or Vault KV v2, including proof-bound keys.

```ts
export function vaultCredentialSource(options: VaultCredentialSourceOptions): CredentialSource;
```

**Kind**: global function  
<a name="normalizeVaultAddress"></a>

## normalizeVaultAddress()

Canonicalize an HTTPS origin and optional base path, or resolve a Unix socket path.

```ts
export function normalizeVaultAddress(address: string, directory = process.cwd()): string;
```

**Kind**: global function  
<a name="generateDpopKey"></a>

## generateDpopKey()

Generate a P-256 key. The caller owns it until a token exchange stores it.

```ts
export function generateDpopKey(): DpopPrivateJwk;
```

**Kind**: global function  
<a name="createDpopProof"></a>

## createDpopProof()

Sign a proof for one request. A socket URL is named as the HTTP request the server sees.

```ts
export function createDpopProof(input: DpopProofInput): string;
```

**Kind**: global function  
<a name="currentDesktopBootstrapToken"></a>

## currentDesktopBootstrapToken()

The token of the current window. The server also accepts the windows on each side.

```ts
export function currentDesktopBootstrapToken(secret: string, nowMs: number = Date.now()): string;
```

**Kind**: global function  
<a name="assetUrlParams"></a>

## assetUrlParams()

The `assets.read` params of a `relativeUrl` from `assets.createUrl`.

```ts
export function assetUrlParams(relativeUrl: string): { token: string; path: string };
```

**Kind**: global function  
<a name="attachmentUploadUrlParams"></a>

## attachmentUploadUrlParams()

The `attachments.upload` params of a `relativeUrl` from `attachments.createUploadUrl`.

```ts
export function attachmentUploadUrlParams(relativeUrl: string): { token: string };
```

**Kind**: global function  
<a name="webhookUrlParams"></a>

## webhookUrlParams()

The route params of a webhook endpoint's `path`, from `scheduledTasks.webhookEndpoint`.

```ts
export function webhookUrlParams(path: string): { hookId: string; token: string };
```

**Kind**: global function  
<a name="encodeSpeechPcmRequest"></a>

## encodeSpeechPcmRequest()

Frames audio and recognition options for `voice.transcribe` or `voice.transcribeCloud`.
Send `{ m4a }` to the local route when `voiceM4a` is `decode`, or to the cloud route when
it is `passthrough` or `decode`. M4A bytes are passed through to the server. Raises
`T3PreconditionError` for missing audio, incomplete PCM samples, or invalid or oversized options.

```ts
export function encodeSpeechPcmRequest(
  upload: SpeechUpload,
  options: SpeechTranscriptionOptions = DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS,
): Uint8Array<ArrayBuffer>;
```

**Kind**: global function  
<a name="watchAccess"></a>

## watchAccess()

Watch changes to access grants and authenticated clients.

```ts
export function watchAccess(
  rpc: RpcClient<RpcMethods>,
  options?: { readonly signal?: AbortSignal },
): AsyncIterable<DecodedStreamItem<AuthAccessStreamEvent>>;
```

**Kind**: global function  
<a name="latestDiffTurnCount"></a>

## latestDiffTurnCount()

The turn count of the latest completed run with a ready app checkpoint, or 0 if none qualifies.
With tracked repository scopes, a completed run with a missing app checkpoint also counts.

```ts
export function latestDiffTurnCount(
  projection: Pick<OrchestrationV2ThreadProjection, "runs" | "checkpoints"> &
    Partial<Pick<OrchestrationV2ThreadProjection, "checkpointScopes">>,
): number;
```

**Kind**: global function  
<a name="applyThreadEvent"></a>

## applyThreadEvent()

Applies one event to the projection. Events for other threads and unknown events leave it unchanged.

```ts
export function applyThreadEvent(
  projection: Projection,
  event: OrchestrationV2DomainEvent,
): Projection;
```

**Kind**: global function  
<a name="pendingRequests"></a>

## pendingRequests()

Requests the provider raised that nobody has answered, oldest first.

```ts
export function pendingRequests(
  projection: Pick<OrchestrationV2ThreadProjection, "runtimeRequests" | "turnItems">,
): PendingRequest[];
```

**Kind**: global function  
<a name="runOutcome"></a>

## runOutcome()

The outcome of a settled run; `undefined` while the run is not terminal.

```ts
export function runOutcome(
  projection: OrchestrationV2ThreadProjection,
  run: OrchestrationV2Run,
): TurnOutcome | undefined;
```

**Kind**: global function  
<a name="assistantMessageForRun"></a>

## assistantMessageForRun()

The last assistant message of a run; a finished message is preferred over a streaming one.

```ts
export function assistantMessageForRun(
  projection: Pick<OrchestrationV2ThreadProjection, "messages">,
  runId: RunId,
): OrchestrationV2ConversationMessage | undefined;
```

**Kind**: global function  
<a name="activeRun"></a>

## activeRun()

The run an interrupt targets: the highest-ordinal run that is preparing,
starting, running, or waiting. A queued run has not started, so it is not
the active run.

```ts
export function activeRun(
  projection: Pick<OrchestrationV2ThreadProjection, "runs">,
): OrchestrationV2Run | undefined;
```

**Kind**: global function  
<a name="threadPhase"></a>

## threadPhase()

Pure classification of a shell thread.

```ts
export function threadPhase(shell: OrchestrationV2ThreadShell): ThreadPhase;
```

**Kind**: global function  
<a name="watchThread"></a>

## watchThread()

Watch a thread with replay, reconnection and derived run events.

```ts
export function watchThread(
  rpc: ThreadWatchRpc,
  threadId: ThreadId,
  options: ThreadWatchOptions = {},
): AsyncIterable<ThreadWatchItem>;
```

**Kind**: global function  
<a name="grantedScopes"></a>

## grantedScopes()

Read granular permissions when present, otherwise the legacy scopes.

```ts
export function grantedScopes(response: {
  readonly scopes?: readonly AuthGrantedScope[] | undefined;
  readonly permissions?: readonly AuthGrantedScope[] | undefined;
}): AuthGrantedScope[];
```

**Kind**: global function  
<a name="consoleLogger"></a>

## consoleLogger()

Create a logger that writes prefixed messages to the Node console.

```ts
export function consoleLogger(prefix = "t3code-client"): Logger;
```

**Kind**: global function  
<a name="mcpClientScopes"></a>

## mcpClientScopes()

The scopes an MCP client at `access` holds, as `mcpClientScopes` in upstream `auth.ts`.

```ts
export function mcpClientScopes(access: AuthMcpClientAccess): readonly AuthEnvironmentScope[];
```

**Kind**: global function  
<a name="hasScope"></a>

## hasScope()

`granted` is what the server reported and may hold scopes this client does not know.

```ts
export function hasScope(
  granted: readonly AuthGrantedScope[] | undefined,
  required: AuthEnvironmentScope,
): boolean;
```

**Kind**: global function  
<a name="ensureScopes"></a>

## ensureScopes()

Require every named scope; throw T3AuthError for the first missing scope.

```ts
export function ensureScopes(
  granted: readonly AuthGrantedScope[] | undefined,
  required: readonly AuthEnvironmentScope[],
  context = "operation",
): void;
```

**Kind**: global function  
<a name="isRunTerminalStatus"></a>

## isRunTerminalStatus()

Narrow a run status to a terminal status.

```ts
export function isRunTerminalStatus(status: string): status is OrchestrationV2RunTerminalStatus;
```

**Kind**: global function  
<a name="isRunActiveStatus"></a>

## isRunActiveStatus()

Queued runs wait their turn; preparing, starting, running, and waiting runs hold the thread.

```ts
export function isRunActiveStatus(status: string): boolean;
```

**Kind**: global function  
<a name="isTurnItemOfType"></a>

## isTurnItemOfType()

Narrow a known timeline item to the requested item type.

```ts
export function isTurnItemOfType<const T extends OrchestrationV2TurnItemType>(
  item: OrchestrationV2TurnItem,
  type: T,
): item is OrchestrationV2TurnItemOfType<T>;
```

**Kind**: global function  
<a name="applyServerProviderDeltas"></a>

## applyServerProviderDeltas()

Rebuilds the provider list from the one held and the deltas received. A provider whose list
the reader never held cannot be rebuilt and is left out, as upstream drops it.

```ts
export function applyServerProviderDeltas(
  previous: readonly ServerProvider[],
  deltas: readonly ServerProviderDelta[],
): ServerProvider[];
```

**Kind**: global function  
<a name="isRpcErrorOfTag"></a>

## isRpcErrorOfTag()

Narrow a decoded RPC failure to a recognized tagged error.

```ts
export function isRpcErrorOfTag<const Tag extends RpcErrorTag>(
  record: RpcErrorRecord,
  tag: Tag,
): record is RpcErrorOfTag<Tag>;
```

**Kind**: global function

## Profile and credential types

```ts
export interface CredentialStore {
  /** Read the saved credential, or an empty object when absent. */
  load(): Promise<StoredCredentials>;
  /** Persist validated credential metadata. */
  save(credentials: StoredCredentials): Promise<void>;
  /** Atomically save a renewal if the credential used to renew is still the one stored. */
  saveRenewal?(previous: StoredCredentials, renewed: StoredCredentials): Promise<boolean>;
  /** Forget the local credential without revoking the server session. */
  clear(): Promise<void>;
}

export interface StoredCredentials {
  accessToken?: string;
  /** As granted by the server; may include a scope this client does not know. */
  scopes?: AuthGrantedScopeType[];
  expiresAt?: string;
  sessionMethod?: ServerAuthSessionMethodType;
  /** Present for a proof-bound session: every request signs a DPoP proof with this key. */
  dpopKey?: DpopPrivateJwkType;
}

export interface ProfileManagerOptions {
  readonly configDir?: string;
  readonly credentialSource?: CredentialSource;
  readonly clientOptions?: Omit<T3ClientOptions, "baseUrl" | "credentials" | "accessToken">;
}

export interface ProfileResolveOptions {
  readonly server?: string;
  readonly credentialsFile?: string;
  readonly env?: NodeJS.ProcessEnv;
}

export interface ResolvedProfile {
  readonly baseUrl: string;
  readonly credentials: CredentialStore;
  readonly profile?: Profile;
  readonly sources: {
    readonly server: "flag" | "environment" | "profile";
    readonly credentials: "file" | "environment" | "profile" | "none";
  };
}

export type CredentialSource = (
  profile: Profile,
  defaultCredentialPath: string,
) => CredentialStore | Promise<CredentialStore>;

export interface Profile {
  readonly name: string;
  readonly url: string;
}

export interface ProfileConfig {
  servers: Record<string, { url: string; requestWatch?: unknown }>;
  current?: string;
}
```
