# uicheck

Small checks for universal UI bugs in web apps and sites. `CATALOG.md` is the list of bugs.

## Commands

- Dev shell: `nix develop`. Run node only inside it.
- Test: `npm test`
- Run: `nix run path:.#static -- <dir>`, `nix run path:.#audit -- <uicheck.json>`
- Format: `nix fmt`
- Check: `nix flake check` (CI runs this on push and PR)

## Conventions

- Every rule has an entry in `CATALOG.md` with the same id as in the check output.
- New universal bug: add a catalog entry first. Add a check if one can catch it. Add a fixture test for each `static` rule.
- Keep dependencies small: `puppeteer-core` and `axe-core` only.

## Gotchas

- After you change `package-lock.json`, update `npmDepsHash` in `flake.nix`.
- Nix ignores files git does not know. Run `git add -N` on a new file first.

## Rules

- Before you finish a change, run `nix fmt`, `nix flake check` and `npm test`.
- Commit only when asked.
- Use Conventional Commits: `type(scope): summary`.
- After a change, update the docs it touches. Leave other sections alone.

## Writing

For docs, comments, commit messages and replies:

- Use ASD-STE100 Simplified Technical English (the `simple-english` skill).
- Use Orwell's rules: cut every word you can, use the short plain word, use the active voice, no jargon or stock phrases when an everyday word works.
