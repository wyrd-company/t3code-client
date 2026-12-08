---
t3c-docs: patch
t3code-lib: minor
---

Type stock T3 Code 0.1.15 compact shell and thread reads, conditional diagnostics and repository queries, sparse settings and keybindings, preview and stream controls, signed HTTP reads, read-aloud, OpenRouter sign-in, and T3 Connect host enrollment. Count-windowed streams acknowledge complete groups of chunks and carry the remainder. In raw subscribeServerConfig compact snapshots, config.settings is optional in the type because sparse replies can omit it. CompactServerConfig is now a Zod union. The shell HTTP snapshot, shell stream item, archived snapshot, family and older-settled replies, bounded thread snapshot, and thread stream item schemas are now Zod preprocessors. Use parse or safeParse to decode them.
