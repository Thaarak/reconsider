# Phase 5 implementation plan

## Starting point and decisions

I compared the Phase 3 reading room, the Phase 4 desktop implementation and walkthrough, the product roadmap, the original two-reading library exercise and the initial research notes on attribution. Two design decisions from Phase 4 are getting in the way. The tab owns the whole reading, so restoring it reopens the source and can restart a player. With an existing collection and an empty source library the app opens a graph and a file directory, leaving no visible reading area.

The next test is whether someone reading a new paper can retrieve an earlier finding, notice a limit and inspect both passages without losing their place. A matching term, a link or a second wiki page quoting the same work gives a lead. None establishes independent corroboration.

## Build order

1. **Keep the reading in place.** Restore the branded Phase 3 navigation, Add source, source search and list, agent and vault controls. Mount one central reader independent of the right tabs. Keep an import prompt there when no source is loaded. Switching, reordering, closing and reopening right tabs must leave scroll, PDF page, unsaved transcript and player intact. Keep vault change and stale-save guards. Clear tab history and temporary evidence across vaults.
2. **Limit Obsidian conventions to the right pane.** Open notes, new files, graph, search results and the command palette from there. Reuse a tab when the same note is already open. Keep the wiki and optional positions accessible. Retain backlinks, Markdown preview, native Obsidian, graph controls and the quick switcher. Remove the file tree and global tab strip. A graph click opens a note tab. Only choosing a reading or following an explicit source action should change the central document.
3. **Find related passages locally.** Search across imported readings, verified wiki quotations and personal Markdown. Accept a specific question or selected text to narrow the search. If there is no source, allow a question across the vault. Rank short passages, reward specific words, phrases and titles, surface links between notes, and explain matches. Show where to check each result. Collapse duplicate readings and label wiki provenance. Keep previous position reviews available separately. Report unavailable evidence (no transcript, unsupported PDF or changed source). Avoid an external index, a mandatory provider account or background model calls.
4. **Compare what the reader chose.** Let the reader inspect and choose individual passages. Require a separate choice for personal text. Show the exact outgoing question and excerpts. Reuse the existing one-turn MCP tools and direct providers. Do not expose the local search index, unrelated wiki entries, note filenames or other notes through comparison shares. Distinguish an author's observation, the reader's past interpretation and the model's inference. Ask for tensions, limits and an unanswered question. Permit an insufficient-evidence answer. Verify returned quotation text, references, independence and file versions before displaying a supported answer. Keep the original files unchanged.
5. **Test and review.** Exercise both a relevant follow-up and a misleadingly similar reading, duplicate evidence, stale notes, revoked shares, bad citations and a missing answer. Run a real local MCP exchange with fictional evidence and a controlled direct-provider response. Use a disposable vault for write tests. Check the installed build and the real vault read-only. Publish the branch for review with fictional screenshots.

## Scope

A local match is a candidate. Only a reader-initiated comparison asks a model to reason about meaning. A verified quotation can still be misinterpreted. Show the text alongside the interpretation and let the reader decide. No autonomous personal-note edits, new sync service, new agent permissions, spaced repetition or additional Obsidian features in this phase. Preserve the existing wiki update and study flows.

## Acceptance checks

- With zero imported readings, a real vault still shows the source area and a way to open a note. No note directory appears at startup.
- A sequence of Cmd+O, Cmd+N, Cmd+G, Cmd+W and reopening a tab preserves the same central reader element. Human edits are flushed before switching notes. Both editor and tab remain accessible on conflicts.
- An older source can be found before wiki ingestion. One work with multiple claims counts once. An unrelated question can return zero results. A private note can be rediscovered without granting access to the rest of the vault.
- Selected text can be traced to its origin. A stale response, invented quote, unknown reference or unsupported one-sided comparison is rejected. No external model call is required to explore results.
