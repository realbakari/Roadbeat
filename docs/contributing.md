# Contributing

This page sets out how code in this project is written and how to check a change. The rules it expands on are named in [AGENTS.md](../AGENTS.md), and what's out of scope for now is in [Product](product.md). Read [Architecture](architecture.md) first for how the parts fit together.

## Show only published data

Every time, position, delay and count on screen must come from an official source. Do not interpolate, extrapolate or default a value to make a feature work. If a feature needs a number that no source publishes, leave the feature out, or link to the official tool that owns it, as the journey planner does for walking trips.

Label where data comes from. A real-time time says it is real-time. A timetabled time says it is timetabled.

## Parse external data at the boundary

Each source has one module in `src/api/` that fetches it and turns it into a domain type. Validate there and nowhere else.

- Treat a response as `unknown` until it is parsed. Use a zod schema for JSON from outside the project, as `parseBushfires()` in `src/api/bushfires.ts` does.
- Keep parsing in a pure function, separate from `fetch`, so it can be tested with a fixture.
- Inside the app, trust the types. Do not re-check a field that the boundary already validated.
- Do not use `as` to silence the compiler. If a cast is unavoidable, cast only data that has already been validated.

## Keep logic pure and in `src/lib/`

Schedules, filters, alert rules and the planner are pure functions in `src/lib/`. They take data and return data, with no React, no fetching and no global state. Components call them. This keeps them testable and keeps components readable.

## Keep files small and layers few

- Keep each file under 1,000 lines. If a change would push a file over, split it first, as `src/components/map/` was split out of `TrafficMap.tsx`.
- Do not add a wrapper or helper that has one caller and hides nothing. Inline it.
- Derive values instead of syncing state. If two pieces of state must agree, compute one from the other.
- Do not suppress a lint rule. Fix the cause. For a React effect that must read the latest props without re-running, use `useEffectEvent`.

## Write comments for what the code cannot say

Name things so the code explains itself. Write a comment only for:

- A fact about an outside system that the code must work around. For example, Translink's T-code mapping files trains under the line they end on.
- The contract of an exported function, type or component, as a doc comment.
- A link to the source of a constraint, such as a dataset page.

Do not narrate what the next line does.

## Follow the Kumo design rules

The UI uses Kumo. Content text is 14px (`text-sm`). Only headings are larger. Headings are sentence case. Hover colours change instantly, without transitions. Use `ring ring-kumo-line` for borders, never `border` with a shadow.

Build pages from the shared pieces rather than copying their classes:

- A detail or place page opens with `Header` from `src/components/PlaceParts.tsx`: the icon tile in the item's map colour, the title, and a subtitle, badges or both. It picks white or near-black for the icon with `readableTextOn`, so pass a `#rrggbb` colour.
- Each titled part of a page is a `Section` from `src/components/ui/Section.tsx`, with an optional `hint` line under the heading, an `icon` before it and an `action` at the end of its row.
- A detail page's body is `grid gap-6 px-4 pt-4 pb-8`.

Keep lists calm, so what matters stands out:

- In a list and in the header's counts, colour sits on shapes (the type tile, a badge, a status icon), not on running text or numbers. A closure line in a card is strong text after the red no-entry sign. A header count gets a ring only while it filters the list.
- A summary above a list (hazard warnings, fires, council works, My places) is a plain row with a divider, like the list's own rows, not a boxed card. Its expanded items sit on the sunken `bg-kumo-recessed` surface, so they read as nested.
- A list of rows inside a padded page runs to the panel's edges with hairlines above, below and between (`-mx-4 min-w-0 divide-y divide-kumo-line border-y border-kumo-line`, rows `px-4`), not inside a rounded box. Keep `min-w-0`, or a long truncated row widens the page. A note that points elsewhere, such as Translink's journey planner, sits under a hairline (`border-t pt-4`), not in a grey box. Rounded boxes are for things that stand on their own, such as a saved trip or a journey result.
- A prompt to set something up can be hidden, and the More menu brings it back. My commute's hidden state is kept in this browser.
- A list's filters live behind its Filters button. The filters in use show above the list as chips that remove themselves when pressed, with Clear all. One exclusive choice that splits the whole list stays in sight as a small segmented toggle with counts, in the row above the list: Happening now and Upcoming on road events, All, Official and News reports on News, All, Traffic and Flood on Cameras.

Never rely on colour alone:

- Links in or next to text are underlined. Use `ExternalLink` (standalone, with the new-tab icon) or `InlineLink` (inside a sentence) from `src/components/ui/Links.tsx` for outbound links; both end with `<NewTabNote />`, which tells screen readers the link opens a new tab. A link that stays on Roadbeat, or a `tel:` or `mailto:` link, takes `linkClass`.
- Text sizes come from one scale: `text-xs` (12px) for times, sources and other notes; `text-sm` (14px) for body text and controls, the default; `text-base` (16px) for panel, card and dialog titles and a key figure in a row; `text-lg` (18px) for a page's title; `text-2xl` to `text-5xl` only for headline figures on the dashboard and kiosk board. Section headings (`Section`) and published meta lines are small spaced monospace capitals, `.sheet-label` and `.sheet-meta` in `src/index.css`, at `text-xs`; the capitals are CSS, so write the words in sentence case. Three places keep a scale of their own: the timeline's posts (13, 15 and 17px, sized for reading a feed), chart axis labels (10px), and the dashboard's wall look (11px spaced capitals). Don't add another one-off size.
- A new map layer takes its label paint, outline and selected-item ring from `mapInk()` and `selectedRing()` in `src/lib/mapInk.ts`, not its own greys, and its colour from the publisher's category. Add a layer only for a new kind of thing; a new state of an existing thing is a property on its features.
- Red text is kept for two things: a failure or error in words ("Failed", a feed's error), so missing data never reads quietly, and a disruption someone must act on ("Cancelled", "Not stopping here"). Anywhere else, red goes on the icon or shape beside ink text: a closure's crossed circle, a fire ban's sign. A publisher's format label such as "Live blog" isn't an alert and isn't red.
- An event's type badge is neutral, with the type's map colour on a dot beside the words (`TypeBadge`).
- Status tags are Kumo `Badge` pills. Toggle chips (buttons with `aria-pressed` or `role="radio"`) use `rounded-md`, so a tag never looks clickable. An on chip (`chipClass(true)`) has a tinted fill, a dark outline, medium weight and a tick, so a row of on chips stays calm and on still reads without colour.
- A badge colour means one thing. An event type's badge is its colour from `src/lib/eventMeta.ts`, so blue is flooding and water, which is also why a flood camera is blue. `primary` marks what's new since the last visit. `secondary` is a qualifier the publisher adds, such as Drop-off only or an NSW hazard's Major; warning levels lay their own colours over it (`FIRE_BADGE`). `outline` is a plain fact, such as a suburb or an id.
- The title of a card in a list is a heading (`Text as="h3"`) holding the card's button, whose `::after` stretches over the card. See `EventCard`.

## Edit the public pages

The About, Glossary, Privacy, Contact and 404 pages, and the home page's description, are Markdown files in `site/pages/`. The Glossary quotes only official definitions, each linked to its source and credited as its licence asks; a term no source defines is listed as such, never defined in Roadbeat's own words. `site/llms.txt` tells AI agents what Roadbeat is for. Edit those files, not generated output. Keep the Privacy page true to the code: if a change stores, sends or asks for new information, update `site/pages/privacy.md` in the same change.

The social card (`public/og-image.jpg`), `favicon.ico`, the Apple touch icon and the maskable icon are drawn from `public/favicon.svg`'s mark by `python3 scripts/build-icons.py` (it needs Pillow and macOS's system font). Keep the logo and name inside the card's centred 630 by 630 square, because chat apps crop to it, and update `SITE.imageAlt` in `site/settings.ts` when the card changes. The script's notes say how to retake the install screenshots in `public/screenshots/`.

## Test the change

1. Add or update unit tests for logic in `src/lib/` and parsing in `src/api/`. Tests sit next to the file they test, as `*.test.ts`. Shared fixtures are in `src/test/fixtures.ts`. Test behaviour through the public function, not its internals.
2. Run the checks:

   ```bash
   npm test
   ```

   ```bash
   npm run lint
   ```

   ```bash
   npm run typecheck
   ```

   ```bash
   npm run build
   ```

3. Run the app with `npm run dev` and use the feature in the browser. For anything that shows times or positions, compare a few values with the official source, such as Translink's own timetable or stop page.

## Propose a change

1. Fork [the repository](https://github.com/realbakari/Roadbeat) and create a branch from `main`.
2. Make the change, following the rules on this page. Update the docs in `docs/` and the public pages in `site/pages/` if the change affects them.
3. Before you open a pull request, run:

   ```bash
   npm run lint && npm run typecheck && npm test
   ```

4. Open a pull request against `main`. CI runs the same checks and the build.

Keep each pull request to one change. A bug fix and a new feature go in separate pull requests.

In the description, say:

- what the change does and why;
- which official source any new data comes from, with a link to its licence or terms;
- how you tested it, including any values you compared with the official source;
- a screenshot for a change to the interface.

For a bug or an idea, open an [issue](https://github.com/realbakari/Roadbeat/issues) first. Report security problems privately, as [SECURITY.md](../SECURITY.md) describes, never in an issue.
