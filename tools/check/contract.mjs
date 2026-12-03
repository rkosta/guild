import { listMd, read } from "./lib.mjs";

const TAGS = ["[introduced]", "[pre-existing]", "[speculative]"];
const COMMANDS = ["commands/quest.md", "commands/quest-herdr.md", "commands/quest-orca.md"];

/** A `## Heading` section of a Markdown file, up to the next `## `. */
const section = (text, heading) => text.match(new RegExp(`^## ${heading}\\n[\\s\\S]*?(?=^## )`, "m"))?.[0];

export function checkContract(root) {
  const errors = [];
  const fail = (file, msg) => errors.push(`${file}: ${msg}`);

  // Every agent keeps a fixed reply format; mode-specific wiring stays out.
  for (const file of listMd(root, "agents")) {
    const path = `agents/${file}`;
    const text = read(root, path);
    if (file === "analyst.md") {
      // The analyst's contract is the plan file, not a reply format.
      for (const heading of ["## Output", "## Run log", "## Tasks", "## Acceptance criteria"]) {
        if (!new RegExp(`^${heading}\\s*$`, "m").test(text)) fail(path, `missing '${heading}' (the orchestrator relies on the plan structure)`);
      }
      // Task fields other agents read: developer (Tests needed), orchestrators (Status), later parallel runs (Blocked by).
      for (const field of ["- Tests needed:", "- Blocked by:", "- Status: todo"]) {
        if (!text.includes(field)) fail(path, `plan template must keep the task field '${field}'`);
      }
      // Outside behavior the plan relies on is verified, not assumed.
      if (!/^## Verified behavior\s*$/m.test(text)) fail(path, "plan template must keep '## Verified behavior'");
      // Risky plans: the orchestrators read the risk line, every other agent reads the table.
      if (!text.includes("- Risk: risky")) fail(path, "plan template must keep the '- Risk: risky' line (orchestrators branch on it)");
      if (!/^## Situations\s*$/m.test(text)) fail(path, "plan template must keep '## Situations' (risky plans are built and reviewed against it)");
    } else if (!/^## Reply format\s*$/m.test(text)) {
      fail(path, "missing '## Reply format' section");
    }
    if (/herdr/i.test(text)) fail(path, "agent files are shared by every mode and must not mention Herdr");
    if (/\borca\b/i.test(text)) fail(path, "agent files are shared by every mode and must not mention Orca");
    if (/^STATUS:/m.test(text)) fail(path, "STATUS lines belong in the orchestrator's briefs, not the agent file");
  }

  // The reviewer's verdict is what both orchestrators branch on.
  const reviewer = read(root, "agents/reviewer.md");
  if (!/\*\*Verdict:\*\*\s*PASS or CHANGES_REQUESTED/.test(reviewer)) {
    fail("agents/reviewer.md", "reply format must contain '**Verdict:** PASS or CHANGES_REQUESTED'");
  }
  // The developer writes the tests (test-first); the orchestrators report its test fields.
  const developer = read(root, "agents/developer.md");
  for (const field of ["**Tests:**", "**Red:**", "**Test result:**"]) {
    if (!developer.includes(field)) fail("agents/developer.md", `reply format must contain '${field}' (the developer owns the tests)`);
  }
  // Re-reviews: orchestrators brief them, the reviewer knows how to scope one.
  if (!/^## Re-reviews\s*$/m.test(reviewer)) fail("agents/reviewer.md", "missing '## Re-reviews' (orchestrators brief fix rounds as re-reviews)");
  // Reviews are scoped to snapshot diffs; PR-review findings carry origin tags the orchestrators file.
  if (!reviewer.includes("git diff <base> <end>")) fail("agents/reviewer.md", "must review 'git diff <base> <end>' when given snapshots");
  const prReviewer = read(root, "agents/pr-reviewer.md");
  for (const tag of [...TAGS, "[accepted]"]) {
    if (!prReviewer.includes(tag)) fail("agents/pr-reviewer.md", `review agents must tag findings with '${tag}'`);
  }

  // Risky plans: plan gaps travel from developer and reviewer to the orchestrators.
  if (!developer.includes("**Plan gap:**")) fail("agents/developer.md", "reply format must contain '**Plan gap:**' (risky plans)");
  if (!reviewer.includes("**Plan gaps:**")) fail("agents/reviewer.md", "reply format must contain '**Plan gaps:**' (risky plans)");
  // The reviewer may break code on a risky plan only because it restores from the end snapshot.
  if (!reviewer.includes("git restore --source=<end> --worktree")) fail("agents/reviewer.md", "a mutation must be restored with 'git restore --source=<end> --worktree'");
  const challenger = read(root, "agents/challenger.md");
  if (!/\*\*Verdict:\*\*\s*HOLDS or GAPS/.test(challenger)) fail("agents/challenger.md", "reply format must contain '**Verdict:** HOLDS or GAPS'");

  // The risky-plan rules are one text, repeated in every orchestrator.
  const shared = ["Risky plans", "Finish line", "Decisions that are the user's"];
  const reference = read(root, COMMANDS[0]);
  for (const file of COMMANDS) {
    const text = read(root, file);
    for (const heading of shared) {
      const own = section(text, heading);
      if (!own) fail(file, `missing '## ${heading}'`);
      else if (own.replaceAll("subagent", "agent") !== section(reference, heading)?.replaceAll("subagent", "agent")) fail(file, `'## ${heading}' differs from ${COMMANDS[0]}`);
    }
    if (!text.includes("[accepted]") || !text.includes("accepted list")) fail(file, "must pass the accepted list to the PR review and handle '[accepted]' findings");
    if (!text.includes("^{tree}") || !text.includes("git restore --source=<end> --worktree")) fail(file, "must compare tree hashes after a risky review and restore from the end snapshot");
    if (!text.includes("**challenger**") && !/step `challenge`/.test(text)) fail(file, "must run the challenger on a risky plan");
    if (!text.includes("`Plan gap`")) fail(file, "must stop a task on a 'Plan gap'");
    if (!text.includes("Don't run the pr-reviewer again")) fail(file, "the fix round after the PR review must not run the pr-reviewer again");
  }

  for (const file of COMMANDS) {
    const text = read(root, file);
    if (!/\*\*re-review\*\*/.test(text)) fail(file, "fix loop must re-run the reviewer as a **re-review**");
    if (!text.includes("<HH:MM>–<HH:MM> (<n>m)")) fail(file, "run log lines must carry '<HH:MM>–<HH:MM> (<n>m)' timing");
    if (!text.includes("agent runs (developer + reviewer each)")) fail(file, "approval must show the agent-run estimate");
    if (/\btester\b/i.test(text)) fail(file, "there is no tester agent; the developer writes the tests");
    if (!/CHANGES_REQUESTED/.test(text) || !/\bPASS\b/.test(text)) fail(file, "must handle both PASS and CHANGES_REQUESTED verdicts");
    if (!text.includes("git commit-tree") || !text.includes("Task base:")) fail(file, "must take dangling snapshots (commit-tree) and record 'Task base:'");
    if (!text.includes("Never commit, stage, stash or switch branches")) fail(file, "must forbid committing, staging, stashing and switching branches");
    if (!text.includes(".guild/backlog.md") || !TAGS.every((tag) => text.includes(tag))) fail(file, "must file tagged PR-review findings in .guild/backlog.md");
  }

  // Herdr mode: handoff completion signal and brief hygiene.
  const herdr = read(root, "commands/quest-herdr.md");
  if (!herdr.includes("STATUS: complete") || !herdr.includes("STATUS: blocked")) {
    fail("commands/quest-herdr.md", "must define both 'STATUS: complete' and 'STATUS: blocked' handoff lines");
  }
  herdr.split("\n").forEach((line, i) => {
    if (/^\s*>/.test(line) && /herdr/i.test(line)) {
      fail("commands/quest-herdr.md", `line ${i + 1}: brief text must not mention Herdr (workers would load its skill)`);
    }
  });

  // Orca mode: same handoff STATUS lines, plus Orca's worker_done; briefs stay Orca-free.
  const orca = read(root, "commands/quest-orca.md");
  if (!orca.includes("STATUS: complete") || !orca.includes("STATUS: blocked")) {
    fail("commands/quest-orca.md", "must define both 'STATUS: complete' and 'STATUS: blocked' handoff lines");
  }
  if (!orca.includes("worker_done")) fail("commands/quest-orca.md", "must tell workers to report with worker_done");
  orca.split("\n").forEach((line, i) => {
    if (/^\s*>/.test(line) && /\borca\b/i.test(line)) {
      fail("commands/quest-orca.md", `line ${i + 1}: brief text must not mention Orca (Orca's preamble covers the protocol)`);
    }
  });

  return errors;
}
