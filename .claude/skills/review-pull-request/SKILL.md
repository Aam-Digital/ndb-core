---
name: review-pull-request
description: Review an ndb-core pull request before merge. Checks what the linked issue asks for, reads the whole diff for bugs, and runs the checklist of problems our reviews catch again and again. Use when someone says "review this PR", "can you do a code review", "check PR 1234", "look at my pull request", "is this ready to merge", or wants a self-review of their own PR before asking for a human review. Works with a PR URL or number, or with the PR of the current branch.
argument-hint: <pr-url-or-number> (optional, defaults to the PR of the current branch)
---

# Review a pull request

Reviews an `ndb-core` PR the way our team's reviews usually go: first against what
the linked issue asks for, then against the problems that came up most often in
past reviews (see [patterns.md](patterns.md)). The result is a short terminal report.

It complements the other checks and does not replace them: the project conventions in
`AGENTS.md` are the baseline, CodeRabbit and CI run automatically, and a manual test of
the running PR deployment finds what no code review does. Do the manual test first when
you can.

## Steps

1. **Find the PR and its issue.** Use the PR from the argument or the request (URL or
   number), or the PR of the current branch if there is none, and ask if there is no PR
   either. Read the PR and its diff with `gh`, and the linked issue (`closes #`, `fixes #`,
   or a number in the title) with its comments, because scope often changes there. If
   there is no linked issue, say so and do not invent one. To read the PR's files, fetch
   it and use `git show pr-<n>:<path>` or a separate worktree. Never check it out in the
   user's working copy.
   **Review the latest state of both the PR and its base branch** (`baseRefName` from
   `gh pr view`), even if local copies exist from an earlier review:
   - PR: `git fetch origin +pull/<n>/head:pr-<n>`. The `+` replaces an older `pr-<n>`,
     also after a force-push.
   - Base: `git fetch origin <base>:<base>`. `/code-review` and `git diff <base>...pr-<n>`
     compare against the local branch, and a stale one pulls everything merged since into
     the review. If git refuses because the base is checked out in a working copy, run
     `git pull --ff-only` there if it has no uncommitted changes, otherwise ask the user.

   Then check that `git diff --name-only <base>...pr-<n>` lists the same files as the PR
   (`gh pr view <n> --json files`). If it does not (e.g. the PR is stacked on another
   unmerged PR), name the PR's own files or commit range for steps 2-4 and review only
   those.

   **Collect earlier decisions.** Read the PR description's `## Review notes` section, the
   replies in earlier review threads (resolved, "intended", "checked", "won't fix") and,
   if it exists, the local working file `.review/pr-<n>.md` (see below). A finding that was
   already fixed or dismissed is not raised again unless the code it points to changed
   since; then say so ("dismissed as intended in the last review, but line 80 changed").
   Also skip what an open CodeRabbit thread already raises, unless you disagree with it.

2. **Check coverage.** Compare the ask with what the diff changes and state one of: fully
   addressed / partially addressed (name the gap) / diff does not obviously match the
   issue / no linked issue.
3. **Read the diff for bugs.** If the built-in `/code-review` is available (Claude Code),
   run it on the fetched ref (`/code-review pr-<n>`, never with `--comment` or `--fix`)
   and do not read the diff for general bugs yourself as well. It must not change the
   user's working copy: if it needs files checked out, use a separate worktree, and
   compare `git branch --show-current` and `git status` before and after. If it did switch
   the branch, switch back and tell the user. If you or it ran an experiment to back a
   finding, the report states what was run, in what order and on which state of the tree
   (which ref, with or without local changes), or the number is not used as evidence. Its list reaches only you,
   not the user, and it does not verify its findings: check each against the code, drop
   those that do not hold or are in files the PR does not change (see step 1), and
   report the rest like your own. Otherwise read every hunk, plus the whole function
   around each hunk: a bug in an unchanged line of a touched function is in scope when the PR
   exposes it or fails to fix it. For each hunk ask what input, state or timing makes
   the line wrong. When the PR changes what a shared function, type or state means
   (e.g. a form can now be invalid with only a warning that may be saved), search the
   code outside the diff that relies on the old meaning and check it too: those callers
   break without being touched.
4. **Run the checklist in [patterns.md](patterns.md)** against the changed files, and
   check them against the conventions in `AGENTS.md` (the conventions check of
   `/code-review` only looks at `CLAUDE.md` files, so it skips them). Check each
   pattern on purpose, and do not skip one because it "looks irrelevant" before you
   have looked. If the PR touches deleting or overwriting data, sync/replication, login and tokens, or
   permissions, also run the [risky changes](patterns.md#risky-changes) checks there and
   flag it in the summary for an additional critical review by a core maintainer.
5. **Report** in the format below and nothing else, and write the same report to
   `.review/pr-<n>.md` (git ignores `.review/`). On a re-review, update that file instead of
   starting a new one: keep the IDs and statuses of earlier items and add new items with the
   next free number. Do not post anything to GitHub unless the user explicitly asks for that.

## Delegate the reading to sub-agents

If your tool can start sub-agents (e.g. Claude Code), keep step 1, `/code-review` and the
report in the main conversation, and hand steps 2 and 4 to one sub-agent that runs while
`/code-review` does. It does not see this conversation: give it the PR number and
fetched ref, the linked issue, the earlier decisions from step 1, anything the user said
about the review, steps 2 and 4 and the output format, and ask for the report only. Ask it for a file and line as proof
of every claim, also about config or test data, and for no style nits that break nothing
and that no rule in `AGENTS.md` or patterns.md covers. Use your own model for it, not a
smaller one, because a finding it misses cannot be recovered from its report. Check each
of its findings against the code before you report it and drop what does not hold.

Without `/code-review`, the sub-agent does step 3 as well. For a larger PR, first let a
fast exploration agent collect the code outside the diff that the change touches
(callers of changed functions, users of changed types, state or config keys), as
locations with one line on what is there each, and pass that on. It searches the
fetched `pr-<n>` (`git grep <term> pr-<n>`, `git show pr-<n>:<path>` or a separate
worktree), not the user's working copy, which may be on another branch.

## Output format

```
## Summary
<n> should fix, <n> minor, <n> edge cases. <One sentence: safe to merge after the
should-fix items, or what the biggest risk is.>

## Linked issue
#<n> — <title>
- <what it asks for, 1-3 bullets, plain language>
- Coverage: <fully / partially (name the gap) / no clear match / no linked issue found>

## Should fix
- **S1 · `<file>`, ~line <n>** — <what is wrong> when <the concrete input, state, or
  timing that triggers it>. Fix: <what to change>.

## Minor
- **M1 · `<file>`, ~line <n>** — <what to change and which rule it follows>.

## Edge cases to verify
- **E1 · <the situation in plain terms>** — <why the diff does not rule it out>.
  Check: <what to test or look at>.
```

What goes where:

- **Should fix:** something breaks for a user, for data, or for the next developer
  (a bug, a missing regression test, a broken pattern from patterns.md with a real effect).
- **Minor:** nothing breaks, but a rule in `AGENTS.md` or patterns.md is not followed, or a
  name or a duplicate makes the code harder to read. No taste-only nits. Leave the section
  out when it is empty.
- **Edge cases to verify:** written for someone deciding whether this is safe to ship, not
  for someone reading the code. Keep at most 5, most likely to break first, each
  answerable with "checked" or "intended". Leave out what a test in the PR already covers.

Rules for all sections:

- One bullet per finding. Never merge two findings into one bullet.
- Keep a bullet to 1-3 sentences. If it needs more, it is two findings.
- Number items `S1`, `M1`, `E1`, … so the user can say which to fix, post or ignore (e.g.
  "fix S1 S3 and all minor, post E2, ignore the rest"). The numbers are for the
  conversation and the working file only; leave them out of anything posted to GitHub.
- Lead with the ID and location in bold (``**S1 · `file.ts`, ~line 243**``) so anyone can
  jump to the code, then the problem, then the fix.
- Plain words over jargon, so a teammate skimming gets the problem without opening the diff.
- Sub-bullets only when one finding has distinct parts (e.g. two call sites of the same
  bug), one level deep at most.
- Never write "consider improving X". Say what breaks and when.
- If nothing is left under **Should fix**, write exactly this one line:
  `- No blocking issues found — nothing needs to change before merge.`

No praise, no restating the diff.

## After the report

The report is the overview. Then decide on each item, without losing track of the rest:

- **Walk through.** Unless the user already said what to do (e.g. "fix S1, ignore the
  rest"), end the report with one line offering to go through the items one at a time, and
  start only if the user accepts: should-fix items first, then edge
  cases, then all minor items as one batch. For each, show the bullet with the code it
  points to and ask: fix, post as a comment, ignore (with a reason), or discuss. Discuss
  until the user decides, then move on. The user can stop or jump ("back to S2") anytime.
- **Working file.** `.review/pr-<n>.md` holds the report with a status after each item:
  `open`, `fixed (<sha>)`, `commented`, `dismissed: <reason>` or `intended`. Update it after
  each decision. An item can also be refined in a separate conversation ("work on S3 of
  the review of PR 1234"), which updates its status there.
- **Fix or comment, by default.** On the user's own PR, fix should-fix items directly. On
  someone else's PR, comment inline, and give a clear, local bug a `suggestion` block.
  Design or scope questions are always comments, never fixes. A decision per item in the
  walk-through or by number overrides this default.
- **Edge cases for testers.** Edge cases that need a tester to try them in the app can also
  be added to the manual testing steps of the PR description (on the user's own PR), so
  they are read where testers look. They stay in the report too.
- **Posting to GitHub** (only when asked): one review with an inline comment per item,
  anchored at its line and labelled by kind (`**Should fix:** …`, `**Minor:** …`,
  `**Edge case to verify:** …`), so each gets its own thread and reply. Inline items get
  answers, a list of bullets in one top-level comment mostly does not. Keep the review body
  to the linked-issue part and one line saying the comments are AI-assisted and checked by
  the poster. For a small, self-contained fix, add a GitHub `suggestion` block the author
  can apply with one click.
- **Review notes in the PR description.** When the review round is done, carry over what
  others need to know into a `## Review notes` section of the PR description: open
  questions and items dismissed or left as intended, each with a short label and one-line
  reason. Fixed items need no entry. This section is what the next review (human or this
  skill) reads first, so dismissed points are not raised again. Also post a short PR
  comment with what was added or changed there, so the decision shows up in the timeline
  and notifications, not only as a silent edit of the description.
