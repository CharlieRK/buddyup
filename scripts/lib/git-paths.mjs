// Helpers for scripts/format-check-changed.mjs that have no side effects, so tests can import them.
import { isAbsolute, relative, resolve, sep } from "node:path";

// Splits NUL-separated git output. A name that is not valid UTF-8 cannot be passed back to the file
// system or to Prettier unchanged, so it is an error rather than a silently skipped file.
export function parseGitPaths(bytes) {
  return splitNul(bytes).map((raw) => {
    const name = raw.toString("utf8");
    if (!roundTrips(name, raw)) {
      throw new Error(`A changed filename is not valid UTF-8 (${JSON.stringify(name)}), so it cannot be checked.`);
    }
    return name;
  });
}

// Parses `git ls-tree -r -z --full-tree` output and returns the blobs whose path matches `pattern`.
// Only matching paths must be valid UTF-8: an unusual name elsewhere in the tree is not our concern.
export function settingsEntries(bytes, pattern) {
  const entries = [];
  for (const raw of splitNul(bytes)) {
    const tab = raw.indexOf(0x09);
    if (tab === -1) continue;
    const [, type, sha] = raw.subarray(0, tab).toString("utf8").split(" ");
    const pathBytes = raw.subarray(tab + 1);
    const path = pathBytes.toString("utf8");
    if (type !== "blob" || !pattern.test(path)) continue;
    if (!roundTrips(path, pathBytes)) {
      throw new Error(
        `A settings file in the merge base has a name that is not valid UTF-8 (${JSON.stringify(path)}).`,
      );
    }
    entries.push({ path, sha });
  }
  return entries;
}

// Returns dir/path, or throws if that would be outside dir.
export function insideDir(dir, path) {
  const target = resolve(dir, path);
  const rel = relative(resolve(dir), target);
  if (rel === "" || rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel) || isAbsolute(path)) {
    throw new Error(`Refusing to write ${JSON.stringify(path)} outside the temporary settings directory.`);
  }
  return target;
}

function splitNul(bytes) {
  const parts = [];
  let start = 0;
  while (start < bytes.length) {
    let end = bytes.indexOf(0, start);
    if (end === -1) end = bytes.length;
    if (end > start) parts.push(bytes.subarray(start, end));
    start = end + 1;
  }
  return parts;
}

const roundTrips = (text, raw) => Buffer.from(text, "utf8").equals(raw);
