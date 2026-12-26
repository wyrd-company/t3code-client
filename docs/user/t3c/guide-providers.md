---
product: t3c
title: Provider sign-in and install
order: 45
relationships:
  references: [library, api]
---

# Provider sign-in and install

Sign a provider in, install it and use the ACP registry.

## Provider sign-in

An instance with a sign-in controller, such as a managed Codex instance, signs in
through the server. These methods need `providers:manage`. Any other instance
refuses with `ProviderSetupError`.

```ts
const instanceId = schemas.common.providerInstanceId("managed-codex");
const { flowId } = await client.rpc.call("provider.auth.start", { instanceId });

for await (const item of client.rpc.stream("provider.auth.subscribe", { instanceId })) {
  if (item.kind !== "item") continue;
  if (item.value.phase === "waiting") console.log(item.value.authorizationUrl);
  if (["succeeded", "failed", "cancelled"].includes(item.value.phase)) break;
}
```

A person opens the URL. If the browser cannot reach the server's callback, pass the
address it ended on to `provider.auth.complete`, with the `flowId`. An interaction
that needs an answer goes to `provider.auth.respond`. `provider.auth.cancel` ends a
flow and `provider.auth.logout` signs the instance out and stops its sessions.
`provider.auth.removeMethod` forgets one saved method of the instance, such as an
incomplete ChatGPT connection. Only a method whose `canRemove` is true can go; the
server refuses others with `ProviderSetupError`.

On stock 0.1.15, existing Codex setups can also sign in through the Codex CLI. The state reports `credentialOwner: "provider"` for that setup. Use the returned interaction to distinguish a device code, a browser URL and a credentials prompt. Send a browser callback to `provider.auth.complete` only if the browser interaction advertises `acceptsCallback`. With `callbackKind: "code"`, pass the one-time code where the call expects `callbackUrl`. When the kind is omitted or `url`, pass the final browser address.

On stock 0.1.18, a provider can ask for a `plaintextStorage` decision if the host has no system keychain. Ask the user whether to save the login in a file, then send `response: { type: "plaintextStorage", allow }` through `provider.auth.respond`.

`provider.chatgpt.handoff.subscribe` runs a sign-in for another environment. The
`profile` of its `finished` item holds live tokens, so handle it as a credential and
pass it to `provider.chatgpt.import-profile` on that environment.

`provider.consumeResetCredit` spends a banked credit of the account, for an instance
or for an account in a usage limit source. When an instance's `resetCredits.options`
lists resets that refill different things, `creditId` picks one; without it the server
spends the next credit. `provider.uploadFeedback` sends feedback on
a thread's running provider session to that provider, and needs `orchestration:operate`.

## MCP server sign-in from a thread

A thread's `system_notice` with `mcpSignIn.server` names an MCP server that
needs approval. Call `provider.mcpSignIn.start` with `{ threadId,
providerThreadId, server }`, using the provider thread that raised the notice.
If it returns an `authorizationUrl`, have the user open it and approve the
sign-in. Pass the browser's final address as `callbackUrl` to
`provider.mcpSignIn.complete` along with the same three fields. If the MCP
server is already signed in, `start` can return a null URL and a
`signedInAt` timestamp. Both calls need `providers:manage`.

## Sign an environment MCP server in through the gateway

On stock servers before 0.1.18, enable `mcpGatewayEnabled` with `server.updateSettings` and `settings:write`. Starting with 0.1.18, the gateway is enabled unless server policy disables it. Read `enabled` from `mcpGateway.servers` with `orchestration:read` for its current state. The reply also reports each configured server's `signIn` status and any `unavailable` reason. `mcpGateway.serverIcons` reads the cached icon map with the same scope.

```ts
const server = "sample-server";
const { authorizationUrl } = await client.rpc.call("mcpGateway.signIn.start", { server });
// Show authorizationUrl to the user and collect the address reached after approval.
const { signedInAt } = await client.rpc.call("mcpGateway.signIn.complete", {
  server,
  callbackUrl,
});
console.log(signedInAt);
```

Start contacts the MCP server and its OAuth provider and returns the page where the user approves. Completion exchanges the browser callback for a credential held by the environment and reconnects eligible active agent sessions. Keep the one-use callback URL private. Call `mcpGateway.signOut` with the same `server` to clear the gateway credential and end active gateway connections to that server. All three calls require `providers:manage`. For a sign-in requested by one agent through its own session, use the [thread sign-in flow](#mcp-server-sign-in-from-a-thread).

With stock 0.1.17, pass `projectId` to list that project's own servers and to target one of them when starting or completing sign-in or signing out. Check the echoed `projectId` before displaying project results or offering a project sign-in action. Older servers can ignore the project selector. When removing a configuration on 0.1.17, call `mcpGateway.signOut` before removing the entry and pass `removingFrom: projectId` or `removingFrom: null` for an environment entry. The server keeps the grant if another configuration still shares it.

## Provider install and the ACP registry

`provider.install.start` downloads a managed provider's executable into the server's
home, and `provider.install.subscribe` reports its progress. A server that finds a
usable executable on its `PATH` reports `succeeded` and downloads nothing.
`provider.install.cancel` takes the `operationId` of the install, and
`provider.install.remove` removes the managed executable. A failure is a
`ProviderSetupError`.

On stock 0.1.15, `provider.install.start` can also run a vendor installer for supported existing setups, including Codex and Claude Code. A custom executable path can make installation unavailable. Check the instance's `setup.canInstall` and call the method only when the operator wants to install software on the server.

`server.searchAcpRegistry` reads the public registry index.
`server.prepareAcpRegistryAgent` installs an agent on the server's host, and can use
the host's package manager. An instance with the `acpRegistry` driver runs an agent
from the registry, or a local command:

```ts
const instanceId = schemas.common.providerInstanceId("sample-agent");
const input = { instanceId, projectId };

const { sessions, longNextCursor, nextCursor } = await client.rpc.call(
  "server.listAcpRegistrySessions",
  input,
);
const cursor = longNextCursor ?? nextCursor;
if (cursor !== null) {
  await client.rpc.call("server.listAcpRegistrySessions", { ...input, cursor });
}
const session = sessions[0];
if (session) {
  const { threadId } = await client.rpc.call("server.importAcpRegistrySession", {
    ...input,
    sessionId: session.sessionId,
  });
}
```

The server probes an agent in the background, so a method can refuse until the
instance's snapshot reports the capability. A session with an imported thread refuses
`server.deleteAcpRegistrySession`: delete the thread first.
`server.setAcpRegistryProvider` sends `headers` to the agent, and no method returns
them. A failure is an `AcpRegistryOperationError`, whose `reason` names the cause.

Treat ACP cursors as opaque. On 0.1.14, a cursor longer than 2,048 characters arrives in `longNextCursor`. If importing history fails after the server creates the thread, `AcpRegistryOperationError.threadId` identifies that thread.

When usage summaries report `accessRequests` or usage limits report `needsUsageAccess`, the server is waiting for permission to read the provider’s local usage files or sign-in. With the user’s decision, set the instance’s `usageAccess` to `"allowed"` or `"denied"` through `server.updateSettings`. `client.server.refreshProviders({ limitsOnly: true })` refreshes usage limits and delivers the update on the config stream. On stock 0.1.15, add `fresh: true` for an explicit user refresh that bypasses provider usage-read throttling.
