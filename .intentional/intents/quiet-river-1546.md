---
t3code-lib: major
---

Update exhaustive handlers for the new `ThreadHandoffError` and `AgentToolsListError` RPC tags, `thread.tool-overrides-updated` domain events, `thread.tool-overrides.set` commands, `handoff_request` turn items and preview `hostSetup` messages. Use `ServerConfigWatchEvent` for handlers on `client.server.watchConfig` and handle `hostPressureUpdated` when requested. For direct `subscribeServerConfig` handlers, also handle `compactSnapshot` when requesting model capability profiles.
