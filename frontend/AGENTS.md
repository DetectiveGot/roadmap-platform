# Frontend rules

These add to the root `AGENTS.md`. Keep this file to about one page. Add a rule when something went wrong, and remove rules that stop being useful.

## Before writing code

- Follow `docs/frontend-design.md` for routes, page layout, data loading and state. If a screen needs something different, ask and update that document first.
- Read the relevant part of `docs/functional-requirements.md`, `docs/ux-ui/design-brief.md` and `docs/api/openapi.yaml`.
- Match the approved Figma design: file `NmLWjkJNaKxJUBAeOrZo6c`, sections `62:1411` (core screens), `70:1818` (dialogs), `71:2368` (states), `137:9353` (more topic dialogs), `146:9885` (more of the topic page), `166:10575`, `172:11023` (more of notes), `181:11139` (more of the graph), `205:12127` (create from a list), `234:12271` (landing page), `250:12448` (privacy page) and `259:12452` (Ask AI). If it conflicts with the requirements, ask.
- Look at how an existing screen does it and follow that pattern.
- Check the documentation for the installed Next.js version. Do not rely on memory.
- UI libraries are allowed if they pass the safety check below. Ask before adding any other kind of dependency that is not approved in the root `AGENTS.md`.

## Adding a package safely

- Add one only if it saves real work and nothing installed already does the job.
- Check that the name is spelled exactly right, it is widely used and maintained, its licence allows our use, and it does not run a script on install without a good reason.
- Use pnpm, never npm or yarn. Run `pnpm audit` after every install. Do not add a package with a known vulnerability unless a safe version can be forced. Tell the owner about anything left over.
- Commit `pnpm-lock.yaml`, and use `pnpm install --frozen-lockfile` in CI.
- pnpm blocks install scripts by default. Ask the owner before allowing one.
- Keep KaTeX at 0.18.2 or newer everywhere with an `overrides` entry in `pnpm-workspace.yaml`. The notes packages otherwise pull in an older version with a known vulnerability.

## Structure

```text
src/
  app/         Routes and layouts only. Pages put features together.
  features/    auth, landing, roadmaps, topics, graph. Each keeps its own components, hooks and requests.
  components/  Shared building blocks: button, dialog, input, status icon.
  lib/api/     The only place that calls the backend.
  styles/      Design tokens and global styles.
```

- Imports go one way: `app` → `features` → `components` and `lib`. Shared code never imports a feature.
- A feature does not import another feature's internal files. Combine features in `app`, or move what they share.
- File names use `kebab-case`, components `PascalCase`, hooks `useSomething`.
- Tests sit next to the file they test.

## Components

- Build the basic building blocks once in `components/`. Keep everything else inside its feature until a second or third place needs it.
- Give each component one job. Split it when it is hard to name or needs many on/off options.
- Prefer passing children over adding another option.
- Keep data loading and rules out of `components/`.
- Start dialogs, menus and similar controls from shadcn/ui, which copies its code into `components/`. Restyle them with our tokens, and add only the ones a screen needs.
- Use the correct HTML element first: `button` for actions, a link for navigation.

## TypeScript and state

- Use strict TypeScript. No `any`, and no `as` to silence an error.
- API types are generated from `docs/api/openapi.yaml`. Run `pnpm api:types` after it changes, and never edit `schema.d.ts` by hand.
- Keep state as close as possible to where it is used. Do not store what can be calculated.
- Put the selected topic, view and graph level in the URL, so refresh, Back and links work.

## Backend data

- Call the backend only with `request()` from `lib/api/request.ts`. It sends the login cookies, refreshes an expired login and throws an `ApiError`.
- Load private data in the browser. In production the frontend server may be on another domain and cannot read the login cookies.
- Never read, store or log tokens.
- When a request returns 401, refresh once and retry once. Only one refresh may run at a time, **including across tabs**, because reusing a refresh token signs the user out. Wait for the lock, retry the original request, and refresh only if it still returns 401.
- Handle errors by their `code`, and write the user's message in the frontend. Some errors, such as an unknown address, are not JSON.
- Never retry a create automatically. If the connection drops, reload the list so the user can check before trying again.
- Read and change data with the hooks in `lib/api/`, which use TanStack Query. Each change reloads what section 5 of `docs/frontend-design.md` lists.
- Use the backend's `progress` and `available` values. Never work them out in the frontend. Counting topics by status is fine.
- A 404 from a topic's note means there is no note yet, once the topic itself has loaded.

## Design

- Style with Tailwind. Define the named tokens once in `styles/` and use them for colour, spacing, text size and corner radius. No one-off values such as `p-[13px]` or `text-[#2e825d]`.
- When a long list of classes repeats, make a component instead of copying it.
- Colour names come from Figma's `Proposal · theme`: `bg`, `panel`, `raised`, `line`, `outline`, `edge`, `fg`, `sub`, `muted`, `action`, `onAction`, `link`, `done`, `brand`, `track`, `danger`, `dangerFill`, `onDanger`.
- Anything filled with `panel` or `raised` that sits directly on `bg` also has a 1 px `outline` border. It shows only in Light.
- `action` is for buttons, `brand` for the logo and progress bars, `danger` for destructive actions and errors.
- Check every screen in Light and Dark. Apply the saved theme before the first paint.

## Every screen

- Has loading, empty and error states. Errors say what happened and what to do next, and never lose what the user typed.
- Works at 375 px wide and on desktop.
- Works with only a keyboard, with visible focus. Icon-only buttons have a text label for screen readers.
- Never uses colour alone to show status or availability.
- Asks for confirmation before deleting, and says what else will be deleted.

## Tests and finishing

- Test behaviour users notice, plus risky logic: session refresh, error handling, note autosave and building graph groups. Do not test styling or simple markup.
- Work is done when formatting, lint, type check, tests and build pass, and the screen was tried in a browser. Report anything that was not run.
- Explain the main decisions and trade-offs, because this is a learning project.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
