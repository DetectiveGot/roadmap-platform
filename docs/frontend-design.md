# Frontend Design

**Status: approved on 2026-12-25.**

This document covers the choices that are expensive to change later: addresses, page layout, data and state. Smaller choices, such as exact component names, are made while building.

| Already decided elsewhere  | Where                                                                        |
| -------------------------- | ---------------------------------------------------------------------------- |
| What the product does      | [functional-requirements.md](functional-requirements.md)                     |
| How screens look           | Figma, and [design-brief.md](ux-ui/design-brief.md)                          |
| Backend endpoints and data | [openapi.yaml](api/openapi.yaml)                                             |
| How the graph is drawn     | [software-architecture.md](software-architecture.md#dependency-graph-viewer) |
| Code rules                 | [frontend/AGENTS.md](../frontend/AGENTS.md)                                  |

## 1. Routes

| Address                                       | Screen                                                                                       |
| --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `/`                                           | Landing page                                                                                 |
| `/privacy`                                    | Privacy page                                                                                 |
| `/roadmaps`                                   | My roadmaps                                                                                  |
| `/roadmaps/from-list`                         | Create a roadmap from a list                                                                 |
| `/roadmaps/[roadmapId]`                       | Roadmap overview                                                                             |
| `/roadmaps/[roadmapId]/topics/[topicId]`      | Topic workspace                                                                              |
| `/roadmaps/[roadmapId]/graph`                 | Dependency graph, top level                                                                  |
| `/roadmaps/[roadmapId]/graph?group=[topicId]` | Graph of the subtopics inside that topic                                                     |
| `/roadmaps/[roadmapId]/graph?topic=[topicId]` | Graph at the level that topic belongs to, with the topic selected and its details panel open |

- **`group` and `topic` are never needed together.** Topics can be selected at every level. The address then changes from `group` to `topic`, and the level stays the same, because it is always the selected topic's parent. Closing the details panel changes it back. Storing both could produce an address that contradicts itself.
- **`/` is public.** It introduces the app to everyone. Its buttons start Google sign-in, or say "Open my roadmaps" to someone already signed in. The logo inside the app opens `/roadmaps`.
- **`/privacy` is public.** It says what the app saves about people. The landing page links to it, and so does Google's sign-in screen. Update its text and date when the app starts to save something else.
- **Sign-in has no address.** It appears in place of any private page. After Google, the backend returns to its `ROADMAP_URL` setting, which is the address of `/roadmaps`. If sign-in failed or was cancelled, it returns to `/`, which shows the message.
- **Dialogs and menus have no address.** They open over the current page.
- **Addresses use IDs, not names.** Names can repeat and change, and the backend finds everything by ID.
- **A wrong or deleted ID** shows the "Page unavailable" or "Topic deleted" screen, with a way back.

### Back button

- Opening a page or another graph level adds a step, so Back returns to it.
- Selecting a node in the graph replaces the current step, so Back does not replay every click.
- The Explorer / Graph switch keeps the selected topic. With nothing selected, Explorer opens the overview.
- On phones, the details cover the graph, so opening them adds a step and Back closes them. That step adds `&details=open` to the address. Without it, the topic is only marked.

## 2. Page layout

```text
src/app/
  layout.tsx                          fonts and theme
  page.tsx                            landing page, without the sign-in check
  privacy/page.tsx                    privacy page, also without it
  (app)/
    layout.tsx                        sign-in check, shared data
    roadmaps/page.tsx                 My roadmaps
    roadmaps/from-list/page.tsx       create from a list
    roadmaps/[roadmapId]/
      layout.tsx                      loads the roadmap, remembers open branches
      (explorer)/
        layout.tsx                    top bar, roadmap bar, topic explorer
        page.tsx                      overview
        topics/[topicId]/page.tsx     topic workspace
      graph/page.tsx                  graph, with its own top bar on desktop
```

Folders in `(brackets)` group pages and do not appear in the address.

Next.js keeps a `layout.tsx` in place while the page inside it changes. That gives us two things:

- **The explorer stays put** between topics, with its scroll position and open branches.
- **Open branches survive a visit to the graph**, as FR-24 requires. They are remembered in the outer `[roadmapId]` layout, because the explorer itself is not on the desktop graph screen.

In Figma, the desktop graph fills the window and has no normal top bar. On phones it keeps the usual bars. The top bar therefore moves out of `(app)/layout.tsx`, where step 3 put it, and into the pages that show it.

## 3. Where code lives

| Folder              | Contains                                                                               |
| ------------------- | -------------------------------------------------------------------------------------- |
| `app/`              | Matches an address to a screen, and combines features. No logic.                       |
| `features/auth`     | Sign-in and account menu (built)                                                       |
| `features/landing`  | Landing page, with its example roadmap and failed sign-in message, and privacy page    |
| `features/roadmaps` | Roadmap list, overview, roadmap dialogs                                                |
| `features/topics`   | Explorer, topic workspace, status menu, topic dialogs, notes, prerequisites, resources |
| `features/graph`    | Graph canvas, group path, details panel                                                |
| `components/`       | Shared pieces that know nothing about roadmaps                                         |
| `lib/api/`          | Backend connection, and one file per kind of data with its reads and changes           |

Topics are needed by all three features. Their reads and changes live in `lib/api`, so no feature has to import another. The graph's details panel also needs the status menu from `features/topics`. The page passes it in.

### Main pieces of each screen

| Screen      | Pieces                                                                                                                                          | Shared pieces it needs first                                          |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| My roadmaps | Latest roadmap, roadmap rows, create / edit / delete dialogs                                                                                    | Dialog, text field, progress bar, menu (built), error message (built) |
| Explorer    | Topic tree, add button, topic menu, drag to move, phone sheet                                                                                   | Status icon, sheet                                                    |
| Overview    | Progress strip, status counts, Ready to study, Blocked for now                                                                                  | Status icon                                                           |
| Topic       | Heading, status menu, blocked explanation, notes, prerequisites, needed for, resources. On phones, notes, prerequisites and resources are tabs. | Tabs                                                                  |
| Graph       | Canvas, topic node, group path, zoom controls, details panel                                                                                    | Status icon                                                           |

## 4. Loading data

Private data loads in the browser, not on the Next.js server, because the server may be on another domain in production and cannot see the login cookies.

### What each screen reads

| Data                          | Endpoint                          | Used by                                  |
| ----------------------------- | --------------------------------- | ---------------------------------------- |
| Roadmap list                  | `GET /roadmaps`                   | My roadmaps                              |
| One roadmap                   | `GET /roadmaps/{id}`              | Every roadmap screen                     |
| **All topics of a roadmap**   | `GET /roadmaps/{id}/topics`       | Explorer, overview, topic, graph         |
| All dependencies of a roadmap | `GET /roadmaps/{id}/dependencies` | Topic (prerequisites, needed for), graph |
| Why a topic is blocked        | `GET /topics/{id}/availability`   | Overview, topic, graph details           |
| Note                          | `GET /topics/{id}/note`           | Topic                                    |
| Resources                     | `GET /topics/{id}/resources`      | Topic                                    |

**The topic list is the centre of the app.** It arrives once with every topic's title, parent, status, progress and availability. The explorer, topic page and graph all read the same copy, so they cannot disagree, and moving between topics does not wait for the topic itself.

These endpoints are not needed, because the list already answers them: `GET /topics/{id}`, `GET /roadmaps/{id}/available-topics`, `GET /topics/{id}/progress` and `GET /roadmaps/{id}/progress`. `GET /resources/{id}` is covered by the resource list.

### What the frontend may work out

- **Percentages and availability always come from the backend.**
- **Simple counts come from the topic list**, such as "4 Completed" or "6 of 19 topics learned". No endpoint gives the counts for each status.
- **Ready to study** shows topics without subtopics that are available and not started or in progress. In progress comes first.

## 5. Changing data

After a successful change, the affected data is loaded again. The frontend does not guess the result, because one change can affect many topics. Completing a topic can change its parent's progress and unblock others.

| Change                               | Load again                                            |
| ------------------------------------ | ----------------------------------------------------- |
| Create, edit or delete a roadmap     | Roadmap list, and that roadmap                        |
| Create, edit, move or delete a topic | Everything in that roadmap, and the roadmap list      |
| Change a learning status             | Everything in that roadmap, and the roadmap list      |
| Add or remove a prerequisite         | Everything in that roadmap, and the roadmap list      |
| Add, edit or delete a resource       | That topic's resources, and the roadmap list          |
| Save or delete a note                | The roadmap list only. The editor keeps its own text. |

"Everything in that roadmap" means the roadmap, topics, dependencies and blocked explanations. Notes and resources are separate, so a status change never reloads a note while someone is writing. The roadmap list is always included because every change moves a roadmap to the top. Only data on screen loads at once. The rest loads when it is next needed.

### Rules

- **Changes are never sent again automatically**, not even after coming back online. If the connection drops, the lists reload and the user decides.
- **Reads may be tried once more** after a lost connection.
- **The old data stays visible** while new data loads, or if reloading fails. A failed reload shows "This list may be out of date" above it, with Try again.
- **The interface waits for the backend** before showing a change as done. Showing it early can be added later if the wait is noticeable.
- **Signing out clears all loaded data**, so the next person never sees it.

## 6. Where state lives

| State                                               | Lives in                                    | Why                                      |
| --------------------------------------------------- | ------------------------------------------- | ---------------------------------------- |
| Roadmap, topic, view, graph level                   | Address                                     | Refresh, Back and links work             |
| Data from the backend                               | Shared data cache                           | One copy for every screen                |
| Theme, explorer hidden or shown                     | Browser storage (`localStorage`)            | Rememb ered on the device (FR-18, FR-23) |
| Open branches in the explorer                       | `[roadmapId]` layout                        | Kept while using the roadmap             |
| Open dialog, form text, Write or Preview, phone tab | The component itself                        | Nothing else needs it                    |
| Zoom and pan                                        | The graph itself                            | FR-24 says not to save it                |
| Note text that is not saved yet                     | The editor, with a copy in `sessionStorage` | See section 7                            |

No separate state library is needed.

## 7. Notes

Notes save by themselves, so they need the most care.

- Saving starts about one second after typing stops, and when leaving the topic.
- Only one save runs at a time. If the text changed meanwhile, the newest text is sent next.
- The screen shows Saving, Saved or the problem. A failed save keeps the text and offers to try again.
- Leaving a topic or logging out first tries to save. The "Leave with unsaved note" dialog shows only if that fails or takes longer than three seconds.
- Closing or reloading the tab before the text is saved shows the browser's own question.
- **If the session ends while writing**, the sign-in screen replaces the page. The unsaved text is kept in `sessionStorage` under the user's ID and offered back after signing in. It is removed once saved, on logout, and when the tab closes.
- **Two tabs editing one note:** the last save wins, because the API cannot detect the conflict.
- A 404 for the note means "no note yet" when the topic exists.

## 8. Build order

Each step ends with something that works and can be tried.

| Step | Adds                                                                    | Requirements                      |
| ---- | ----------------------------------------------------------------------- | --------------------------------- |
| 1–3  | Setup, backend connection, sign-in and account menu (built)             | FR-01, 02, 03, 23                 |
| 4    | Data loading, My roadmaps list                                          | FR-05                             |
| 5    | Create, edit and delete roadmaps                                        | FR-04, 06                         |
| 6    | Graph speed test with 500 topics and 1,000 dependencies (done, see 9.5) | NFR-TEST-05                       |
| 7    | Roadmap layout, explorer, overview                                      | FR-13, 15, 16, 18                 |
| 8    | Create, edit, move and delete topics                                    | FR-07, 08, 09, 22                 |
| 9    | Topic workspace: status, prerequisites, resources                       | FR-10, 11, 12, 13, 14, 17, 19, 21 |
| 10   | Notes                                                                   | FR-20                             |
| 11   | Graph                                                                   | FR-24                             |
| 12   | Create a roadmap from a list (after the MVP)                            | FR-25                             |
| 13   | Landing page, and My roadmaps at `/roadmaps` (after the MVP)            | FR-26                             |
| 14   | Ask AI about a topic (after the MVP)                                    | FR-27                             |

The graph speed test came early because a bad result could have changed the choice of layout engine.

## 9. Decisions made

### 9.1 How to load and refresh data

|                                                            | TanStack Query | SWR                              | Write our own                             |
| ---------------------------------------------------------- | -------------- | -------------------------------- | ----------------------------------------- |
| One shared copy of each piece of data                      | Yes            | Yes                              | We build it                               |
| Reload a whole group, such as "everything in this roadmap" | Built in       | Possible, with a filter we write | We build it                               |
| Ignore answers that arrive too late                        | Yes            | Yes                              | We build it, and it is easy to get wrong  |
| Handling for changes (saving, failed)                      | More complete  | Basic                            | We build it                               |
| Size and things to learn                                   | Most           | Less                             | No package, but the most code to maintain |

**Chosen: TanStack Query.** Section 5 depends on reloading groups of data, which it does directly. It is MIT licensed, has no install scripts and supports our React version.

One default must be changed: it holds changes made while offline and sends them later, which breaks our rule about never resending.

### 9.2 Keeping unsaved note text after the session ends

**Chosen: yes, in `sessionStorage`** (section 7). The trade-off is that unsaved text sits in the browser until it is saved or the tab closes. Without it, writing done as a session ends is lost.

### 9.3 "Blocked for now" on the overview

Each blocked topic shows what it needs, and the API only answers that for one topic at a time. A large roadmap could need hundreds of requests.

**Chosen:** show the first five blocked topics, with a "Show more" button. The other choice was an endpoint that answers for the whole roadmap, which means backend work.

### 9.4 Saving, and losing the connection

Approved on 2026-12-25 with the step 5 designs in Figma.

- **While sending a change**, the button says "Saving…" or "Deleting…". Neither it nor Cancel can be pressed, because cancelling might not stop the change. A request gives up after 60 seconds.
- **If the connection drops while creating**, the text stays and the message asks the user to check the list first, so nothing is created twice. "Check my list" closes the dialog, and opening Create again brings the text back.
- **If it drops while editing or deleting**, the user can simply try again. Repeating either one does no harm, and deleting something already gone counts as deleted.
- **Creating a roadmap opens it.** Deleting one returns to My roadmaps with a short confirmation.
- **An edit sends only the fields that changed**, so it does not overwrite a change made in another tab.
- **On phones**, each roadmap in the lower list shows its description on one line. The large card at the top shows up to three.

Steps 8 and 9 follow the same rules for topics and resources.

### 9.5 Arranging the graph

**Chosen on 2026-12-25:** Dagre 3.1.5. The other choice was ELK.js 0.12.2. Both met the targets, and Dagre's download is about 18 KB compressed instead of 475 KB.

| Median time to arrange one group   | Target | Dagre  | ELK.js |
| ---------------------------------- | ------ | ------ | ------ |
| 100 topics, 200 dependencies       | 0.3 s  | 0.06 s | 0.14 s |
| 500 topics, 1,000 dependencies     | 2 s    | 0.83 s | 0.47 s |
| 100 topics, browser slowed 4 times | none   | 0.27 s | 0.86 s |
| 500 topics, browser slowed 4 times | none   | 4.5 s  | 3.0 s  |

Measured with random graphs in Chrome 159 on an Intel i5-13450HX laptop, not on a real phone.

**The finished graph, measured on 2026-12-27** on the same laptop with a local backend. The time is from clicking "Graph" in the explorer until the first topics show.

| One group                      | Desktop | Phone size, page slowed 4 times |
| ------------------------------ | ------- | ------------------------------- |
| 100 topics, 200 dependencies   | 0.13 s  | 0.34 s                          |
| 500 topics, 1,000 dependencies | 0.81 s  | 1.0 s                           |

- **Selecting a topic** took 28 ms at most on desktop.
- **Dragging and zooming** stayed at 60 frames a second with about 100 topics on the screen. The longest single frame was 50 ms.
- **A real phone will be slower with 500 topics in one group.** This slowdown does not reach the background work. The 4.5 s in the first table is a better guess for arranging them there.

- **Arrange in the background** with a Web Worker, so a large group does not freeze the page.
- **Topics without dependencies go in rows below the others.** Dagre alone stacks them in one tall column.
- **A large group must not open fully zoomed out**, because its text is too small to read. Section 9.11 says how it opens.

### 9.6 Roadmap page

Approved on 2026-12-26 with the step 7 designs in Figma.

- **Progress bar:** one block per topic, grouped by top-level topic. Above 40 topics the blocks would be too thin to see, so they are grouped by status instead.
- **Ready to study** shows three topics, and **Blocked for now** shows five. "Show more" adds ten each time.
- **Blocked for now** lists only the highest blocked topic of a branch, not everything inside it. Finished and skipped topics are left out.
- **What a blocked topic needs:** the first two names, then "and 2 more". If the reason fails to load, the row says "Open to see what it needs".
- **Open branches:** a roadmap opens with the branch of the next topic to study. Opening a topic directly opens its own branch.
- **If reloading fails**, the old roadmap stays with "This roadmap may be out of date" above it. If the backend says the roadmap is gone, "Page unavailable" replaces it.

### 9.7 Postponed: error screens

The screens for "didn't load" and "page unavailable" look empty. They stay simple for now, and will be redesigned together once the project has its new name and icon.

### 9.8 Adding, editing, moving and deleting topics

Approved on 2026-12-26 with the step 8 designs in Figma.

- **The topic menu** opens from "⋯" on the topic's page. Step 8 builds only that page's title, description and menu. Step 9 adds the rest.
- **After adding a topic**, the user stays on the same page. The branch holding the new topic opens, and a short message confirms it. This is the same for the first topic.
- **After deleting the open topic**, the overview opens.
- **Dragging** is for desktop only, and "Overview" becomes a "Top level" drop area meanwhile. The topic moves straight away, unless another topic's status would change. Then a dialog asks first. If the move fails, "Move to…" opens and explains why.
- **A closed branch opens** when a dragged topic stays over it for one second.
- **"Move to…" lists every place in the roadmap.** Places that are not allowed are greyed out with the reason. The list scrolls and has no search box for now.
- **A topic with prerequisite links cannot move.** The dialog lists them so they can be removed there.
- **If the roadmap changed in another tab**, the backend refuses the move, the list reloads, and the user chooses again.
- **The dialog stays busy until the new topic list has arrived**, so the explorer is already correct when it closes.
- **Dragging uses the browser's own feature**, not a package.

### 9.9 Topic page: status, prerequisites and resources

Approved on 2026-12-26 with the step 9 designs in Figma.

- **"Blocked" card:** if one topic is in the way, the card names it and links to it. Two or more become a list whose topics can be opened, showing five first and then "Show more".
- **Changing a status** saves as soon as it is chosen. The button says "Saving…" and cannot be pressed meanwhile. A blocked topic's status can still be changed.
- **"Edit prerequisites"** lists only the topics beside this one, because only those can be linked. A topic that already depends on this one, directly or through others, is greyed out with the reason, because adding it would make a circle.
- **Each prerequisite saves at once**, one at a time. If a try that lost its connection was saved after all, trying again counts as added.
- **Resources are loaded separately**, so a status change does not reload them. If they or the prerequisites fail to load, only that part shows "Try again".
- **"Ask AI"** (approved on 2026-12-29) opens ChatGPT or Claude through a normal link that carries the question, so there is no AI key or cost. ChatGPT sends the question as soon as it opens. A group that is completely learned is named once instead of listing its topics, and a very long question names fewer learned topics, because an address cannot be too long.

### 9.10 Notes

Approved on 2026-12-27 with the step 10 designs in Figma. Section 7 has the saving rules.

- **Opening a topic** shows Preview if it has a note. "Write a note" opens Write.
- **Typing after a failed save tries again** with the new text. Without new typing, only "Try again" sends it.
- **Unsaved text is never restored by itself.** The topic says that it was found and offers "Restore it" and "Discard", so old text cannot replace a newer note unnoticed.
- **In a long note**, the title row stays at the top while the text scrolls. It holds the save status, Write and Preview, and any message.
- **On phones**, Notes is the first tab and opens first. Changing tabs only hides the others, so a note keeps its text and undo history.
- **Deleting a note** is in the "⋯" menu, which shows in Preview only. A save that is still running finishes first, because it would otherwise bring the note back. Until the deletion is confirmed, the text stays on screen.
- **An empty note** counts as "No note yet" the next time the topic opens.
- **A note that is too long to save** stays on screen and asks to be made shorter. The app checks the backend's 4 MiB limit itself, because the browser reports a refused large request as a lost connection.
- **A formula with a mistake** shows as the text that was typed.
- **Links in notes** may use `https`, `http` or `mailto` (NFR-SEC-07). Resources stay `https` only.
- **Wide tables and code** scroll sideways inside the note.
- **HTML typed in a note** shows as typed and never runs. A picture shows only its description.
- **`$$…$$` is a block**, also on one line. Dollar signs used for money, such as "$5 and $10", are not math.

### 9.11 Graph

Approved on 2026-12-27 with the step 11 designs in Figma.

- **Opening a level:** a small group is shown whole. A large group is too, if its cards can still be read. Otherwise it starts at its first topics, big enough to read. If a topic is selected, it is in the middle.
- **"Fit view" in a large group** shows topics as small blocks with their status icon. Pointing at one, or reaching it with the keyboard, shows its name. It stops zooming out while the icons are still visible, so a very large group may still need dragging. Then it shows the part with the most topics.
- **Card size:** groups of up to 8 topics use the bigger cards, and larger groups use the smaller ones. Long names end in "…".
- **Direction:** arrows run from left to right. On phones, groups of up to 8 topics run from top to bottom.
- **On phones, cards stay big enough to tap.** A small group that does not fit opens at its first topic instead of being made smaller.
- **On phones, the level's name is above the graph**, with a link to the level above it. A blocked group says why there too.
- **The details** use the same "Blocked" card as the topic page. A topic with subtopics also has an "Open subtopics" button there.
- **A topic that is not blocked** says "Available" in its details, because FR-24 asks for the availability of every topic.
- **When the details open on desktop**, a small group moves along to stay in the middle. A large group only moves if the details would cover the selected topic.
- **The words are "Prerequisites" and "Needed for"**, the same as on the topic page.
- **On phones**, switching from Explorer to Graph shows the graph with the topic marked. Tapping a topic opens its details. After closing them the topic stays marked, so its arrows can be seen.
- **Keyboard:** Tab enters the graph, arrow keys move between topics, and Enter opens the details. Tab stops at one topic only, the last one used, so nobody has to go through 100 of them. From there Tab goes on to its "Subtopics" link. The graph moves along so the topic is always visible.
- **Moving between levels:** "Subtopics" on a card goes in, and the names at the top go back up. Each adds a step, so Back works.
- **A blocked group** says why at the top. It names two topics, and then "and 2 more".
- **A link to a level without subtopics** shows that topic in its own group instead of an empty graph.

### 9.12 Create from a list

Approved on 2026-12-28 with its designs in Figma. This is the first feature after the MVP.

The format:

```text
# Machine learning
Learn the basics and build a first model.

- Mathematics: The basics you need first
  - Probability
  - Statistics (needs: Probability)
- ML fundamentals (needs: Mathematics)
```

- **`#`** is the roadmap's title. The line below it is the description.
- **`-`** is a topic. Two more spaces before it make it a subtopic, up to three levels.
- **`: text`** after a name is the topic's description.
- **`(needs: Name)`** is a prerequisite. Commas separate several names. They must be in the same group.

The rules:

- **Two steps on one page:** write or paste the list, then check and create. The topics update while typing.
- **Mistakes are fixed in the text.** There is no second topic editor on this page.
- **Problems replace the topics and the create button.** Each one says what is wrong and links to its line. They cover too many levels, a prerequisite that is missing or in another group, prerequisites in a circle, and lines that can't be read.
- **"Copy problems"** copies them, so they can be sent back to the AI chat that wrote the list.
- **AI is only a helper.** "Copy prompt" copies a text with blanks to fill in, which asks for this format. "Show prompt" shows it, in case copying does not work.
- **No links to resources,** because AI chats often invent addresses.
- **If the connection is lost while creating,** the list stays and section 9.4 applies. The button says "Check my roadmaps", because "list" means the text here.
- **On phones,** the text box keeps a fixed height and scrolls, so the topics are not pushed far down.

**The request,** agreed on 2026-12-28, is `POST /roadmaps/import` in [openapi.yaml](api/openapi.yaml).

- **The frontend reads the text and sends JSON:** the roadmap, its topics and its dependencies. The backend checks everything again.
- **`ref` connects the topics within the request.** New topics have no ID yet, so parents and prerequisites use this number. The backend replaces it with a real UUID and does not store it.
- **Everything is saved in one transaction, or nothing is.**
- **Topics keep the list's order.** They are sorted by creation time, so each needs its own. Inserting them one at a time with `statement_timestamp()` does that. A single `INSERT` for all of them does not.
- **At most 500 topics and 1,000 dependencies.** The page shows a longer list as a problem.

### 9.13 Later: Create with AI

Not approved for building. The AI would write the same list, which then opens on the page above to be checked and created. Suggested questions:

| Question                          | Needed                                  |
| --------------------------------- | --------------------------------------- |
| What do you want to learn?        | Yes                                     |
| What is it for?                   | Optional                                |
| What do you already know?         | Optional                                |
| Anything to include or leave out? | Optional                                |
| How detailed?                     | Set to Medium. Also Short and Detailed. |

My roadmaps would then need one "Create roadmap" button with a menu, instead of three buttons.

## 10. Known limits

- **Addresses contain long IDs.** Readable ones would need backend changes.
- **The whole roadmap's topics reload after each change.** This is simple and always correct. Measured in step 7 with 500 topics and about 1,000 dependencies, on the development laptop with a local backend: the list is 167 KB and takes 15 to 30 ms to load, and opening or closing a branch takes 9 to 20 ms with every row showing. A slow connection or phone was not measured.
- **Not every way of leaving a page can be blocked.** Links, closing the tab and logging out are caught. Back is caught only in browsers with the Navigation API. In others the page leaves at once, still tries to save, and keeps the copy in `sessionStorage` if that fails.
