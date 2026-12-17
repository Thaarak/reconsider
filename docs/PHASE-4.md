# Phase 4 review

> This guide records an earlier review build. For the current layout, note shortcuts and Connections, see the [Phase 5 walkthrough](PHASE-5.md).


## Try a real reading

Open **Sources** at the top left and add an article, PDF or video. Switch the sidebar to **Files**. Pick a note, then open a second note with Cmd+click. The current source stays beside your writing. The **Reading note** button returns to the Markdown file associated with that reading. For a note without a source, start from a blank tab.

![A fictional reading beside an existing note](workspace.png)

## Which changes reach Obsidian?

When the bottom-left menu points to your Obsidian vault, both apps work on the same local files. Select **Choose vault folder** to change the folder. **Sample vault** is separate.

| Action | Where to look |
| --- | --- |
| Edit an existing note or add a link | The same Markdown file, in its original folder |
| Create a note or folder | The folder shown in **Save in**, initially the vault root or selected folder |
| Start writing beside a reading | Its default note appears in `Reconsider/Notes` on first save. Selecting another note sends edits to that file instead. |
| Add a source or publish a wiki update | `Reconsider/Sources` or `Reconsider/Wiki` |
| Save a position, review or practice session | `Reconsider/Positions` or `Reconsider/Practice` |
| Rearrange tabs, adjust filters or drag a node | Only this Reconsider session changes. Obsidian retains its own workspace and graph settings. |

Wait for **Saved** before changing the same note in Obsidian. Hover the status to see the path. An external save refreshes a clean editor and the graph. Filesystem notifications vary by platform and storage provider. Switching back to the window also checks the disk. Use the refresh arrow if needed.

If the disk changed while you were typing, Reconsider stops the stale save. Copy your unsaved draft somewhere safe before choosing **Reload disk version**, then reconcile the two versions. There is no character-by-character collaboration or automatic merge. Avoid simultaneous typing into the same file. A vault on one computer still needs a separate sync service to reach other devices.

## Keyboard guide

Use Ctrl in place of Cmd on Windows and Linux. These commands apply when the workspace has focus. Click outside an embedded player first.

| Action | Mac |
| --- | --- |
| Find a note by name or folder | Cmd+O |
| Select a result, open it in another tab, or start creating the typed title | Enter, Cmd+Enter, Shift+Enter |
| Find a command by name | Cmd+P |
| Create a Markdown note and choose its folder | Cmd+N |
| Search personal notes by text and title | Cmd+Shift+F |
| Find inside the active note, opening the Markdown editor | Cmd+F |
| Switch between editing and preview | Cmd+E |
| Insert a note link | Cmd+K or type `[[` |
| Save now | Cmd+S |
| Open the graph | Cmd+G |
| Open, close or reopen a tab | Cmd+T, Cmd+W, Cmd+Shift+T |
| Select a tab | Cmd+1 through Cmd+8, Cmd+9 for the last |
| Go back or forward through notes | Cmd+[ or Cmd+] |
| Cycle through tabs | Ctrl+Tab or Ctrl+Shift+Tab |

Drag the sidebar divider to read longer file names. Double-click to reset it. Above the tree, use the icons to create a note, create a folder, sort, reveal the active note or fold the directory. Drag tabs to reorder them. A tab remembers its reading, note, PDF page and note navigation history during the session. Switching tabs can reset a media player. Changing the vault clears the tabs.

Try a search like `path:"Field reports" "early morning" -evening`. Use `file:` to match a filename, `content:` for the body, or `tag:birds` to find the literal text `#birds`. The sidebar searches personal Markdown files. Sources have their own list. Generated topics have their own wiki.

## How to read the graph

![Graph in a fictional test vault](workspace-graph.png)

A larger dot means more distinct notes in the current view link to it. A note that lists fifty other notes can still be small. Each pair gets one line. Turn on arrows under **Graph settings → Display** to see which way the links go. Hover a node to highlight its neighbors. Click to open the note alongside the graph. Cmd+click opens a separate tab.

Drag the background to pan, drag individual nodes to untangle a cluster, and zoom at the pointer. **Fit graph** also clears manual placements. With a note selected, use the target icon to follow one, two or three steps from it. The gear lets you filter names or paths, hide unlinked notes and missing targets, color groups by path or name, adjust labels, line and node size, and change spacing and forces. Click a missing target to start creating a note.

**Notes** follows personal Markdown links. **Wiki** connects topics that share a reading. Reconsider never combines generated topics with your personal graph automatically. Obsidian's own graph can include other files across the vault. The two graphs can therefore have different counts, and Reconsider calculates its own layout. Obsidian handles renaming, moving and deleting notes, plugin views, attachments, full search syntax and theme customization. Reconsider skips hidden paths, symbolic links, files over 5 MB and generated folders when indexing personal notes. Use explicit vault-relative links for ambiguous names.

## Try Connections without an API key

1. Choose **Open sample vault** from the bottom-left menu. In **The dawn chorus**, choose **Update wiki** and run the offline example once. If those topics already exist, continue.
2. Optionally record a position on this reading. In **What would change your mind?** write “What if traffic patterns stayed stable?” Use your own words for the view and reasoning.
3. Open **A quieter dawn** in Sources. Choose **Connections**. Read the earlier wiki quotation beside the new passage, follow its source or open its topic. Try **Library hours** as an unrelated comparison.
4. If you recorded the position, choose **Try a fresh response**. Explain the new passage before revealing the old view. Decide whether to **Keep**, **Qualify** or **Revise** it, then explain why. **Save dated review** creates a separate Markdown file with links to the earlier position and new source. Expand the review under the original position in **Positions**.

![Comparing a new explanation with a fictional earlier position](revisit.png)

Matching runs locally. Reconsider compares short passages with cited wiki entries and the tests you recorded. It requires at least two shared terms in a passage and ranks by overlap. It skips stale wiki citations and limits the display to eight wiki matches and five positions. Dismissals last until you close the dialog. A common vocabulary can create a false match, and a paraphrase can go undetected. A match is a reason to look again. You decide whether the evidence supports or challenges your view.

The count appears automatically for eligible text readings. Click **Connections** to extract PDF text on demand. Scans need selectable text, media needs a transcript, and this preview limits source text to 120,000 characters. This comparison makes no model call. **Update wiki**, **Ask wiki** and discussion still use the connections described in the [agent guide](PHASE-3.md).

## Design references

The graph uses the incoming-link sizing principle in [Obsidian’s graph guide](https://obsidian.md/help/plugins/graph). Navigation draws on the [file explorer](https://obsidian.md/help/plugins/file-explorer), [quick switcher](https://obsidian.md/help/plugins/quick-switcher), [command palette](https://obsidian.md/help/plugins/command-palette), [tabs](https://obsidian.md/help/tabs) and [search](https://obsidian.md/help/plugins/search). Screenshots show an expanded fictional test collection. The built-in sample is smaller.
