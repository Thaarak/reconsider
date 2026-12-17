# Phase 3 review

> This guide records an earlier review build. For the current layout, note shortcuts and Connections, see the [Phase 5 walkthrough](PHASE-5.md).


## A first session

1. Start in a sample vault or use the bottom-left vault menu to select the root folder of an existing vault. The graph opens when the vault has notes and no readings. Use **Add source** to bring in an article, PDF or video.
2. Write beside it. Type `[[` and the beginning of an existing title. Use the arrow keys and Enter to insert the link. Use the eye icon to follow the link in Markdown preview. The menu above the title switches notes while keeping the reading open.
3. Select **Graph**. Pick a node, inspect backlinks and try **Nearby only**. Switch from **Notes** to **Wiki** to see topics connected by shared readings. Drag to pan, scroll to zoom and use the center control to reset.
4. Return to **Library → Practice**. Try to explain the main idea without looking. Reveal the text, compare, rate your explanation and try **Challenge this**.
5. Once your wiki has evidence from a few readings, choose **Wiki → Ask wiki**. Try asking what the sources disagree on, what remains uncertain and what would distinguish competing explanations.

![Example personal graph and Markdown note in a fictional vault](notes-graph.png)

## Working in your actual vault

Reconsider opens existing Markdown files in place. The built-in editor offers a preview with headings, emphasis, lists, tables and internal links. The shortcut for a link is Cmd/Ctrl+K. Bold and italic use Cmd/Ctrl+B and Cmd/Ctrl+I. The picker also lets you create a new note by entering a title. Existing nonempty vault notes open in preview when selected from the graph or picker. The pencil switches to editing. Human edits autosave directly into the selected file. Avoid editing the same note simultaneously in two programs. On external conflicts, copy your draft before reloading the disk version.

For the native editor, click **Obsidian** on the note. In a normal reading window, Reconsider moves left and opens the file through [Obsidian URI](https://obsidian.md/help/uri). Place Obsidian's pop-out on the right, then choose **Return to notes** in Reconsider when finished. If Obsidian reuses a tab or Reconsider is maximized, arrange the windows manually. A standard vault with a .obsidian directory is required. No plugin is installed.

The personal graph indexes ordinary visible Markdown files up to 5 MB, including Reconsider/Notes. It skips links to the filesystem outside the vault, hidden entries, node_modules and other Reconsider folders. It counts distinct directed connections between files, ignoring self-links. It handles common wikilinks, aliases in the link, headings and Markdown file paths. Exact Obsidian parsing, plugin syntax, frontmatter aliases, automatic link updates on rename and full Live Preview are outside this preview. Ambiguous links may need a vault-relative path. The graph refreshes after saves and on window focus. Use Refresh after external file moves.

## Connect your coding agent

MCP gives a separate AI client named tools it can call while Reconsider is running. Your agent runs the model, so its own account terms and limits apply.

1. In **Agent connection**, choose **Connect Codex** if offered. This uses [Codex MCP registration](https://developers.openai.com/codex/mcp/) to add a user-level server named `reconsider`. A differing entry is left alone. **Test tools** starts the local server and checks that its five tools are available without contacting a model. A successful check does not guarantee that a running client has refreshed its tools.
2. Restart the Codex desktop client once after registration. Other compatible stdio clients can use the manual JSON entry. Keep the installed app at the same path. If it moves, remove the old entry with `codex mcp remove reconsider` and reconnect.
3. Choose **Update wiki → Share with agent** or **Practice → Share turn** or **Wiki → Ask wiki → Share turn**. Select **Open Codex** and review and send the [prefilled request](https://learn.chatgpt.com/docs/reference/commands). Only generic instructions travel in the link. The agent may ask permission to use the tools. Allow only the relevant Reconsider tools. Alternatively, copy the prompt into your connected chat.
4. Check the result in Reconsider. Each additional turn requires a new share. Stop sharing when finished. A successful reply ends the share, as do expiry after 30 minutes and quitting the app. The adapter uses a temporary loopback connection. Clients running as the same user can access the active share. The agent may retain received material in its own history. Other tools configured in your agent have their own permissions.

| Request | Tools | What the agent receives |
| --- | --- | --- |
| Update wiki | read_source, submit_wiki | Text of one reading and existing topic titles. Validated claims update the wiki. |
| Practice debate | read_study, submit_turn | Your question, six recent messages at most and selected reading passages. |
| Ask wiki or Include wiki | read_study, search_wiki, submit_turn | Same conversation limit and access to cited wiki summaries and excerpts. Ask wiki works without a current reading. |

Study calls have no wiki write permission. No MCP tool grants general access to your vault or edits personal notes. Do not paste anything in a turn that you would not want to share. You can also use a direct API with a model ID and key. Direct requests receive the top ranked evidence only, with no separate search step. Keys stay in memory for the dialog. Provider charges may apply.

## Recall and discussion

![A recall attempt before revealing the reading](recall.png)

Recall is local. Try a question about explanation, competing evidence or application. After revealing the source, search for a passage and self-assess. A video or podcast needs transcript text. Pause any playback before trying recall.

Devil’s advocate looks for an objection. Socratic questions explore an assumption. Peer review checks reasoning and suggests a test. Switch approaches as needed. Each agent reply comes back to the discussion with a source excerpt or a flag that evidence is insufficient. Click a citation to leave the session and open the source. Save first if you want to keep the exchange.

Study evidence is ranked locally with simple word matches. Only cited wiki entries whose source file still matches the indexed version are considered. Reconsider checks quotations, not the validity of the argument. **Save session** writes a snapshot under Reconsider/Practice with Reader and Tutor labels. Open saved sessions in Obsidian. Positions remain a separate, optional reader action.
