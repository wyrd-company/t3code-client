---
product: t3c
title: Browser tabs and devices
order: 44
relationships:
  references: [library, api]
---

# Browser tabs and devices

Open browser tabs, attach a viewer and control simulators and emulators.

## Browser tabs

Stock 0.1.17 can open an HTTP(S) link using the host's browser preference. The HTTP route requires `preview:operate`. A result of `{ target: "app" }` means the server opened a tab in the thread. With `{ target: "system" }`, the caller can open the URL in its system browser. A server-side open can fail with a `T3HttpError` whose reason is `preview_open_failed`.

```ts
const { target } = await client.routes.call("preview.open", {
  body: { threadId, url },
});
console.log(target);
```

`preview.*` keeps the browser tabs of a thread. A `desktop` tab is state that a desktop
client reports. A `server` tab runs in the environment's headless browser, which the
server installs on first use, and `T3Client.openPreviewViewer` attaches to it:

```ts
const tab = await client.rpc.call("preview.open", { threadId, url, runtime: "server" });
const viewer = await client.openPreviewViewer({ threadId, tabId: tab.tabId, maxWidth: 1280 });

viewer.send({ type: "takeControl" });
for await (const item of viewer) {
  if (item.kind === "decode-error") continue;
  const output = item.value;
  if (!("type" in output)) continue; // A message from a newer server.
  if (output.type === "frame") draw(output.bytes); // A JPEG image.
  if (output.type === "fileChooser") {
    await client.routes.call("previewStream.upload", {
      query: { threadId, tabId: tab.tabId, chooser: output.id },
      body: { files: [{ name: "notes.txt", mimeType: "text/plain", bytes }] },
    });
  }
  if (output.type === "download") {
    const { bytes } = await client.routes.call("previewStream.download", {
      query: { threadId, tabId: tab.tabId, id: output.id },
    });
  }
}
const { tabGone, reconnect, hostSetup } = await viewer.closed;
```

The iterator acknowledges a JPEG when you ask for the next item. Keep reading while you wait for a message. T3 Code 0.1.14 measures the link with empty binary probes, which the library acknowledges before delivering the next image. The server may send multiple images before receiving an acknowledgement on a fast link.

Each viewer is its own socket. It does not reconnect by itself, and `client.close()`
does not end it. A `break` or `viewer.close()` does. `viewer.closed` names the reason:
the tab closed (`tabGone`), the server asks you to attach again (`reconnect`), or the host
needs a command before its browser can start (`hostSetup`). A session without
`preview:operate`, or a viewer with `interactive: false`, only watches: the server drops
what it sends, and its `control` messages have `canOperate: false`. Only the viewer in
control can answer a file picker.

Open the viewer with `paused: true` to receive its control messages before it sends JPEGs. Use `viewer.send({ type: "resume" })` to receive frames, and send `{ type: "pause" }` to suspend them while keeping the viewer open. Pause and resume apply to this viewer and work with `orchestration:read`. Sending input to the tab needs `preview:operate`.

On 0.1.14, a `hostSetup` message carries the full command. The same details are available on `viewer.closed`, including when the socket’s close reason carries a shorter command. Stock 0.1.16 sends an `unavailable` message before closing with code 4500 when the server browser cannot start. `viewer.closed.unavailable` carries that message.

`subscribePreviewEvents` follows every tab, and `subscribeDiscoveredLocalServers` the
listeners that the environment finds, which include other processes on that host. The
server stops only a listener that it attributes to a thread's terminal or agent, and
`preview.stopLocalServer` signals its whole process group, so it needs `terminal:operate`.

### Match the viewer's HTML preview theme

When the server advertises `htmlPreviewTheme`, keep a `subscribeHtmlPreviewTheme` stream open with `orchestration:read` while the user views a thread. The server yields `true` when it registers the viewer's palette. Closing the stream restores the previous viewer's palette. Use up to 48 CSS custom properties, with names such as `--sample-background` and CSS color values.

```ts
const theme = { appearance: "dark", colors: { "--sample-background": "#121212" } } as const;
for await (const item of client.rpc.stream(
  "subscribeHtmlPreviewTheme",
  { threadId, theme },
  { signal },
)) {
  if (item.kind === "item") console.log("Viewer palette registered");
}
```

## Devices

`device.*` keeps the simulators and emulators of a server's device hosts. Device support
is off until `device.configure` turns it on. A host in settings can be this machine, an
SSH host, an EAS account or a Simlock pool, and `state.hosts` holds them all:

```ts
const state = await client.rpc.call("device.configure", { enabled: true });
const device = state.devices.find((item) => item.platform === "android");
if (device) {
  const target = { hostId: device.hostId, deviceId: device.id };
  await client.rpc.call("device.open", { ...target, threadId, platform: "android" });
  await client.rpc.call("device.action", { ...target, type: "setAppearance", value: "dark" });
  const { settings, foregroundApp } = await client.rpc.call("device.detail", target);
  await client.rpc.call("device.close", { ...target, threadId });
}
```

Stock 0.1.16 can include `openedAs` on a device session when booting supplied a different running `deviceId`. Use it to match the session to the ID that opened it.

`subscribeDeviceState` sends the state, then each change. A reader can read it, and
`device.list` with `inspectOnly` reads what each host has installed. `retryHostId` and
`updateTool` can start or install tools, so they need `orchestration:operate`.
`device.testHost`, `device.easAccount` and `device.simlockIdentity` check a host or a
credential before settings hold it, and need `settings:write`. A failure has a tag from
`schemas.rpcErrors`, such as `DeviceHostUnavailableError`. `/api/device-hub/*` is the
server's proxy to a host's device hub. The library has no entry for it.
