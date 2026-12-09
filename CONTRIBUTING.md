# Contributing

Read [AGENTS.md](AGENTS.md) and [HYPNO_PROJECT.md](HYPNO_PROJECT.md) before making changes. Use the commands in [README.md](README.md) for development and builds.

## Commit messages

Write all commit messages in English and follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/). These rules apply to messages drafted by contributors and Codex.

```text
<type>[optional scope][!]: <summary>

[optional body]

[optional footers]
```

Use the following project conventions:

- Write the type and optional scope in lowercase.
- Start the summary with an imperative verb, such as `add`, `fix`, `update` or `remove`; use a lowercase opening word and no final period.
- Keep the entire subject line within 72 characters, including the type and scope.
- Use a scope when it helps identify the affected area, such as `profile`, `motion`, `theme`, `config`, `assets` or `deps`. Reuse existing scopes for the same area.
- Keep each commit focused on one logical change. Separate independent changes when practical.
- Add a body only when needed to explain behavior, motivation or a significant tradeoff. Separate it from the subject with a blank line and wrap lines at 72 characters where practical.
- Mark incompatible changes with `!` before the colon and explain the impact and migration in the body or a `BREAKING CHANGE:` footer.
- Describe only changes included in the commit. Mention checks as passed only when they were actually run and verified.

| Type | Use |
| --- | --- |
| `feat` | Add or change user-facing functionality |
| `fix` | Correct a bug |
| `docs` | Change documentation only |
| `style` | Change code formatting without affecting behavior; not visual interface changes |
| `refactor` | Restructure code without changing behavior |
| `perf` | Improve performance |
| `test` | Add or update tests |
| `build` | Change build tooling, dependencies or runtime requirements |
| `ci` | Change CI workflows |
| `chore` | Perform maintenance that does not fit another type |
| `revert` | Revert an earlier commit |

Examples:

```text
feat: add configurable Neocities profile
feat(profile): add configurable resource credits
fix(motion): respect reduced motion when reloading
docs: clarify development and build commands
build(deps): update Eleventy
ci: run tests before the public build
```

Choose `feat` or `fix` for visual changes based on their effect: a new layout feature is a feature; correcting overlapping controls is a fix.

Before drafting a message, review both staged and unstaged changes. Before creating a commit, follow the privacy checks and applicable validation requirements in AGENTS.md. Never stage private assets, local overrides, secrets or generated output.

This Markdown document defines the convention; no commit hook or automatic message validation is installed.

## Release tags

When the owner requests an upload/push or release, include release tagging in the work: inspect the latest three tags and all changes since the latest release, then provide the proposed tag and its description alongside the commit or PR information. Use annotated Git tags named `vMAJOR.MINOR.PATCH` with a short, sentence-case English description of the release, following the existing style:

| Tag | Description |
| --- | --- |
| `v0.1.0` | Initial configurable profile |
| `v0.2.0` | Private R2 deployment and configurable sound |
| `v0.3.0` | Django archive integration with public metrics and comments |

During `0.x` development, increment the minor version for a release with a notable feature or workflow change, and use a patch increment for fixes only. Base the choice and description on the complete release diff, including any additional work before publication.

The next planned release is `v0.4.0`, with the description **Clearer comment counters, avatar trust badges and automatic Neocities deployment**. It covers the shorter role/interaction labels, the trust heart over the avatar and automatic deployment after successful checks on merged `main`. Reassess this proposal if the release scope changes or another tag is published first.

Create and push the annotated tag on the final integrated `main` commit as part of the owner-authorized release. For an upload of a branch or PR, prepare the tag and description but defer tagging until the PR is merged. Run the required validation and privacy checks before committing or publishing. Do not tag an older commit while the intended changes are still uncommitted, move an existing tag, or interpret preparation of release documentation as authorization to commit, push or publish. A GitHub Release is a separate action and is not required by the existing tag convention.
