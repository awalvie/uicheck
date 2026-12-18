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
- Mark an element `data-uicheck-nocut` to fail if its text is cut.

## What it checks

- **static:** `viewport-fit=cover`, safe-area on fixed bottom bars, raw hex colours.
- **audit:** old `Last-Modified` header (stale cache). At 393x852, 768x1024 and 1440x900, light and dark: sideways overflow, cut text, console errors, tap targets under 44px (phone), axe-core violations.

## Develop

```
nix develop
npm test         # tests for the static check
nix fmt
nix flake check
```

After you change `package-lock.json`, update `npmDepsHash` in `flake.nix`.
