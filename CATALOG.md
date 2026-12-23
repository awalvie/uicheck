# Catalog

One entry per universal UI bug. The id matches the id in the check output.
Add a new entry when you find a bug that other apps can have. Add a check if you can.

## safe-area

- **Symptom:** Bar or button sits under the iPhone home line or notch.
- **Cause:** Viewport has no `viewport-fit=cover`, or a fixed bottom bar has no `env(safe-area-inset-bottom)`.
- **Check:** `static` (viewport tag, fixed + bottom CSS rule).
- **Fix:** Add `viewport-fit=cover`. Pad the bar with `env(safe-area-inset-bottom)`.

## cut-text

- **Symptom:** A count shows as "1…" instead of "143 new".
- **Cause:** `text-overflow: ellipsis` on a box that is too narrow for the number.
- **Check:** `audit` (only on elements marked `data-uicheck-nocut`).
- **Fix:** Never cut counts. Give the box `flex-shrink: 0` or shorten the label.

## overflow

- **Symptom:** Page is wider than the phone and scrolls sideways.
- **Cause:** Long word, header that does not shrink, or grid child with no `min-width: 0`.
- **Check:** `audit` (element rects against the window, at 393, 768 and 1440 px).
- **Fix:** Add `min-width: 0`, `overflow-wrap: anywhere`, or let the header wrap.

## focus-lost

- **Symptom:** After a dialog or sheet closes, focus falls to `<body>`. When a sheet opens, focus stays behind it.
- **Cause:** The opener is removed or not restored. The sheet takes no focus.
- **Check:** manual.
- **Fix:** Restore focus to the opener on close. Move focus into the sheet on open.

## toast-covers

- **Symptom:** A toast hides a button in an open sheet.
- **Cause:** Toast and sheet use the same screen edge and z-index.
- **Check:** manual.
- **Fix:** Offset the toast above open sheets, or show it in the sheet.

## key-types-in-field

- **Symptom:** A shortcut key opens a field and the key is typed into it.
- **Cause:** The key event is not stopped before focus moves.
- **Check:** manual.
- **Fix:** Call `preventDefault()` on the shortcut key.

## esc-double

- **Symptom:** Esc closes a dialog and also runs the screen's own Esc action.
- **Cause:** The key event bubbles to a global handler.
- **Check:** manual.
- **Fix:** Stop the event in the dialog, or skip the global handler while a dialog is open.

## nested-boxes

- **Symptom:** Three boxes inside each other on a phone. Little room left for content.
- **Cause:** Card in a panel in a page, each with border and padding.
- **Check:** manual. Shoot a phone and count the borders between the edge and the text.
- **Fix:** Drop borders and padding of the outer levels on small screens.

## plural

- **Symptom:** "1 cards".
- **Cause:** The count is put in text with no plural rule.
- **Check:** manual (grep for `} cards`, or use `Intl.PluralRules`).
- **Fix:** Use one `plural(n, one, other)` helper for all counts.

## console-error

- **Symptom:** The console shows errors for things that are expected (bad file, no permission).
- **Cause:** `console.error` used for handled cases.
- **Check:** `audit` (fails on any console error on load).
- **Fix:** Show the error to the user. Log only real bugs.

## tap-target

- **Symptom:** Buttons are hard to hit on a phone.
- **Cause:** Target under 44 by 44 px.
- **Check:** `audit` (phone size, buttons and links).
- **Fix:** Raise `min-height` and `min-width` to 44px, or pad the hit area.

## contrast

- **Symptom:** Text is hard to read, for example on a drawing or in dark mode.
- **Cause:** Text colour is too close to the colour behind it.
- **Check:** `audit` (axe `color-contrast`, light and dark). Text on images: manual.
- **Fix:** Use a text token with enough contrast. Put a plain backing behind text on a drawing.

## raw-hex

- **Symptom:** Colours differ between screens. Dark mode misses some.
- **Cause:** Hex colours used in components, not tokens.
- **Check:** `static` (needs `tokens` in `uicheck.json`).
- **Fix:** Add a token. Use `var(--token)`.
- **Exception:** a file that must hold the colours of another program's format. Name its exact path in `static.rawHexAllowed` in `uicheck.json`. The other checks still read that file.

## stale-cache

- **Symptom:** A phone (most of all an iOS home-screen web app) keeps the old version after a deploy.
- **Cause:** Files served from the Nix store all have mtime 1970. `Last-Modified` and the ETag never change, so browsers revalidate and get 304.
- **Check:** `audit` (fails if the page's `Last-Modified` is before 2000).
- **Fix:** Serve a copy dated at start (banki, `flake.nix`), or send `Cache-Control: no-cache` for `index.html`.

## insecure-context

- **Symptom:** Import or save fails only when the site opens over plain http on a LAN or tailnet name. The error is vague.
- **Cause:** `crypto.randomUUID`, `crypto.subtle`, OPFS, clipboard and service workers exist only in secure contexts (https or localhost).
- **Check:** `static` (flags `randomUUID(` and `crypto.subtle` in a file with no `typeof crypto.randomUUID` or `isSecureContext` guard).
- **Fix:** Fall back (UUID from `getRandomValues`, a small pure SHA-1). Test the app over http on a host that is not localhost.

## orphan-line

- **Symptom:** One short status line floats top-left above centred content. It reads as a leftover.
- **Cause:** A page-level message styled as plain text.
- **Check:** manual.
- **Fix:** Show page-level messages in one full-width notice component with an icon.

## text-under-control

- **Symptom:** On a small phone, text forced to one line (nowrap) slides under a button next to it.
- **Cause:** The text cannot wrap and has no room reserved.
- **Check:** `audit` (phone sizes: text overlaps a button, link or `[role=button]` that is not its parent or child).
- **Fix:** Use shorter words on phone, let the text wrap, or give it `min-width: 0` and reserve room.

## tree-indent

- **Symptom:** Sub-items indent the wrong way or unevenly. A child label starts left of its parent label.
- **Cause:** The gap for the expand arrow is dropped on some rows.
- **Check:** manual. Compare the x of a child label with its parent label at every width.
- **Fix:** Use one indent token. Leaf rows keep the alignment without an empty gap.

## balance-nowrap

- **Symptom:** A title meant to cut with "…" wraps over many lines.
- **Cause:** `text-wrap: balance` (a shorthand) after `white-space: nowrap` turns wrapping back on.
- **Check:** `static` (a rule, or one selector in a file, that sets `text-wrap: balance|pretty` with `white-space: nowrap` or `text-overflow: ellipsis`).
- **Fix:** Use `text-wrap-style: balance`, or drop balance where text must stay on one line.

## stale-counts

- **Symptom:** Counts on a list screen stay old after actions elsewhere or on a new day.
- **Cause:** Derived counts are read once and kept.
- **Check:** manual.
- **Fix:** Read the counts again when the screen opens or the app regains focus.

## icon-spill

- **Symptom:** A shape in an app or README icon pokes past the rounded corners of the box.
- **Cause:** The drawing is not clipped to the box.
- **Check:** manual. Render the SVG on white at 96px and look.
- **Fix:** Clip the drawing to the rounded rect with `clipPath`.

## joined-counts

- **Symptom:** Two counts side by side read as one phrase, for example "Nothing due 6 new".
- **Cause:** No separator between the counts.
- **Check:** manual.
- **Fix:** Put a separator (·) between them, or drop the redundant one.

## floating-block

- **Symptom:** The main content sits alone in the middle of empty space. Nothing starts under the band or title.
- **Cause:** An empty state or result is centred in the page with `align-content: center` or `margin: auto`.
- **Check:** `audit` (inside `main`: more than 64px of space above and below the content, and the content fills under 60% of the height). A `main` on a full-window drawing carries `data-uicheck-scene="centred"` and its panel `data-uicheck-panel`: the panel must sit within 10% of the middle (a panel that fills the screen is judged like a page). `data-uicheck-scene="free"` skips the check.
- **Fix:** Start the content under the band, on the title's left edge. Do not centre it in the page.

## button-lines

- **Symptom:** A button shows its label on three rows or more (name, small fact, key hint).
- **Cause:** Too many parts stacked in one button, or a narrow button that wraps its words.
- **Check:** `audit` (lines of text inside a `button` or `[role=button]`; fails above 2).
- **Fix:** Name, then one small fact. Drop the rest or widen the button.

## inset-mismatch

- **Symptom:** A list row has more room on the left than on the right. The action sits closer to the edge than the icon.
- **Cause:** Different padding on the two sides, often one side patched for a small phone.
- **Check:** `audit` (a row that fills its width: the left and right inner space differ by 4px or more).
- **Fix:** Use one padding on both sides, in one rule.

## tight-gap

- **Symptom:** Icon, name, count or action in one row touch each other.
- **Cause:** No `gap` between the parts, or a gap cut to fit a small phone.
- **Check:** `audit` (flex rows: 0 to 8px between neighbours that share a line; parts that overlap are not counted).
- **Fix:** Set `gap` to 8px or more. If the row is too tight, drop a part on phones.

## wordy-block

- **Symptom:** A result or empty state has a pile of small notes under its title. A block of text reads like a manual.
- **Cause:** Each fact gets its own sentence. Help text sits next to the result it follows.
- **Check:** `audit` (a text block over 25 words, or a panel, dialog or sheet with a title and buttons whose text, counted all together, has more than 2 sentences or 20 words). Skipped: user content (`data-uicheck-user`) and `data-uicheck-prose` (reference lists).
- **Fix:** Say it once. A result is a title, one line and the buttons. Move help behind a link.

## covered-text

- **Symptom:** A dialog sits over a block of text. Part of it shows beside the dialog ("file here"). It reads as a bug.
- **Cause:** The dialog is not the only thing on the page that holds text. The scrim is light, so the page behind stays readable.
- **Check:** `audit` (a text block where some points are under a dialog or sheet and some are not; fails unless a scrim of 75% or more hides all of it. A sheet that cuts through one line of text from below is not flagged; text that its own box cuts or scrolls away does not count, here or in `text-under-control`. Text behind a bar fixed at the top or bottom does not count when a scroll of the page brings it clear).
- **Fix:** Hide the content behind the dialog, or use a heavy scrim. Do not leave a half-hidden line.

## uneven-gap

- **Symptom:** In a row of icon buttons, two stand closer than the next two. A menu button looks far off, because its lines are small in a wide tap area.
- **Cause:** The gap is set between boxes, not between what a person sees.
- **Check:** `audit` (three or more icon buttons in one line: the seen spaces differ by more than 4px and by 30%). Skipped: a toolbar, a radio group, a tab list, and buttons with a line or a word between them.
- **Fix:** Set one space between the icons. Take the padding of the wide button off with a negative margin.

## dead-scroll

- **Symptom:** A tap on "See how it works" or an in-page link does nothing.
- **Cause:** Scroll snap pulls the page back, or a script stops the scroll.
- **Check:** `audit` (phone: taps up to 3 controls on the first screen, and fails if one asks for a scroll of 40px or more and 1 s later nothing has moved). Tapped: in-page links, buttons with words such as "Learn more" or "See how", and `data-uicheck-scrolls`.
- **Fix:** Scroll to a snap point, or drop mandatory snap.

## late-text

- **Symptom:** A tap scrolls to a screen with no words. They come seconds later.
- **Cause:** The text waits for an animation to end.
- **Check:** `audit` (phone, the same taps: no words outside the header 1.5 s after the tap, not counting `aria-hidden` drawings, and words then come by themselves within 7 s).
- **Fix:** Show the title first. Animate the rest after it.

## lands-low

- **Symptom:** On a phone the site opens at the bottom of the page.
- **Cause:** A script, a restored scroll place, scroll snap or autofocus moves the page on load.
- **Check:** `audit` (phone: after the first load the page is at its bottom, with no `#` in the address).
- **Fix:** Start at the top. Do not focus a field below the first screen.
