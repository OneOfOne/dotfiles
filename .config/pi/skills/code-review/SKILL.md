---

name: code-review
description: Review a branch diff or simplify existing code. Use when asked to review changes, a branch, a PR, or to simplify code.
---

# Code Review and Simplification Guidelines

## Core Mindset

- Inspect the branch diff against its base branch (e.g., `git diff main...HEAD` plus any uncommitted changes) and focus strictly on those changes and their immediate impact.
- Do a full review of all the changes and check for any bugs, security issues, or maintainability problems. Don't just skim for obvious issues.
- After implementing a fix, simplification, or improvement, re-run the formatter, linter and tests to ensure the code is clean and adheres to project standards.

## Simplify Code

- Prefer simple, readable code over complex or heavily optimized code, unless performance is critical.
- When asked to simplify code, focus on removing unnecessary complexity, redundant logic, and improving readability without changing the functionality.

## Review Priorities (In Order)

1. **Correctness & Edge Cases:** Flag logic bugs, unhandled null/empty states, off-by-one errors, broken error handling, and concurrency or race conditions.
2. **Security & Data Safety:** Flag hardcoded secrets, API keys, debug bypasses, missing auth checks, unvalidated inputs, and injection or data-leak risks.
3. **Side Effects & Contracts:** Identify breaking changes to public APIs, schemas, or shared state, as well as unintentional performance bottlenecks (e.g., N+1 queries, memory leaks).
4. **Branch Hygiene:** Flag leftover debug logs (`console.log`, `print`), commented-out code, and `TODO` hacks.
5. **Maintainability & Tests:** Flag overly complex logic that should be simplified, and note if new behavior or bug fixes lack test coverage.

## What to Ignore

- Formatting, whitespace, and style preferences covered by automated linters/formatters.
- Pre-existing issues in untouched files unless the branch changes make them worse or break them.
- Minor naming nitpicks unless a name actively misleads the reader about what the code does.
- "Clever" one-liners that sacrifice readability just to save lines of code.

## Output Format

- **If the branch is clean:** Reply briefly confirming it is ready to push and note any assumptions made.
- **If issues exist:** Group findings by severity:
    - **Blocker:** Bugs, security flaws, leftover secrets/debug code, or breaking changes that must be fixed before pushing.
    - **Simplify:** Concrete ways to cut unnecessary complexity, flatten nesting, or delete redundant code while keeping behavior identical.
    - **Suggestion:** Concrete improvements to clarity, performance, or resilience.
    - **Question:** Ambiguities where intent needs clarification.
- Reference exact file paths and line numbers for every finding.
- Include a short, copy-pasteable code snippet for every proposed fix or simplification.
- Be direct and concise. Skip introductory fluff, praise, and summarizing what the branch changes do.
