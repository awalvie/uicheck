# uicheck

Small checks for UI bugs that every web app can have. `CATALOG.md` lists each bug and its fix.

## Adopt

1. Reference it from one place in your `justfile`: `uicheck := "github:awalvie/uicheck"` (or a local path).
2. Add `uicheck.json` (see below).
3. Add `just audit` (see the `substrate` template for the recipe).

## Run

```
nix run github:awalvie/uicheck#static -- .            # code checks
nix run github:awalvie/uicheck#audit -- uicheck.json  # browser checks
```

## uicheck.json

```json
{
  "tokens": "app/src/styles/tokens.css",
  "src": ["app/src"],
  "html": ["app/index.html"],
  "ignore": ["node_modules", "dist"],
  "baseUrl": "http://localhost:8099",
  "server": "PORT=8099 nix run .",
  "urls": ["/"],
  "audit": { "ignore": ["axe:region"] }
}
```

- `tokens`: the only file that may hold hex colours. Leave out to skip that rule.
- `server`: command that starts the app. Leave out if the server runs already.
- `audit.ignore`: rule ids to skip.
- `walk`: a module that drives the page through its screens (see below). Leave out to check each of `urls`.
- `audit.viewports`, `audit.schemes`: replace the default sizes and colour schemes.
- `audit.chromeArgs`: extra Chromium flags, for example `--host-resolver-rules=MAP app.test 127.0.0.1` to open the app on a plain-http host name.
- `shots.dir`: where `shots` writes, inside the project (default `shots`). It is emptied first.
- The server's output goes to a log file in the temp folder. A wait of over 10 minutes names it in the error.
- Mark an element `data-uicheck-nocut` to fail if its text is cut.
- Mark user content (a card, a note) `data-uicheck-user` so `wordy-block` skips it. Mark `main` content with `<main>`; `floating-block` needs it. Mark a `main` that sits on a full-window drawing `data-uicheck-scene="centred"` and its panel `data-uicheck-panel`: the panel must sit within 10% of the middle. `data-uicheck-scene="free"` skips the check.

## Walk module

`"walk": "app/tests/walk.mjs"` names a module. The audit runs it once per viewport, scheme and mode, in a fresh browser, and runs every check at each `state(name)` call.

```js
export const modes = [{ name: 'default' }, { name: 'http', host: 'app.test', initScript: '/* runs before the page */' }];
export default async function walk({ page, base, mode, vp, scheme, state }) {
  await page.goto(base);
  await state('home');
}
```

Flags `--viewport phone`, `--scheme dark` and `--mode <name>` run only that part.

`nix run path:.#shots -- uicheck.json [--dark]` runs the same walk and writes one PNG per state and one contact sheet per viewport (1400px wide).

## What it checks

- **static:** `viewport-fit=cover`, safe-area on fixed bottom bars, raw hex colours, unguarded `randomUUID` and `crypto.subtle`, `text-wrap: balance` with nowrap.
- **audit:** old `Last-Modified` header (stale cache). At 393x852, 768x1024 and 1440x900, light and dark: sideways overflow, cut text, console errors, tap targets under 44px (phone), text under a button (phone), axe-core violations, and `floating-block`, `button-lines`, `inset-mismatch`, `tight-gap`, `wordy-block` (limits: 64px, 2 lines, 4px, 8px; a text block over 25 words; a panel with a title and buttons over 2 sentences or 20 words). Also `uneven-gap` (icon buttons in a line with unlike space).
- **audit, load and tap** (phone, up to 4 `urls`): `lands-low`, and after a tap on a control that scrolls, `dead-scroll` and `late-text`. The audit taps in-page links and buttons such as "Learn more"; mark others `data-uicheck-scrolls`.

## How to review a UI

- Shoot the app as real users open it: the real host over plain http, first visit, no data, on a phone. Not only localhost with data.
- Look at every shot at full size. Ask what looks off. Do not only measure rules.
- Use a fresh reviewer who did not write the code. List findings first. Fix after.
- Review every state: empty, error, long text, dark.
- After each deploy, check that the browser got the new build (`Cache-Control: no-cache` on HTML).
- Put each bug that is universal into `CATALOG.md`, with a check if one can catch it.

## Develop

```
nix develop
npm test         # tests for the static check
nix fmt
nix flake check
```

After you change `package-lock.json`, update `npmDepsHash` in `flake.nix`.
