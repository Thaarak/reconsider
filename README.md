# Reconsider

A local desktop learning workspace for reading, writing and revisiting what you believe.

Read a paper and write in your own Markdown notes. When a new reading touches an earlier question, compare the two passages and decide whether your view has changed.

![A fictional reading beside a personal note](docs/reading5.png)

## Try Phase 5

The center holds your source. Use **Cmd/Ctrl+O** to open notes, **Cmd/Ctrl+N** to create one and **Cmd/Ctrl+G** to see the graph. Each opens on the right. The left sidebar lists your readings.

Choose **Connections** to find related passages across imported readings, cited wiki topics and earlier notes on your device. With no readings, try **Explore your knowledge**. Choose two to five passages to compare through your existing agent or a provider API. Review the question and excerpts before sharing. A personal note always requires a separate selection.

The [Phase 5 walkthrough](docs/PHASE-5.md) covers shortcuts, two fictional examples, what reaches your agent and the limits of quotation checks.

![Connections to a previous study](docs/connections5.png)

See the [Phase 3 guide](docs/PHASE-3.md) for native Obsidian, MCP setup, recall and debate.

For source imports, see the [walkthrough](docs/PHASE-2.md). Import links, watch supported media, write beside the source and build a cited Markdown wiki. The sample includes a prewritten example that works offline.

Use Node 24.15+ and npm. The desktop app has been tested locally on macOS with Apple silicon.

```sh
npm ci
npm start
```

1. Open the sample vault. Read the fictional field study in the center and edit the note on the right. Drag the divider to resize either pane.
2. Select a sentence in the note and click **Save position**. Add your reasoning and what would change your mind. The second save button commits a dated Markdown snapshot.
3. Select **Positions** in the sidebar, then follow the source link back to the reading.
4. Choose **Sample vault → Choose vault folder** at the bottom left to work in an existing Obsidian vault or a new local folder. Use **Add source** to paste a web link or choose a local PDF, text file or Markdown file up to 50 MB. Use **Cite** to insert a relative Markdown link, including the page for PDFs.
5. Open **Show notes folder** from the same menu to inspect your files. Reconsider watches the vault and reloads clean notes when it detects changes. If another editor saved over a note you were changing, copy your draft before choosing **Reload disk version**.
6. Choose **Update wiki**. Try the offline example on the dawn chorus, connect an existing agent over MCP or use a provider API. Open **Wiki → History** to undo.

### What goes into a vault

- `Reconsider/Sources/` holds the copies you import. The library lists supported files directly in this folder.
- `Reconsider/Notes/` holds your Markdown, named from the source title and extension. Keep source filenames stable to retain their note associations.
- `Reconsider/Positions/` holds dated statements and separate reviews that link back to the evidence.
- `Reconsider/Wiki/` holds generated topic pages, an index and local revision history.
- `Reconsider/Practice/` holds session snapshots you explicitly save.

Existing vault notes are edited in place and autosaved. The built-in editor includes Markdown preview, internal links, backlinks and a shortcut to native Obsidian. PDF pages render one at a time. Try this on a local filesystem that supports hard links. Simultaneous writes from different apps can still race, so avoid editing the same note at precisely the same time. You can read, write, explore the graph and practice recall offline.

Run `npm test` for the import, vault, wiki, provider and MCP checks. Run `npm run test:desktop` in a graphical session for a local smoke test. Use `npm run package` to create a development build in `release/`. Distribution signing and notarization are separate steps.

See the [roadmap](docs/ROADMAP.md) for future reviews.

## Principles

- One Markdown vault, with room for an existing Obsidian collection.
- You own the notes, links, and statements of your views. The AI maintains its own wiki.
- Reading, writing, and recording positions work without an account or API key.
- Use an existing agent through MCP or connect a chosen model with an API key.
- Practice recalling ideas and arguing from evidence. A well-supported position can stay the same.

## License

[MIT](LICENSE)
