# Monthly security check

- [ ] `npm run doctor` shows no FAIL (data folder, hooks, guard, permissions, backup dates)
- [ ] `npm run guard` is clean
- [ ] `npm run backup`, and the new file is in the second copy too
- [ ] `npm audit` and `npm outdated` in each app: nothing high or critical; Dependabot pull requests dealt with
- [ ] macOS, the browser, Node and Claude Code are up to date on every Mac
- [ ] Desktop and Downloads hold no statements or exports
- [ ] Claude connectors: remove any not in use
- [ ] Browser extensions: remove any allowed on all sites that are not needed
- [ ] Apple, Google and GitHub: no device or session you do not know

Every six months: `npm run restore -- --drill --copy`. After each Claude Code update: `npm run check:claude`, then the hand checks in `.claude/rules/claude-runs.md` and `connectors.md`.
