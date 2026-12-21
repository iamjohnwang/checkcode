# Agent skills

CheckCode ships a small skill suite plus the `checkcode` CLI. The suite is plain Markdown and has no runtime dependency beyond the CLI.

## Skills

| Skill | Stage | Edits source |
|---|---|---|
| `checkcode` | Router and stage selection | No |
| `checkcode-check` | Measure and report | No |
| `checkcode-suggest` | Diagnose and write a plan | No |
| `checkcode-apply` | Implement an approved plan | Yes, within scope |
| `checkcode-review` | Deprecated alias for the router | No |

The normal flow is `check` -> `suggest` -> `apply`:

- check writes `.checkcode/reports/report.json` and `summary.md`
- suggest writes `.checkcode/refactor/<YYYY-MM-DD>-<slug>.md`
- apply implements the approved plan and verifies it

## Common locations

| Agent convention | Example location |
|---|---|
| Project-level, agent-agnostic | `.agents/skills/` |
| Claude Code | `.claude/skills/` |
| OpenCode (Rune) project | `.opencode/skills/` |
| User-level | the agent's documented user skills directory |

Check your agent's documentation if it uses another path. Each skill folder needs `SKILL.md` and its `references/` directory.

## Copy

PowerShell:

```powershell
New-Item -ItemType Directory -Force .agents/skills | Out-Null
Copy-Item -Recurse -Force .\skills\checkcode* .\.agents\skills
```

POSIX shell:

```bash
mkdir -p .agents/skills
cp -R skills/checkcode* .agents/skills/
```

If your agent supports symlinks, link each skill directory instead of copying so updates propagate.

## Verify

1. Confirm the agent lists `checkcode`, `checkcode-check`, `checkcode-suggest`, and `checkcode-apply`.
2. Confirm the frontmatter name matches the folder.
3. Run the documented commands:

```bash
checkcode init
checkcode scan --format json
checkcode scan --format summary
checkcode baseline list
```

4. Ask the agent for a check-only pass and confirm it does not modify source.

## Invocation

Natural language or explicit skill references:

```text
@checkcode-check Scan the current repository and report metrics and coverage only.
@checkcode-suggest Propose a refactoring plan from the latest report; write the plan without editing source.
@checkcode-apply Execute the plan in .checkcode/refactor/2026-12-12-baseline.md.
```

There is no `/checkcode` slash command; use the skill references above.

## Updating

Re-copy the folders or update the symlinks after pulling a newer CheckCode revision. Keep local policy in `.checkcode/`; do not edit the installed skill copies.
