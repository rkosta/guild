# Guild — v5.0.0 (Herdr and Orca panes)

Guild is a set of multi-agent workflows for Claude Code. Today it has one: `/quest`, the dev flow.

A small multi-agent workflow for Claude Code, installed once in your user folder and available in every project. Three ways to run it:

| Command | Where agents run | Use when |
|---|---|---|
| `/quest-herdr` | Each agent in its own Herdr pane — you watch them all work | You're inside Herdr |
| `/quest-orca` | Each agent in its own Orca pane, as a supervised Orca worker | You're inside an Orca terminal |
| `/quest` | Subagents inside one session | Anywhere else |

All three use the same five agent files, the same tiers and the same plan format.

## Install

macOS / Linux:
```bash
./scripts/install.sh
```

Or by hand, from inside this folder:
```bash
mkdir -p ~/.claude/agents ~/.claude/commands
cp agents/*.md   ~/.claude/agents/
cp commands/*.md ~/.claude/commands/
```

Windows (PowerShell):
```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\agents","$HOME\.claude\commands" | Out-Null
Copy-Item agents\*.md   "$HOME\.claude\agents\"
Copy-Item commands\*.md "$HOME\.claude\commands\"
```

Restart Claude Code, then check with `/agents` — the five agents should show under **User**.

The final PR review needs the `pr-review-toolkit` plugin from the official Claude plugin marketplace. Without it, the run still finishes and the last step reports that it could not run.

### Extra setup for the Herdr version
1. Install Herdr's Claude Code integration, so Herdr reports agent state (working / idle / blocked) reliably instead of guessing from the screen:
   ```bash
   herdr integration install claude
   ```
2. Let the orchestrator run `herdr` commands without asking every time. Add to `~/.claude/settings.json`:
   ```json
   { "permissions": { "allow": ["Bash(herdr *)"] } }
   ```
   (Merge into your existing `permissions.allow` list if you have one.)
3. Optional: install Herdr's agent skill as a safety net for the orchestrator. The command already follows its rules, so it works without it:
   ```bash
   npx skills add herdrdev/herdr --skill herdr -g
   ```

### Extra setup for the Orca version
1. Run Claude Code inside an Orca terminal. Orca puts its `orca` CLI on the PATH there and sets `ORCA_TERMINAL_HANDLE`, which the command checks for.
2. Let the orchestrator run `orca` commands without asking every time. Add to `~/.claude/settings.json`:
   ```json
   { "permissions": { "allow": ["Bash(orca *)"] } }
   ```
   (Merge into your existing `permissions.allow` list if you have one.)

## Using the Herdr version

Open a Herdr pane in your project, start `claude`, and run:
```
/quest-herdr Add pagination to GET /orders, 20 items per page by default
```

Layout it builds in the current tab (if your pane is under ~210 columns wide, it opens a new tab instead and says so, so the agents get the full width):
```
┌──────────────┬───────────┬───────────┐
│              │ analyst   │ reviewer  │
│ orchestrator │           │           │
│   (you)      ├───────────┼───────────┤
│              │ developer │pr-reviewer│
│              │           │           │
│              │           │           │
└──────────────┴───────────┴───────────┘
```

How it works:
- Each agent is a real Claude Code session started with `claude --agent <role> --model <tier model>`, so it uses the same role file and tool limits as the subagent version.
- The orchestrator never pastes long prompts into panes. It writes a **brief** file and tells the agent "Read <brief> and do what it says". The agent writes its result to a **handoff** file. Everything is readable afterwards:
  ```
  .guild/<task>/
  ├── plan.md
  ├── briefs/     T1-dev-developer.md, T1-review-reviewer.md, …
  └── handoffs/   same names — what each agent concluded
  ```
- Agents start in `auto` permission mode, so they rarely ask. If one still blocks on a permission prompt, it waits **in that agent's pane**; the orchestrator notices the agent is blocked and tells you which pane needs you. It never approves anything on your behalf.
- Each session is named `<slug>-<role>` (e.g. `add-login-developer`), so you can reopen it later with `claude --resume <name>` or `/resume`.
- Agents stay alive for the whole run, so the developer remembers context across fix rounds. When the run ends, the panes stay open so you can scroll back; at the end the orchestrator asks whether to close them (it never closes anything on its own).

## Using the Orca version

Open an Orca terminal in your project, start `claude`, and run:
```
/quest-orca Add pagination to GET /orders, 20 items per page by default
```

The agents get their own tab, "quest <slug>", with the same grid (pr-reviewer under reviewer). You stay in your own tab and talk to the orchestrator there.

How it differs from the Herdr version:
- Each step is a **supervised Orca worker** task. Orca adds its own short preamble to the brief, telling the agent how to report back. The agent still writes the same handoff file, then sends `worker_done`.
- The orchestrator waits on Orca's mailbox (`check --wait`) and carries on as soon as a worker reports. You don't need to nudge it. While it waits you can't chat with it (press Escape to interrupt), same as in the Herdr version.
- A worker can **ask the orchestrator a question** mid-task. The orchestrator answers from the plan, or asks you and passes your answer on.
- Each quest gets its own Orca Run, so its messages never mix with other runs.
- If an agent gets stuck on a permission prompt or the first-run "trust this folder" dialog, the orchestrator tells you which pane needs you. It never answers for you.
- At the end it asks whether to close the agent panes, and closes nothing without your yes.

**Headroom (optional).** Add `--headroom` to route every agent through a running Headroom proxy:
```
/quest-orca --tier light --headroom Add pagination to GET /orders
```
Each pane then starts with `headroom wrap claude --no-proxy --port <port> --code-memory none -- --agent <role> …`. The proxy must already be up (start the orchestrator with `headroom wrap claude`, or run `headroom proxy`); the port comes from the orchestrator's `ANTHROPIC_BASE_URL`, else `$HEADROOM_PORT`, else 8787. Without the flag, agents run plain `claude`. Wrapped sessions can't use Remote Control (`/rc`).

## Tiers

The tier sets which model each agent runs on. Default is **standard**.

| Tier | analyst | challenger | developer | reviewer | pr-reviewer |
|---|---|---|---|---|---|
| light | sonnet | sonnet | sonnet | sonnet | sonnet |
| standard | opus | opus | sonnet | opus | opus |
| complex | opus | opus | opus | opus | opus |

```
/quest-herdr --tier complex Replace the auth middleware with JWT validation
```

The table lives in each command file (`quest.md`, `quest-herdr.md`, `quest-orca.md`). The plan records the tier and models under `## Workflow`, every agent run is logged under `## Run log` with its start/end time and minutes, and the final summary repeats both plus the total wall-clock time and minutes per role. At approval the orchestrator also shows roughly how many agent runs the plan means. In the Herdr and Orca versions each pane is also labelled `<role> · <model>`.

## Flow

```
analyst ──► plan.md ──► YOU APPROVE
                           │
            ┌──────────────┘
            ▼   (per task)
        developer (test-first) ──► reviewer
            ▲                          │
            └──── CHANGES_REQUESTED ───┘  (max 2 rounds, then escalate to you; re-reviews check only the must-fix items)
                                    │ PASS
                                    ▼
                               next task → summary → pr-reviewer → its output, unchanged, to you
                                                          │ introduced Critical/Important, and you say go
                                                          ▼
                                             one fix round (analyst → developer → reviewer), then the finish line
```

A risky plan adds, before your approval: `analyst ──► situations table ──► challenger (once) ──► analyst revision if GAPS`.

| Agent | Job | Can edit code? |
|---|---|---|
| analyst | Understand the ask, verify how outside code behaves on failure/empty paths, requirements, acceptance criteria, a few vertical-slice tasks with blockers | Only writes the plan (Bash for read-only inspection) |
| challenger | Risky plans only, once: attacks the plan before code exists. Looks for a situation the table misses or gets wrong, and for a fact the design assumes without proof. Replies HOLDS or GAPS | No — only writes its handoff file |
| developer | Implements one task at a time test-first (writes a failing test per acceptance criterion, then the code), applies review fixes | Yes |
| reviewer | Checks the task's snapshot diff against acceptance criteria and that each one has a behavior test, runs build + tests. On a risky plan: reviews row by row and breaks the code once per behaviour to prove a test fails | Never keeps a change: it restores each break from the end snapshot, and the orchestrator checks the tree. Also writes its handoff file |
| pr-reviewer | Runs `pr-review-toolkit:review-pr` once at the end (all aspects except `simplify`, which edits code) over the whole run's snapshot diff, with every finding tagged `[introduced]`, `[pre-existing]`, `[speculative]` or `[accepted]`, and returns the output. Nothing is fixed automatically | No — only writes its handoff file |

Extra tools beyond file/Bash access: all agents get `codegraph_explore` (used only if the project has `.codegraph/`); analyst, developer and reviewer also get the Figma read tools (`create_session` first; the challenger has none) and analyst/developer get `Skill` (for `figma-design-to-code`). The analyst also gets read-only Jira tools from the claude.ai Atlassian connector, so a task like `/quest ABC-123` or one with a Jira link pulls in the ticket's description and comments; it never writes to Jira. If an MCP server isn't installed, those tools are simply unavailable. Agents never get Herdr or Artifact tools, and the agent files never mention Herdr or Orca.

Plans and handoffs are git-ignored through `.git/info/exclude`, so `.gitignore` is never touched. Linters and formatters don't read that file, so they may still see `.guild/`. Agents ignore those findings and never edit lint/format config to hide them, and they run formatters in write mode only on the files they changed. Delete `.guild/` whenever you like.

## Risky plans

Some work breaks in ways acceptance criteria don't catch: timing or ordering, shared or global state, two parts that must cooperate, caching, concurrency, or a migration. Mark it yourself, or let the analyst rate it (it shows its reason at approval):
```
/quest --tier complex --risky Fire the page-view event once per page, across load, hydration and navigation
```

A risky plan takes extra steps. Every other plan runs without them.
- **Situations table.** The analyst lists what can happen in which order: every event (also ones the feature doesn't own, like a navigation or a re-render), the fixed orderings, every other interleaving, and absences and failures. Each row has an expected end state, a test layer and a status: `must hold`, `accepted exception` or `pre-existing`. Anything the design treats as unique, ordered, stable or always present needs proof from the code.
- **Challenger.** One read-only run attacks the table before any code exists. If it finds a plan gap, the analyst answers it once. You see the result at approval, in plain language, with every accepted exception by name and every `must hold` row that no test covers.
- **A test per row.** The developer writes one test per row that names a test layer. The reviewer checks row by row, then breaks the code itself once per behaviour and confirms a test fails. It restores each break from the end snapshot, and the orchestrator compares the tree hash to make sure nothing stayed behind.
- **Plan gaps.** If the developer or the reviewer finds a situation the table lacks, the task stops. The analyst updates the table, you approve the changed rows, and the task gets a full review. No code fix closes a plan gap.
- **Your decisions stay yours.** The orchestrator asks before it accepts a known defect or a trade-off between two harms, adds an accepted exception, or moves a defect this work introduced into a ticket or the backlog.

Cost: one challenger run, one more analyst run when it finds something, and one stop per plan gap. The terms are in `GLOSSARY.md`.

**Snapshots, never commits.** In a git repo the orchestrator records fixed points as dangling commit objects (`git add -A` into a temporary index, `git write-tree`, `git commit-tree`): `Base:` before the first task, `Task base:` before each task, `End:` before the PR review. Reviewers read `git diff` between two snapshots, so earlier tasks and old code don't come back as new findings. Snapshots run no hooks, move no branch, leave the staging area alone, respect `.gitignore` and `.git/info/exclude`, are never pushed, and git prunes them after about two weeks. `git status`, `git branch` and `git log --all` look the same before and after a run. Outside git, the agents get changed-file lists instead.

**When the run stops.** The PR review's `[pre-existing]` and `[speculative]` findings go to `.guild/backlog.md` (`<date> | <slug> | <tag> | <file:line> | <summary>`). `[accepted]` findings (your developer's-call items, accepted exceptions and limits you accepted during the run) are counted, not filed. For `[introduced]` Critical or Important findings the orchestrator proposes one fix round inside the run and waits for your go-ahead; it never proposes a ticket for them and never runs a second PR review. **The finish line:** every task reached PASS, the PR review ran once, and its fix round (if any) reached PASS. On a risky plan, also: every `must hold` row with a test layer has a test that was seen to fail, and no plan gap is open. The wrap-up lists checks only a person can do (hardware, real data, a deploy, a manual UI pass) and recommends doing them before any follow-up.

## Known limits (Herdr version)
- At the start it lists panes left over from earlier runs and asks once whether to close them (never without your yes). Agent handles are `<slug>-<role>`, so leftovers don't block a new run; just don't reuse a slug that's still alive.
- The first time Claude Code opens a repo it may ask whether to trust the folder. The orchestrator tells you which pane is waiting; answer it there.
- On a risky plan a fifth pane (challenger) is split off the analyst pane after the plan is in.
- On a narrow screen the 2×2 grid gets cramped; the orchestrator automatically puts the agents in a separate tab.
- If an agent's prompt looks unusual, Herdr may report it as idle instead of blocked. If the orchestrator seems stuck, check the agent panes.
- Long tasks: the orchestrator waits in 9-minute chunks (inside Claude Code's 10-minute limit for one command) and keeps waiting until the handoff file appears.

## Ideas for later
- Escalate a tier in the fix loop (e.g. retry on opus after 2 failed reviews)
- Run independent tasks in parallel, each developer in its own pane or worktree
- Git branch per task and auto-commit on PASS
- Pull tasks from GitHub/Jira issues
