# Product plan

## The first session and the return visit

A reader opens a paper in the center and writes on the right. They select an interpretation, state the evidence behind it, and write what would make them reconsider. Another reading weeks later might supply that evidence. Before seeing their earlier answer, they try to explain the new result. Then they can compare the two, ask their preferred AI to challenge the argument, and decide whether to keep, qualify, or revise their view.

Positions are optional. Reading and writing should feel complete even when a reader has nothing to defend.

## One vault, two knowledge bases

| Collection | Writer | What belongs here |
| --- | --- | --- |
| Existing personal folders and new reading notes | Reader | Freeform Markdown and deliberately chosen links |
| Reconsider/Positions | Reader | Dated statements, their support and the evidence that would change a view |
| Reconsider/Sources | Importer, on request | Original files and locators such as page numbers and timestamps |
| Reconsider/Wiki | Selected AI | Topic pages with citations, comparisons, relationships, index and revision history |
| Reconsider/Practice | App and reader | Recall attempts, discussions and review history with speaker attribution |

A vault can be a regular folder. Obsidian is optional. The personal graph follows reader-authored links. The wiki graph follows generated links. A future review overlay could color wiki topics using actual practice history. Native Obsidian's unfiltered graph includes files across folders.

The AI may read selected sources and personal writing. Only the reader saves personal prose and positions. Restrict AI writes to the wiki, validate every path and citation, and keep recoverable revisions. A missing source should be marked as missing. The reader's recollection of a paper and the paper itself have different evidentiary value.

## Review sequence

Each phase has a runnable demonstration and an explicit decision. Keep later work open to revision after feedback.

### 1. Reading and positions

Open a stand-alone desktop app. Try a fictional reading, bring in a PDF or text file, write a note, save a position, then close and reopen the app. Existing notes outside the managed folders stay under the reader's control.

**Review** — Can you comfortably take a real note? Is it easy to record a position without interrupting the reading? Can you open both files in Obsidian?

### 2. Bring in a source and build the wiki

Move everyday web reading into this review. Add source should accept a file or a link. Preview article or post text, keep a readable local copy and a link to the original, or load supported video and podcast players beside the same editor. Allow readers to paste inaccessible text or transcripts. A playable embed provides no evidence for the wiki until there is source text. Keep the file list and note editor available during playback.

**Source review** — Can you paste a link from your browser, check what was captured, take a note and find it again in Obsidian? Try a blocked article and a video without a transcript.


Offer the two connection choices together. An MCP server lets a reader's existing agent request selected passages and submit wiki updates. A direct connection uses the reader's provider API credentials for in-app interactions. Support OpenAI, Anthropic and Gemini through the same set of operations. Keep model choice explicit, show which data leaves the machine, and store credentials outside the vault. Agent-driven work can run when the agent is connected and invoked. An embedded chat or autonomous background job needs a supported runtime.

Add a source to a topic. Let the chosen model create or update the wiki and link each material claim back to an excerpt. Keep a change log with undo. Test a repeated import, a revised source, an interrupted generation and attempts to write outside the wiki.

**Review** — Run the same example through either connection. Can you trace the changes and restore an earlier wiki? Can a reader use their existing agent without entering a provider key in Reconsider?

### 3. Vault integration, wiki questions, recall and debate

Bring the editor, graph and coding agent connection forward. Open existing vault notes in place, make explicit links, explore personal and wiki connections separately and offer native editing through Obsidian. Keep the agent connection test independent of paid model calls. For a wiki question, retrieve previous cited evidence across readings and let the agent search it for one turn. Verify returned excerpts before showing the answer. Keep Positions optional.

Hide the source and note for an optional recall attempt. Reveal the relevant passage afterward. Offer one short challenge or a longer discussion. Start with devil's advocate, Socratic questions and peer review. The AI can concede and the reader can ask for evidence. Only readers write their closing positions.

**Review** — Does the reader contribute the reasoning? Can they apply the idea to a fresh example several days later?

### 4. Navigate the vault and revisit earlier ideas

The [Phase 4 walkthrough](PHASE-4.md) covers in-place editing, live refresh, the file explorer, quick switcher, command palette, tabs and weighted graph. Keep the reading open while moving between personal notes. Let the reader choose when to switch to native Obsidian.

Connections compares a reading with older cited wiki entries on the device. If a new passage matches an earlier test, the reader can write a fresh response before revealing their old position. Save a dated decision to keep, qualify or revise the view. The earlier file stays intact.

**Review** — Can the reader find a note, add a link and see it in Obsidian? Does a genuine follow-up reopen the right discussion while a superficial distraction stays out? Would the reader have found the connection without a prompt?

### 5. Find and compare evidence across the vault

The [Phase 5 walkthrough](PHASE-5.md) replaces the Phase 4 file tree and window-wide tabs with the source library, a persistent central reader and right-hand tabs. Test the same keyboard actions while reading a PDF, editing a note or attaching a transcript.

Find earlier passages in imported readings, wiki evidence and personal notes. Surface what the match has in common, group duplicate sources and let the reader inspect the text. Compare only selected passages through a one-turn agent share or direct provider request. Recheck every citation and the source versions. Preserve a clear distinction between original evidence, the reader’s interpretation and the agent’s inference.

**Review** — Does an earlier passage change what the reader notices? Can they check the comparison without losing their place? Record misses as well as unexpected useful matches.

### Open questions after the review

Evaluate better phrase and paraphrase matching against real misses. Timestamp links, transcript import where permitted, richer article formatting and optional graph overlays remain candidates. Revisit these after measuring whether they help the reading workflow.

## How to evaluate the idea

Compare ordinary note-taking with the same amount of time spent taking notes and doing a short challenge. A week later, ask for a fresh explanation and an application to an unfamiliar case. Check whether users can point back to evidence, distinguish an inference from an observation, and return voluntarily. Treat learning benefits as a hypothesis to test.

