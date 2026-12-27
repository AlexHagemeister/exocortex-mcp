# Changelog

Notable changes to exocortex-mcp, per release. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/) — pre-1.0, a minor bump means new capability, a patch means fixes and wording. Companion to the [exocortex program](https://github.com/AlexHagemeister/exocortex), which versions independently.

## [Unreleased]

### Changed
- Trust is read from each claim, not from a page's `status`: search ranks wiki pages above sources and notes by where they live, status no longer affects rank and is shown only on pages that have one, and the instructions for all three tiers explain the claim marks. Vaults whose pages still carry `draft` or `verified` keep working.

### Added
- Public tier (#12): a third token, `EXOCORTEX_PUBLIC_TOKEN`, meant to be embedded server-side on the owner's website for an anonymous audience. It serves a `<owner>-exocortex-public` manifest with `query_wiki` and `get_page` only, no write tool and no `from` field, over an allowlist-first scope: readable means under an `EXOCORTEX_PUBLIC_ALLOW` entry (default `wiki/`) and under no `EXOCORTEX_PUBLIC_DENY` entry, with `wiki/log/`, `wiki/log.md`, `wiki/chronicle/`, `wiki/connections/`, and `wiki/people/` denied by default; entries ending in `.md` name single files. The guard wraps the guest guard, so every bypass that one was hardened against (case folding, traversal, dot segments, symlink resolution) is covered by the same code, and out-of-scope paths answer exactly like missing ones so the deny list cannot be mapped. Listing entries are checked where they resolve, so a symlink whose read would be refused is not named either. The server refuses to boot if the public token equals the owner or guest token, is too short, or has no `EXOCORTEX_OWNER_NAME`. Token matching moved to a pure `auth.ts`. A second layer, `EXOCORTEX_PUBLIC_REDACT`, blocks terms inside allowed pages (a denied topic still gets mentioned in passing elsewhere, and the model only says what it reads): a page whose path, title, or description mentions a term is not-found and unlisted, and any paragraph, list item, table row, quote line, fenced block, or titled section mentioning one is dropped before serving; search neither matches on a term nor shows it in a snippet; matching is whole-word and case-insensitive. Public tier only. Hardened from an adversarial review before merge: blocks are matched joined, so a multi-word term wrapped across a line break is caught; section skips respect code fences (a `# comment` inside a fence no longer ends the skip early) and recognize setext headings; folded YAML descriptions count; directories named for a term, and directories with nothing listable inside, answer not-found and are not listed; out-of-scope paths pay the same disk work as missing ones so latency does not distinguish them; the owner token is compared trimmed like the others; `query` is capped at 500 characters and logged JSON-escaped; listing filters run sequentially. Tests cover the guard, the boot checks, the redactor block by block, and, over a real MCP client against a cloned fixture repo, each tier's tool list, the not-found equivalence, filtered listings, search exclusion, redaction end to end, and that owner and guest behave as before.
- Owner-tier `capture_to_inbox` now rejects, before writing, two capture defects the contract already forbade in prose: sibling citations by `sources/inbox/` path (name the sibling by basename wikilink) and blockquotes with no speaker signal within two lines. The rejection names the fix. Guest tier untouched. First write-time enforcement of the vault's claim conventions (meta/CLAIM-SPEC.md trial, 2026-09-01).
- `query_wiki` gains a `scope` parameter for the owner tier — `all` (the new default), `wiki`, `sources`, or `notes` — so remote sessions can search the frozen source records and the user's own notes, not just the compiled wiki. Prompted by a 2026-08-27 voice-session report of sparse retrieval: anything not yet compiled into a wiki page was invisible. The guest tier is unchanged and remains hard-scoped to `wiki/`.
- Every search hit now carries a matched-text snippet alongside its description. Previously the snippet appeared only when a page had no description, so a page matched on body content showed a description that might say nothing about the matched term, giving the caller no reason to open it.
- `get_page`'s `section` parameter falls back to a unique case-insensitive substring match when no heading matches exactly; an ambiguous substring errors with the candidate headings. The vault's headings are long and dated, so exact-only matching made natural requests ("enrollment state") miss.

- Guest tier: a second secret URL (`EXOCORTEX_GUEST_TOKEN` + `EXOCORTEX_OWNER_NAME`) that serves trusted people a guest-facing manifest from the same deployment — the token a connection authenticates with picks which face it sees, and the owner's server is byte-for-byte unchanged. Guests get `query_wiki` and `get_page` scoped to `wiki/` (day logs and their derived index excluded; `EXOCORTEX_GUEST_DENY` extends the deny list, normalized at boot with a warning for entries that could never match), plus `leave_note_for_<owner>` whose provenance the server composes from a required `from` field, guest-marker first, into a `guest-note-`-prefixed file — a guest note can never carry the owner's provenance, so the ingest pipeline can't mistake a guest's words for the owner's. Guest tool calls are logged (whitespace-folded, so agent input can't forge log lines) with the caller's name.
- Hardening from an adversarial review of the guest tier before first deployment: the scope guard is case-folded (on a case-insensitive filesystem, `wiki/LOG/x.md` resolved to a denied day log while a case-sensitive compare waved it through — reproduced on macOS); `get_page` re-checks symlinks against where they actually resolve, and the search indexer skips symlinked files (a symlink committed under `wiki/` reached content outside the guest scope on any platform); dot-prefixed segments are refused to match what listings already hide; the server refuses to boot when the guest token equals the owner token (a copy-paste slip would have silently made every guest an owner) or is too short to be a secret; `yamlEscape` folds newlines, closing a frontmatter-corruption vector via hostile `from`/`title` input. Unit tests cover the guard (traversal, case variation, deny-list segment matching, dot segments), the symlink resolution, and the YAML escaping; search exclusion now shares the guard predicate instead of a lookalike prefix match.

### Fixed
- A capture with a long title got a filename cut mid-word at 60 characters, often with a dash left at the end. The name now ends after the last whole word that fits. Existing files keep their names.
- Tool descriptions claimed freshness was "bounded by the nightly snapshot" and the guest manifest said content "syncs roughly nightly"; the mirror pulls every 5 minutes over hourly vault snapshots, so real staleness is about an hour. The wrong claim made remote agents over-hedge about what the vault could know.
- `package.json` still said 0.5.0 after the 0.5.1 release — and that string is what the MCP manifests report to every client.
- `npm run typecheck` never type-checked `test/` (`tsconfig.json` includes `src/` only, and `rootDir` prevents simply widening it): a `tsconfig.typecheck.json` now covers both, and CI runs it, so type errors in tests fail the build instead of slipping through.
- The `type:` frontmatter field in captures was interpolated unescaped while every other field goes through `yamlEscape`; a `type` containing quotes or newlines could corrupt the capture's frontmatter. Not guest-reachable (guests get a hardcoded value), but the owner tool exposes it as free text.

### Security
- `/healthz/deep` could return the GitHub PAT from `MIRROR_REPO_URL` in plaintext to unauthenticated callers (#6). A failed `execFile` puts the full git command line — PAT included — into `err.message`, which `deepHealth()` served verbatim in `degraded[]` and the startup sync logged via `console.error`. Any git failure triggered it: mis-pasted URL, expired PAT, GitHub outage, DNS failure. Credentials are now scrubbed at the source — the `git()` wrapper redacts URL userinfo and GitHub token literals from `message`/`stdout`/`stderr` before rethrowing — and again at the two response boundaries and the startup log as defense in depth. Covered by the repo's first unit tests, which CI now runs.

## [0.5.1] — 2026-08-04

### Fixed
- `consume-inbox-drops.sh` destroyed captures whose filenames contain non-ASCII characters. `git diff --name-only` C-quotes such paths by default, so a capture titled with an umlaut was read as a quoted string carrying literal backslash escapes: the script created a directory named `"sources` at the vault root, wrote a 0-byte file into it, then died mid-loop when `git show` could not find the quoted path in the tree — before reaching any remaining captures, and without printing a halt line that monitoring would recognize. On the next run the 0-byte file satisfied the already-exists guard, so the failure reported itself as an idempotent success; once every capture had "consumed" this way, the loop completed and force-reset `inbox-drops` to `main`, destroying the only remote copy. Three changes, each closing one link in that chain: the work list is NUL-delimited (`diff -z`); each capture is staged to a temp file beside its destination and renamed into place only after `git show` succeeds, so a failure leaves nothing behind to poison the guard; and the branch reset is skipped whenever any capture failed.
- Hardening in the same pass, from a review of the above: the work list is written to a file instead of being read through process substitution, which hid a failing `git diff` from `set -e` — an unreadable diff produced an empty work list, and the reset then destroyed every pending capture while reporting success. The reset is now `--force-with-lease` against the branch sha the run actually consumed, so a capture pushed between the fetch and the reset is no longer overwritten while it is the only copy. An already-present destination is compared byte-for-byte before being skipped, since a truncated or differing file there would otherwise let the reset destroy the good copy. `VAULT_DIR` is validated before any git operation, because `cd ""` is a silent no-op.

## [0.5.0] — 2026-07-31

### Added
- Write-side capture guidance, prompted by an audit of real captures: remote agents wrote honest speaker attribution but never marked the user's words as verbatim quotes (so nothing they captured could ever be promoted to verified) and filed their own research under the user's provenance. The server now ships a capture contract as MCP server instructions — user's words as marked quotes with a speaker, agent research/conclusions in a separate attributed section with URLs, inference marked as inference — with a matching pointer in the `capture_to_inbox` tool description.
- `captured_via` frontmatter on every capture, stamped server-side from the auth route (path auth ⇒ claude.ai connector) plus the User-Agent — surface identity no longer depends on the calling agent's diligence. (The initialize handshake's `clientInfo` never reaches a stateless tool call, so the HTTP layer is the reliable signal.)

### Changed
- `provenance` is now a required parameter of `capture_to_inbox`, and its description asks for speaker + date + surface, with mixed user/agent content declared.

## [0.4.0] — 2026-07-23

### Added
- MIT license, this changelog, retroactive version tags, and a CI build check — the repo is dressed for public consumption.
- Ko-fi support link in the README, matching the program repo.

### Changed
- README rewritten as the program's companion-component doc: deploy-your-own instructions with placeholder repo/host values throughout; the reference deployment's endpoint appears nowhere in the tree.
- The healthcheck workflow reads its probe target from a `HEALTHCHECK_URL` repository secret instead of a hardcoded URL — masked in publicly readable run logs, and the probe skips quietly when unset so forks don't get failure spam.
- `.env.example` examples generalized to placeholders.

## [0.3.0] — 2026-07-22

### Changed
- Token-frugal tool responses for `query_wiki` and `get_page` (#3): tighter payloads for the same answers, since every byte returned rides in a model's context window.

## [0.2.1] — 2026-07-19

### Changed
- `consume-inbox-drops.sh` defaults its git operations to the vault repo itself — the vault became its own clone in the 2026-07-19 vault-as-repo migration, retiring the separate mirror checkout.
- Docs updated for the vault repo rename and the post-migration rationale for keeping the `inbox-drops` capture branch (single-writer `main`).

## [0.2.0] — 2026-07-17

### Added
- `GET /healthz/deep`: exercises mirror sync and inspects the `inbox-drops` backlog; 503 on sync failure or captures undrained past 36h. Counts and ages only, never vault content.
- GitHub Actions healthcheck: probes the deep endpoint every 15 minutes; failures trigger GitHub's email.

## [0.1.0] — 2026-07-17

### Added
- Initial release: remote MCP server over a vault's git remote. Three tools — `query_wiki` (status-weighted search, `verified` outranks `draft`), `get_page` (repo-relative read), `capture_to_inbox` (the sole write, via the `inbox-drops` branch). Shallow mirror clone with interval sync; shared-secret auth as bearer header or URL path segment, compared timing-safely; Railway deploy with Dockerfile.
