---
t3code-lib: major
---

For stock T3 Code 0.1.16, stop setting linkedEnvironmentsEnabled in typed settings patches: linking is enabled by default, and managed policy can still refuse it. Handle unavailable in exhaustive PreviewViewerMessage switches and chat.citeSelection and thread.popout in exhaustive StaticKeybindingCommand switches. Viewer close details can include the unavailable reason. client.shell.worktreeThreadIds now includes owners at or under the requested path and through resolvable aliases; callers needing exact owners should compare each thread’s worktreePath. Refresh sparse settings and keybinding default digests. Project filesystem paths now preserve whitespace. For received large file attachments, use fullSizeBytes when present as the actual size; sizeBytes is the compatibility size.
