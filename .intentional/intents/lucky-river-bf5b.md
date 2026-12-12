---
t3code-lib: major
---

For stock T3 Code 0.1.16, stop setting linkedEnvironmentsEnabled in typed settings patches: linking is enabled by default, and managed policy can still refuse it. Handle the new unavailable case in exhaustive switches over PreviewViewerMessage; viewer close details can include the reason. Refresh sparse settings and keybinding default digests. Project filesystem paths now preserve whitespace. For received large file attachments, use fullSizeBytes when present as the actual size; sizeBytes is the compatibility size.
