---
name: design
description: Use when Muka's Design mode is on (a "Design mode is on" note in the chat) or the user asks for design-focused interface work. Covers how to design, build and review screens, with the project's design system first, then states, layout, type and colour floors, a motion budget, platform hygiene, a visual check and a finish gate.
---

# Design

Work in this order. Do not skip ahead to styling.

## 1. The project's design system comes first

- Before deciding anything, find and read the tokens (CSS variables, theme file, Tailwind config), the shared components, the fonts and two or three existing screens.
- Extend what is there. Reuse tokens and components; do not add a second palette, font or button style.
- Only if the project has none, settle a small system before building: a type scale (for example 14, 16, 20, 28, 40), a spacing rhythm (4 or 8 based), and colour roles (background, surface, text, muted text, accent, danger). Say in your reply that you did this.
- Where this skill and the project disagree, the project wins.

## 2. Decide before building

Write down, in three or four lines:
- Who uses this screen, and on what device.
- The one thing it must make obvious.
- The content: real, or realistically awkward. Never lorem ipsum, "John Doe", "Acme", round invented numbers, or made-up customers and testimonials. If you need sample data, label it as sample.

## 3. States before polish

Build every state that can happen, before refining the happy path:
- Loading: the layout holds its shape, nothing jumps.
- Empty: says what belongs here and offers the first action.
- Error: says what failed and offers retry or a way out.
- Success, disabled, selected.
- Overflow: a 40-character name, an amount in the hundreds of millions, 50 rows on a phone, a negative total.

Skip states that cannot occur.

## 4. Layout and hierarchy

- One element wins each screen. Others recede through size, weight or space, not extra colour.
- Group with spacing and alignment first. Add a border, card or background only if that is not enough. Do not nest boxes more than two deep.
- Responsive changes are structural: say what stacks, collapses, scrolls or stays fixed. Shrinking everything is not a plan.
- Design for a phone width first (about 390px), then widen.
- No horizontal page scroll. Cap running text at about 65 to 75 characters per line.
- Menus and popovers must not be clipped by a scrolling parent.

## 5. Type, colour and contrast

Floors, not targets:
- Body text 16px or more, line height about 1.5, nothing under 12px.
- Text contrast 4.5:1 against its background (3:1 for large text and for icons or borders that carry meaning). Check light and dark themes separately.
- Tap targets 44px by 44px, with at least 8px between neighbours.
- Colour is never the only signal: pair it with text or an icon.
- Use colour tokens, not raw hex, inside components.
- Numbers that are compared sit in tabular figures.

## 6. Motion

Motion explains a change or gives feedback. If it does neither, remove it.

| What | Duration | Easing |
|---|---|---|
| Press feedback | 80 to 150ms | ease-out |
| Hover, colour, small toggles | 100 to 200ms | ease-out |
| Tooltip, dropdown, popover | 125 to 250ms | ease-out |
| Modal, drawer, sheet | 200 to 400ms | ease-out |
| Exit | about 20 to 30% shorter than the entrance | ease-out |

- Animate transform and opacity only. Never `transition: all`; name the properties.
- Do not enter from scale 0; start near 0.95 with opacity 0.
- No animation on actions people repeat all day or trigger by keyboard.
- Honour `prefers-reduced-motion`: drop movement, keep opacity or colour changes.
- No long looping or decorative animation unless the project already has it and it serves the product. Anything looping over 5 seconds needs a pause control.
- Hover effects only where a fine pointer exists.

## 7. Platform hygiene

- Real `<button>` for actions, `<a>` for navigation. Headings in order.
- Every icon-only control has an accessible name. Every input has a visible label (a placeholder is not a label).
- Never remove a focus outline without a visible replacement; use `:focus-visible`. The whole screen works by keyboard.
- Forms: correct `type`, `name` and `autocomplete`; errors next to the field; never block paste.
- Images: alt text (empty for decoration), explicit width and height, lazy-load below the fold.
- Never disable pinch zoom. Respect safe areas on phones.
- Format dates and numbers with `Intl`, not by hand.
- Destructive actions ask first or offer undo.

## 8. Habits to question

These mark generic AI interfaces. Keep one only when it serves this product, and know why:
- Rows of identical icon, title, text cards.
- Decorative charts, fake metrics, stock-style testimonials.
- Gradient headlines, glass panels, glowing blobs.
- Pills and badges on everything.
- Cards inside cards.
- The same fade-up entrance on every section.
- Emoji as icons.

## 9. Look at it

Do not call UI work done from the code alone.
- Run the app. Open it in the browser or take a screenshot at about 390px and 1440px wide, in light and dark if both exist, after fonts and images load.
- Check the real states from section 3, not only the happy path.
- Fix what you see: clipping, overlap, distorted media, controls that do nothing. A screen that looks right but has controls that do nothing is not finished.
- If you cannot render it, say so plainly and list what you could not see.

## 10. Finish gate

Any "no" is remaining work.
1. Is it specific to this product (it would not look the same on a competitor's site)?
2. Does it use the project's own tokens and components?
3. Are all reachable states built and seen?
4. Is the content real or honestly labelled as sample?
5. Does one element win each screen?
6. Are the limits (contrast, targets, keyboard, reduced motion) met, and did you say what you did not check?

Report in three lines:
- Decision: the main design choice and why.
- Changed: files and screens touched.
- Not verified: what you could not render or test.

## Sources

This skill is Muka's own text, informed by these MIT-licensed public skills:
- Emil Design Engineering (emil-design-eng): https://github.com/emilkowalski/skills
- Web Design Guidelines (Vercel): https://github.com/vercel-labs/agent-skills
- Anti UI Slop (UIZZE): https://github.com/uizze/uizze
- ThinkUI Anti-Slop: https://github.com/Dionisselami/thinkui
- UI UX Pro Max: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- Taste Skill: https://github.com/Leonxlnx/taste-skill
