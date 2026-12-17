# Phase 5 · Follow a question across your vault

The source stays in the center. Your library lives on the left. Tabs on the right hold notes, the graph, search results, connections, the wiki and positions. The [implementation plan](PHASE-5-PLAN.md) describes the decisions behind this layout. Screenshots use an expanded fictional collection.

![Reconsider with the source library, field study and reading note](reading5.png)

## Start with an existing vault

If you have notes and no imported readings, try **Explore your knowledge** in the center. Search for a short phrase that appears in two notes and press Enter. Read the excerpts and their last edit dates. The dates tell you when files changed. They cannot establish the order in which you formed an opinion.

Choose **Add source** for a PDF, Markdown, plain text or a web link. Use the [source guide](PHASE-2.md) for article capture, players and transcripts. Open the bottom-left vault menu to switch between a real collection and the fictional sample.

| On macOS | What happens |
| --- | --- |
| Cmd+O | Find a note. Enter opens or focuses its tab. Shift+Enter starts creating a note with the typed title. |
| Cmd+N | Name a new note, choose its folder and confirm. |
| Cmd+G | Open the weighted graph on the right. Click a node to open the note. |
| Cmd+T, Cmd+W, Cmd+Shift+T | Open an empty right tab, close the current one or reopen the last closed tab. Drag tabs to reorder them. |
| Cmd+Shift+F, Cmd+F | Search the vault or search inside the current note. |
| Cmd+P | Find a command. Try “Refresh vault” or “Explore connections”. |
| Cmd+E | Switch between writing and preview. Type [[ to link notes while editing. |

Use Ctrl in place of Cmd on other platforms. Switching right tabs never chooses a new source. The center changes when you choose a reading, import something or follow a source link. Drag the divider to resize. Double-click it to reset.

**Your writing** goes straight into the Markdown file in the connected vault. Obsidian can see the saved edits. An untouched reading note is a placeholder until you write. Reconsider checks for conflicting edits before saving. If another app saved first, copy your draft before reloading. Editing the same note simultaneously in two apps can still race. A different device needs its own sync arrangement.

![Graph alongside the current source](graph5.png)

## Try a comparison

1. Open **Sample vault → The dawn chorus**. Optionally run the offline **Update wiki** example once. Open **A quieter dawn** and click **Connections**. The pair should appear even if you skipped the wiki.
2. Look for the first study's problem. Bright streets also had more traffic. The follow-up changed the lighting where traffic stayed stable. What else could explain the difference between blocks?
3. Select an earlier passage. You can include your own earlier writing by checking its box. **Include my notes** controls the local search. Each note starts unchecked for sharing. Use the arrows beside a current passage when there are alternatives.
4. Choose **Compare**. Review the exact excerpts, select a question or write one. Try “Which alternative explanation did the second study address, and which one remains?” You can leave without sharing.
5. With an [existing agent](PHASE-3.md), choose **Share with agent**, then **Open Codex** and send the prepared request. Another MCP client can take the copied prompt. Alternatively, select a provider, model and API key, then send. The provider may charge for that request.
6. Check the returned quotes against the reasoning. Use **Copy** to keep the text yourself. A comparison stays available while you switch right tabs on the same reading. Changing the selection, search, source or vault, closing Connections or quitting can clear it. It never writes an answer to your notes or wiki.

![Local search with the current passage, an earlier reading and its wiki topic](connections5.png)

Try a different pair with **Library hours** and **Two branches compared**. The counter measured entries. A person could enter twice. Does either passage establish that more people used the library?

To revisit a saved position, choose **Revisit earlier positions** in Connections when available. Write your current answer before revealing your previous test. The optional dated review leaves the old position intact.

## What the app checks

- Local search uses words and short passages, with extra weight for uncommon terms, titles, matching phrases and related notes. A wiki topic or summary can lead to the original quote. The generated summary is never used as primary evidence in a comparison.
- You can narrow the search by selecting text in an article before clicking **Connections**, or typing a phrase. The search uses up to 500 characters. It returns one leading match per document, up to ten readings and eight notes. Identical text readings, copies of the same URL and repeated citations from the same reading are grouped. Different publications can still rely on the same underlying study.
- The badge counts suggested matches. A common vocabulary can give false matches, and a paraphrase can go undetected. Refresh Connections after changes elsewhere. **Open source** jumps to the PDF page or highlights the paragraph when it can locate the wording. **Open note** opens the file on the right.
- The personal index includes visible Markdown up to 5 MB per file. It skips hidden directories, symbolic links, node_modules and generated Reconsider folders except Notes. PDF text is extracted locally when you open Connections for a PDF. Expand the coverage warning to search other PDFs. Extraction is cached in memory for up to 120 PDFs and limited to 120,000 characters per PDF. Scans need selectable text. A video or podcast needs a transcript.
- Comparing requires two to five different documents. Reconsider sends the question, numbered excerpts marked as readings or personal notes, and task instructions. The comparison tool omits file paths, titles, search history and the rest of the vault. Excerpts themselves can contain personal information. Check them carefully. Other tools or file access you separately give an agent are outside this permission.
- An MCP comparison allows one accepted reply. It blocks wiki searches and wiki writes. Close the dialog to stop a pending share. It expires after 30 minutes. Material already read by the agent stays subject to that service's policies.
- Each supported response needs a matching quotation from every chosen passage. Reconsider checks the versions again before accepting a reply. An agent can report insufficient evidence. These checks catch invented quotations and changed files. They cannot establish whether a conclusion follows from the evidence.

## Review question

Try three real readings on one topic. Before opening Connections, jot down the earlier work you expect to see. Did a useful passage you had forgotten appear in the first few results? Did it change what you wrote? Record a false match and a missed connection if you find them.
