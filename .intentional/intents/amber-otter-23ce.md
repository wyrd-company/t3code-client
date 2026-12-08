---
t3code-lib: major
---

TerminalAttachInput no longer declares maxHistoryBytes; use terminal.observe when a typed history limit is needed. CompactServerConfig is a Zod union, and the shell HTTP snapshot, shell stream item, archived snapshot, family and older-settled replies, bounded thread snapshot, and thread stream item schemas are Zod preprocessors. Code that accessed object-specific schema methods such as .shape must use the underlying object schemas where available, or decode with parse or safeParse.
