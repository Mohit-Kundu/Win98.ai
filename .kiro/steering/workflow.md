# Workflow

## Bug fixes
Follow the bugfix spec pattern used in `.kiro/specs/`:
1. Write a failing test that reproduces the bug (the bug-condition test).
2. Write preservation tests on the unfixed code for behavior that must not change.
3. Make the smallest fix. Prefer one shared helper over duplicated expressions.
4. Re-run the same tests. Do not rewrite them to make them pass.

## Commits
- Conventional Commits: `type(scope): summary`, imperative, lowercase, 72 characters or fewer. Scopes seen in history: `explorer`, `paint`, `cmd`, `server`, `ui`, `kiro`.
- Stage files by explicit path. Never force push. Ask before committing or pushing.
- Never commit `.env` or other secrets.
