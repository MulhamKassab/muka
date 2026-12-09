---
name: design
description: Use when Muka's Design mode is on (a "Design mode is on" note in the chat). How to design, build and review screens, in working order - size up the job, write a five-line brief, settle the content, structure the screen, build its states, apply the number floors and the motion budget, then look at the result and report what was not checked.
---

# Design

What the user asked for comes first, the project's own design system second, this skill third. Work through the parts in order; styling is the last thing, not the first.

## 1. Size up the job

Decide which of these it is, because it sets how much is yours to change:

- **A fix or an addition** to a screen that exists: inherit everything. Match what is there.
- **A new screen** in a product that exists: keep its tokens, components and voice; the arrangement is yours.
- **A redesign the owner approved:** the look may change. The facts, the working behaviour and the brand's promises may not.
- **A new product:** nothing to inherit, so choose a direction on purpose. If the request is open, describe two or three directions that really differ (what the first screen shows, how dense it is, its type and colour character, its one notable interaction), give each a cost, and let the owner pick. One layout in three colours is one direction.

Then name what the screen is for: to sell, to get work done, to be read, or to show the thing itself. A screen for work shows tasks and their status; a screen that sells shows the offer and one action.

Before deciding anything visual, read the tokens (CSS variables, theme file, Tailwind config), the shared components, the fonts and two or three finished screens. Reuse them. A second palette, font or button style is a defect. Only when the project has no system, settle a small one first (a type scale, a 4 or 8 based spacing rhythm, colour roles for background, surface, text, muted text, accent and danger) and say you did.

## 2. A five-line brief

Keep it in your plan, never in the page:

1. Who uses this, on which device, how often.
2. The single job of the screen, and the element that must win.
3. The states it can really reach.
4. What changes on a narrow screen: what stacks, folds away, scrolls or stays pinned.
5. How you will know it is finished (something you can look at and tick).

Skip the brief for a one-line fix.

## 3. Content before boxes

- Write the headings, labels and button text before drawing the layout. A stranger should know what the screen is within five seconds.
- A button names its result: a verb and its object ("Save address"), never "Continue" or "Learn more" where a real name exists.
- Put a fact where an adjective wants to go. Take the nouns from the product itself, and keep to one noun per thing.
- Use real strings from the project. Where you must invent, invent awkward ones and list them in your report as stand-ins: the longest plausible name, an amount in the hundreds of millions, a negative total, an empty list, sixty rows on a phone.
- Never invent customers, quotes, ratings, logos or measured results.
- An error message says what went wrong and what to do next. An empty screen says what belongs there and offers the first step.
- Signs of machine-written copy to remove: hype words standing in for a fact, "not this but that" frames, a row of big round numbers under the headline, three cards of identical length, a joke closing every paragraph. Removing one habit tends to breed its neighbour, so replace it with a specific fact rather than a synonym.
- Right-to-left products (Arabic, Hebrew, Persian, Urdu): mirror the layout and every icon that points somewhere; leave numbers, logos and media controls alone; test with real text in that language.

## 4. Structure

- One element wins each screen. The rest step back through size, weight and space, not through more colour.
- Show grouping with distance and alignment first. Reach for a border, card or tint only when that fails, and never nest containers more than two deep.
- One system per screen: one primary and one secondary button, one card recipe, one family of corner radii, one icon set at one stroke weight. An inner corner is never rounder than the one around it.
- Density follows the work. Expert tools may be tight; decoration never earns its space.
- Narrow screens get a different arrangement, not a smaller copy. Start from about 390px wide, then widen.
- No sideways page scroll. Pinned bars reserve room so nothing sits underneath them. Respect the safe areas of phones.
- Menus, popovers and tooltips must not be cut off by a scrolling ancestor.
- Flex and grid children that hold text need to be allowed to shrink, or long words will push the layout wide.

## 5. States and behaviour

Build what can happen before polishing the happy path, and skip what cannot:

- **Loading:** the layout keeps its shape. Wait 150 to 300ms before showing a spinner so quick answers do not flash, then keep it up for at least 300 to 500ms. Past about a second, show a skeleton shaped like the result.
- **Error, empty, success, selected, disabled, offline, no permission** where they apply. Read-only must not look like disabled.
- **Every control does something.** A dead tab or a button with no result means the screen is unfinished, however good the screenshot.
- **Destructive actions** ask first or offer undo.
- **The browser's own behaviour survives:** back and forward, zoom, paste, autofill, opening a link in a new tab. Navigation uses real links and actions use real buttons. Filters, tabs and pages that the user would want to share live in the URL.
- **Forms:** every field has a visible label (a placeholder is not one). Check a field when the user leaves it, not on every key, and clear its error the moment the value is right. Leave the submit button enabled until a request is running. After a failed submit keep everything typed and move focus to the first problem. Accept sloppy input (spaces in numbers, stray whitespace) and tidy it yourself. Set `type`, `name` and `autocomplete`.
- **Dialogs:** focus moves in, stays in, Escape closes, and focus returns to where it came from.
- **Anything done by dragging or swiping** can also be done by a tap and by keyboard.

## 6. Number floors

These are minimums, not targets.

| What | Floor |
|---|---|
| Body text | 16px, with lines 1.5 to 1.75 times the text size; nothing below 12px |
| Line length | 65 to 75 characters on desktop, 35 to 60 on a phone |
| Contrast of text | 4.5:1 (3:1 when the text is large, and for icons or borders that carry meaning) |
| Themes | light and dark each measured on their own |
| Touch targets | 44px square (48dp on Android), 8px apart |
| Pointer targets | 24px square at least |
| Phone inputs | 16px text, or iOS zooms the page |
| Focus ring | always visible, 2 to 4px, via `:focus-visible` |
| Long lists | virtualise beyond about 50 rows |
| Images | width and height set; lazy below the fold; layout shift under 0.1 |
| Toasts | gone after 3 to 5 seconds; errors stay until dealt with |

Also: colour is never the only signal; numbers that are compared use tabular figures; components take colour from tokens, not raw values; dates, numbers and money go through `Intl`; heading levels are never skipped; a control that is only an icon carries a name for screen readers; pinch zoom is never switched off.

## 7. Motion budget

First ask how often a person will see it:

| Seen | Motion |
|---|---|
| A hundred times a day, or triggered from the keyboard | none |
| Dozens of times a day | the least that still explains the change |
| Now and then (dialogs, drawers, toasts) | normal |
| Rarely or once (first run, a success worth marking) | may be generous |

Motion has to explain where something came from, confirm an action or show a change of state. If it does none of these, cut it.

| What | Duration |
|---|---|
| Press feedback | 80 to 160ms |
| Hover, colour, small toggles | 100 to 200ms |
| Tooltip, menu, popover | 125 to 250ms |
| Dialog, drawer, sheet | 200 to 400ms |
| Leaving | about two thirds of the time it took to arrive |
| Items arriving together | 30 to 50ms apart |

- Things arriving or leaving ease out; things moving across the screen ease in and out; steady progress is linear. Never ease in: it stalls at the moment the eye is watching.
- Animate only `transform` and `opacity`, and name the properties; `transition: all` is banned.
- Nothing grows from nothing: start near 0.95 scale with opacity 0. A popover grows from the control that opened it; a dialog from the centre.
- A pressed control shrinks slightly (about 0.97) so the press is felt.
- The first tooltip waits; while one is open, its neighbours appear at once.
- For anything a person can trigger again mid-flight, use transitions rather than keyframes, so it can turn round. Never wait on an animation ending for the screen to be correct.
- With `prefers-reduced-motion`, drop movement and keep fades and colour changes.
- Hover effects only where a real pointer can hover. Anything looping longer than 5 seconds needs a pause control. Never take over the page's scrolling.

## 8. Defaults to question

Generated interfaces fall back on the same moves. None is forbidden; each must carry information for this product or go:

- a headline, three matching cards and a quote from nobody
- charts and counters with made-up figures
- gradient text, frosted panels, soft glowing shapes
- rounded pills and badges on everything
- boxes inside boxes
- the same slide-up-and-fade on every block as the page scrolls
- emoji doing the work of icons
- a logo wall, a "most popular" plan in the middle, check-mark lists

## 9. Native apps

Follow the product's own conventions first, then the platform's. Use the system's navigation (a stack for depth, bottom tabs for the handful of top-level places, a sheet for a self-contained task), keep the system back gesture, support larger text sizes and dark mode, and prefer native controls. Say so when no simulator or device was available.

## 10. Look at it

Code that builds is not a screen that was looked at.

- Run it. View it at about 390px and 1440px wide, plus any width the owner complained about, and narrow it to 320px to catch overflow.
- Let the fonts and pictures finish loading, then check light and dark.
- Measure the floors of part 6 instead of judging them by eye. `floors.js`, in this skill's folder, runs inside the page: read it once and run its whole text through your browser tool's script runner. That defines `mukaFloors()` and returns the first result; after each change of width or theme, run `mukaFloors()` again (after a reload, paste it again). Run it at 320, 390 and 1440 wide, in light and in dark where the product has both. It reports sideways overflow, text size, contrast, target size, input size on a phone, image sizes, heading order, names and labels of controls, and zoom, each with the elements at fault, and a `notMeasured` list.
- `pass: false` is work still to do. A deliberate exception (a brand mark, a wide data table that scrolls on purpose) is passed as `mukaFloors({ allow: ['.brand-mark'] })` and named in your report with its reason. A page with nothing on it fails, so a pass means something was measured.
- The script sees only what is on screen and only what a number covers. The next four lines are still yours.
- Walk the states from part 5 with the awkward data from part 3.
- Go through it with the keyboard alone: order, visible focus, Escape.
- Slow the animations down several times over and watch for a wrong starting point or two states overlapping.
- Fix what you find in one batch, then look again. If a second pass changes nothing, stop and report.
- When rendering is impossible, state it plainly and list what nobody has seen.

## 11. Finish

Any "no" is work still to do:

1. Would this screen be wrong on a competitor's product, because it is about this one?
2. Is it built from the project's own tokens and components?
3. Has every reachable state been built and seen?
4. Is the content real, and are the stand-ins listed?
5. Can you name the element that wins?
6. Did `floors.js` pass at each width and theme, and have you said what it could not measure and what you did not?

Report in three lines: **Decision** (the main choice and why), **Changed** (files and screens), **Not verified** (what was not rendered, measured or tested, the script's `notMeasured` list included, and any exception you allowed).

## 12. When asked to review, not build

Change nothing unless fixes were requested. Report what can be observed, most harmful to the user first. Each finding gives the place (file and line, or screen and state), what you saw, and the smallest fix. Keep confirmed problems apart from checks you could not run, and do not report a matter of taste as a defect.

## Credits

This text was written for Muka. Before writing it, the ideas in these public skills were studied; none of their wording is used:

- Emil Kowalski, design engineering: https://github.com/emilkowalski/skills
- Vercel, web interface guidelines: https://github.com/vercel-labs/web-interface-guidelines
- UIZZE, Anti UI Slop: https://github.com/uizze/uizze
- ThinkUI: https://github.com/Dionisselami/thinkui
- UI UX Pro Max: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- Taste Skill: https://github.com/Leonxlnx/taste-skill

The floors script (9 December 2026) is Muka's own code. The idea of a check that can fail, in place of a question answered by looking, was studied in Impeccable (https://github.com/pbakaus/impeccable) and in axe-core's published rules; none of their rules, code or wording is used.
