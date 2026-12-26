import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * consume-inbox-drops.sh against a local bare repo standing in for origin.
 * A push failure must be blamed on a moved branch only when git says so.
 */

const SCRIPT = fileURLToPath(new URL("../scripts/consume-inbox-drops.sh", import.meta.url));

/** Run the consumer with one pending capture and the given pre-push hook. */
function consume(hook: (origin: string) => string) {
  const root = mkdtempSync(path.join(tmpdir(), "consume-"));
  try {
    const origin = path.join(root, "origin.git");
    const vault = path.join(root, "vault");
    const env = {
      ...process.env,
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com",
      GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com",
    };
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: vault, env, encoding: "utf8", stdio: "pipe" });
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", origin], { env });
    execFileSync("git", ["init", "-q", "-b", "main", vault], { env });
    mkdirSync(path.join(vault, "sources/inbox"), { recursive: true });
    writeFileSync(path.join(vault, "sources/inbox/README.md"), "inbox\n");
    git("add", "-A");
    git("commit", "-qm", "base");
    git("remote", "add", "origin", origin);
    git("push", "-q", "origin", "main");
    git("checkout", "-q", "-b", "inbox-drops");
    writeFileSync(path.join(vault, "sources/inbox/drop.md"), "capture\n");
    git("add", "-A");
    git("commit", "-qm", "drop");
    git("push", "-q", "origin", "inbox-drops");
    git("checkout", "-q", "main");
    const tip = () => git("ls-remote", "origin", "refs/heads/inbox-drops").split("\t")[0];
    const before = tip();
    const hookPath = path.join(vault, ".git/hooks/pre-push");
    mkdirSync(path.dirname(hookPath), { recursive: true });
    writeFileSync(hookPath, `#!/bin/sh\n${hook(origin)}\n`);
    chmodSync(hookPath, 0o755);
    const r = spawnSync("bash", [SCRIPT], {
      env: { ...env, VAULT_DIR: vault, MIRROR_DIR: vault },
      encoding: "utf8",
    });
    return {
      status: r.status,
      stderr: r.stderr,
      consumed: existsSync(path.join(vault, "sources/inbox/drop.md")),
      reset: tip() === git("rev-parse", "main").trim(),
      untouched: tip() === before,
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("a push that fails for another reason is not blamed on a moved branch", () => {
  const r = consume(() => 'echo "git-lfs was not found on your path" >&2\nexit 2');
  assert.equal(r.status, 1);
  assert.equal(r.untouched, true);
  assert.doesNotMatch(r.stderr, /moved since fetch/);
  assert.match(r.stderr, /HALT: could not reset inbox-drops/);
  assert.match(r.stderr, /git-lfs was not found on your path/);
});

test("a branch that moved after the fetch is still reported as moved", () => {
  // The script fetches, then pushes. Wrapping git moves the branch in between.
  const root = mkdtempSync(path.join(tmpdir(), "consume-git-"));
  const real = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
  const saved = process.env.PATH;
  try {
    writeFileSync(
      path.join(root, "git"),
      `#!/bin/sh
if [ "$1" = push ] && [ "$2" = origin ] && [ -n "$VAULT_DIR" ]; then
  new=$("${real}" commit-tree -p origin/inbox-drops -m late "origin/inbox-drops^{tree}")
  "${real}" push -q origin "$new:refs/heads/inbox-drops"
  # Leave the tracking ref as it was at the script's own fetch.
fi
exec "${real}" "$@"
`
    );
    chmodSync(path.join(root, "git"), 0o755);
    process.env.PATH = `${root}:${saved}`;
    const r = consume(() => "exit 0");
    assert.equal(r.status, 1);
    assert.match(r.stderr, /HALT: inbox-drops moved since fetch/);
    assert.equal(r.reset, false);
  } finally {
    process.env.PATH = saved;
    rmSync(root, { recursive: true, force: true });
  }
});

test("a clean run consumes the capture and resets the branch", () => {
  const r = consume(() => "exit 0");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.consumed, true);
  assert.equal(r.reset, true);
});
