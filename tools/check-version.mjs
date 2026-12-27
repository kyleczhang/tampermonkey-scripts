// Pre-commit check: a userscript whose content changed must have a higher
// @version, otherwise Tampermonkey never pulls the update.
//
// The staged content is compared with origin/main, the version that is actually
// published, so several local commits before one push need only one bump.
import { execFileSync } from "node:child_process";

function git(...args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function getBase() {
  for (const ref of ["origin/main", "HEAD"]) {
    try {
      return git("rev-parse", "--verify", ref).trim();
    } catch {
      // Not available (e.g. never fetched) - try the next one.
    }
  }
  return null;
}

function getVersion(source) {
  const match = source.match(/^\/\/\s*@version\s+(\S+)/m);
  return match ? match[1] : null;
}

function isHigher(next, previous) {
  const a = next.split(".").map(Number);
  const b = previous.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) {
      return diff > 0;
    }
  }
  return false;
}

const base = getBase();
if (!base) {
  process.exit(0);
}

// Only files that exist on both sides: a new or renamed script has no published
// version to compare with. Userscripts live in the repo root.
const changed = git(
  "diff",
  "--cached",
  "--name-only",
  "--no-renames",
  "--diff-filter=M",
  "-z",
  base,
)
  .split("\0")
  .filter((file) => /^[^/]+\.js$/.test(file));

const problems = [];
for (const file of changed) {
  const previous = getVersion(git("show", `${base}:${file}`));
  const next = getVersion(git("show", `:${file}`));
  if (!next) {
    problems.push(`${file}: no @version found`);
  } else if (previous && !isHigher(next, previous)) {
    problems.push(`${file}: published ${previous}, now ${next}`);
  }
}

if (problems.length > 0) {
  console.error("Changed userscripts need a higher @version:");
  problems.forEach((problem) => console.error("  " + problem));
  process.exit(1);
}
