---
name: code-review
description: Review a branch diff or simplify existing code, fixing what it finds. Use when asked to review changes, a branch, a PR, or to simplify code.
---

# Code Review and Simplification

## 1. Scope

A base or commit range named by the user wins. Otherwise:

- **Review (default):** all branch changes.
  1. Base: `git rev-parse --abbrev-ref origin/HEAD`; if that fails, `origin/main` or `origin/master`, then local `main` or `master`.
  2. `git merge-base HEAD <base>`, then `git diff <sha>` for committed and uncommitted changes.
  3. `git ls-files --others --exclude-standard :/` for new files, which `git diff` omits.
- **PR:** `gh pr view` and `gh pr diff`. Never check it out.
- **Simplify:** the files or functions the user named, changed or not. With no target, use the branch changes.

If there is nothing to review, say so and stop.

## 2. Review

- For large diffs, start with `--stat`. Skip lockfiles, generated and vendored files.
- Read every changed hunk (or the whole named target) with its surrounding code.
- Check callers of changed exports, signatures and schemas.
- Run the project's linter (without auto-fix), type check and tests.
- Report only what you verified in the code. If you can't verify it, make it a Question.

Check, in this order:

1. **Correctness:** logic bugs, null/empty states, off-by-one errors, error handling, races.
2. **Security and data safety:** secrets, debug bypasses, missing auth or input validation, injection, data leaks.
3. **Contracts and performance:** breaking changes to APIs, schemas or shared state; N+1 queries, memory leaks.
4. **Leftovers:** debug output (not intentional logging), commented-out code, `TODO` hacks.
5. **Simplicity and tests:** dead or duplicate code, reimplemented helpers or stdlib, needless abstraction or defensive checks, clever one-liners that hurt readability, new behavior without tests.

Ignore formatting and style that linters handle, naming nitpicks (unless a name misleads), and pre-existing issues the changes don't make worse. Existing complexity in a named simplification target is in scope.

## 3. Fix

Classify each finding:

- **Blocker:** bugs, security flaws, leftovers, breaking changes.
- **Simplify:** less complexity with identical behavior.
- **Suggestion:** optional clarity, performance, resilience or test improvement.
- **Question:** intent is unclear.

Rules:

- Apply Blocker and Simplify fixes without asking. Don't apply Suggestions or Questions.
- If a fix needs a product or API decision, make it a Question.
- Don't edit if the user asked for a report only, the code isn't checked out (PR), or edits aren't allowed (plan mode).
- For a committed secret, remove it and tell the user to rotate it. Don't rewrite history.
- After editing, run the formatter, linter and tests, and fix what your edits broke.

## 4. Report

- If clean, say in one line that it is ready to push, plus any assumptions.
- Otherwise group findings as Blocker, Simplify, Suggestion, Question, and mark applied ones **(fixed)**.
- For each: `path:line` in the current file and one sentence. Add a short snippet for fixes you did not apply.
- End with the checks you ran and their results.
- No intro, praise or summary of what the branch does.
