# Release scripts

Never run `release.sh` yourself (see the root `CLAUDE.md`).

On a version bump, `changelog.mjs` (`check` / `stamp` / `notes`, runnable directly) renames `[Unreleased]` to `## [x.y.z] - <date>` before the build, leaves it alone when empty, and stops the run when malformed. A failed build restores `CHANGELOG.md` from a pre-rename copy, not git, because `[Unreleased]` entries are usually uncommitted. That version's section becomes the GitHub release notes.
