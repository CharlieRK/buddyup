#!/bin/sh
# Behaviour tests for .githooks/pre-commit (#19).
#
# Every case runs real `git commit` commands in throwaway repositories created under a temporary
# directory (with a space in its path), never in this repository. Secret cases use a synthetic
# canary for the `buddyup-synthetic-canary` rule in .gitleaks.toml, generated at run time. The
# canary is never printed: hook output is shown with any canary value replaced.
#
# Needs git and Gitleaks 8.x: set GITLEAKS_BIN to the binary, or have `gitleaks` on PATH.
# There is no skip: without Gitleaks the real-scanner cases fail.
#
# Usage, from the repository root:  sh .githooks/pre-commit.test.sh
set -u

SRC_ROOT=$(cd "$(dirname "$0")/.." && pwd -P) || exit 2
HOOK_SRC="$SRC_ROOT/.githooks/pre-commit"
CONFIG_SRC="$SRC_ROOT/.gitleaks.toml"

if [ -n "${GITLEAKS_BIN:-}" ]; then
  REAL_SCANNER=$GITLEAKS_BIN
else
  REAL_SCANNER=$(command -v gitleaks 2>/dev/null || true)
fi
if [ -z "$REAL_SCANNER" ] || [ ! -x "$REAL_SCANNER" ]; then
  echo "pre-commit.test.sh: Gitleaks not found. Set GITLEAKS_BIN or put gitleaks on PATH." >&2
  exit 2
fi
REAL_SCANNER_VERSION=$("$REAL_SCANNER" version 2>/dev/null | tr -d '\r')
# Cases pass GITLEAKS_BIN explicitly; an inherited value would hide the "scanner missing" case.
unset GITLEAKS_BIN

# Isolate from the developer's global/system git config (their own hooks, signing, templates).
GIT_CONFIG_GLOBAL=/dev/null
GIT_CONFIG_NOSYSTEM=1
export GIT_CONFIG_GLOBAL GIT_CONFIG_NOSYSTEM
unset GITLEAKS_CONFIG GITLEAKS_CONFIG_TOML
# A caller's repository variables (e.g. when run from another hook) must not leak into the temp repos.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES GIT_COMMON_DIR GIT_PREFIX

TMP_BASE=$(mktemp -d) || exit 2
trap 'rm -rf "$TMP_BASE"' EXIT
trap 'exit 130' INT TERM
WORK="$TMP_BASE/hook tests"
mkdir -p "$WORK"

# A PATH with only the tools git and the hook need, and no gitleaks, for the "scanner missing" case.
# Symlinks, because git and gitleaks often share a directory (e.g. Homebrew's bin).
NO_SCANNER_BIN="$TMP_BASE/no-scanner-bin"
mkdir -p "$NO_SCANNER_BIN"
for tool in git sh env cat tr head sed grep dirname printf mkdir rm; do
  tool_path=$(command -v "$tool" 2>/dev/null) || continue
  case "$tool_path" in /*) ln -s "$tool_path" "$NO_SCANNER_BIN/$tool" ;; esac
done
NO_SCANNER_PATH="$NO_SCANNER_BIN"

PASS=0
FAIL=0
CASE_NO=0

new_canary() {
  hex=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n' | tr 'abcdef' 'ABCDEF')
  printf 'BUDDYUP_SYNTHETIC_CANARY_%s' "$hex"
}
CANARY=$(new_canary)
if ! printf '%s\n' "$CANARY" | grep -Eq '^BUDDYUP_SYNTHETIC_CANARY_[0-9A-F]{32}$'; then
  echo "pre-commit.test.sh: canary generator is broken; refusing to run." >&2
  exit 2
fi

# Prints a file with the canary value replaced, indented, so output can be logged safely.
show() {
  sed "s/$CANARY/<CANARY VALUE NOT REDACTED BY HOOK>/g; s/^/      | /" "$1"
}

ok() { PASS=$((PASS + 1)); echo "  ok   - $1"; }
not_ok() { FAIL=$((FAIL + 1)); echo "  FAIL - $1"; }
check() { # check <description> <command...>
  desc=$1
  shift
  if "$@"; then ok "$desc"; else not_ok "$desc"; fi
}

begin_case() {
  CASE_NO=$((CASE_NO + 1))
  echo ""
  echo "[$CASE_NO] $1"
}

# new_repo <name>: an isolated repo with the hook enabled the documented way (core.hooksPath).
new_repo() {
  REPO="$WORK/$1"
  mkdir -p "$REPO"
  git init -q "$REPO"
  git -C "$REPO" config user.name "Hook Test"
  git -C "$REPO" config user.email "hook-test@example.invalid"
  git -C "$REPO" config commit.gpgsign false
  mkdir -p "$REPO/.githooks"
  if [ -f "$HOOK_SRC" ]; then
    cp "$HOOK_SRC" "$REPO/.githooks/pre-commit"
    chmod +x "$REPO/.githooks/pre-commit"
  fi
  cp "$CONFIG_SRC" "$REPO/.gitleaks.toml"
  git -C "$REPO" config core.hooksPath .githooks
  printf 'BuddyUp hook test\n' > "$REPO/README.md"
  git -C "$REPO" add README.md .gitleaks.toml
  git -C "$REPO" -c core.hooksPath=/dev/null commit -q -m "base"
  OUT="$TMP_BASE/out-$1.txt"
}

# stage_change <name>: stages a new clean file so the case has something to commit.
stage_change() {
  printf 'clean change for %s\n' "$1" > "$REPO/$1.txt"
  git -C "$REPO" add "$1.txt"
}

head_sha() { git -C "$REPO" rev-parse HEAD; }
index_tree() { git -C "$REPO" write-tree; }
out_has() { grep -q -- "$1" "$OUT"; }
out_lacks_canary() { ! grep -q -- "$CANARY" "$OUT"; }
head_lacks_canary() { ! git -C "$REPO" grep -q -F "$CANARY" HEAD; }
same() { [ "$1" = "$2" ]; }

# commit_as <message> [env assignments...]: runs a real `git commit`, records exit code in RC.
commit_as() {
  msg=$1
  shift
  env "$@" git -C "$REPO" commit -m "$msg" > "$OUT" 2>&1
  RC=$?
  show "$OUT"
  echo "      exit code: $RC"
}

echo "pre-commit hook tests: $(git --version), gitleaks $REAL_SCANNER_VERSION"

begin_case "A. clean staged change is committed"
new_repo clean
printf 'Pickup soccer at Carter Field\n' > "$REPO/notes.txt"
git -C "$REPO" add notes.txt
before=$(head_sha)
commit_as "add notes" GITLEAKS_BIN="$REAL_SCANNER"
check "git commit exits 0" same "$RC" 0
check "a new commit exists" test "$(head_sha)" != "$before"
check "hook reports a clean scan" out_has "no secrets found"

begin_case "B. staged synthetic secret blocks the commit"
new_repo secret
printf 'api_token=%s\n' "$CANARY" > "$REPO/config.txt"
git -C "$REPO" add config.txt
before=$(head_sha)
tree_before=$(index_tree)
commit_as "add config" GITLEAKS_BIN="$REAL_SCANNER"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"
check "output names the rule" out_has "buddyup-synthetic-canary"
check "output names the file" out_has "config.txt"
check "output shows REDACTED" out_has "REDACTED"
check "secret value is not printed" out_lacks_canary
check "output says the commit was blocked" out_has "commit blocked"
check "staged files were not modified" same "$(index_tree)" "$tree_before"
check "working file was not modified" grep -q -F "$CANARY" "$REPO/config.txt"

begin_case "C. after removing the secret from the staged change, the commit succeeds"
printf 'api_token=read-from-env\n' > "$REPO/config.txt"
git -C "$REPO" add config.txt
commit_as "add config without secret" GITLEAKS_BIN="$REAL_SCANNER"
check "git commit exits 0" same "$RC" 0
check "a new commit exists" test "$(head_sha)" != "$before"
check "committed tree has no canary" head_lacks_canary

begin_case "D1. scanner not installed blocks the commit with install help"
new_repo missing
printf 'study group notes\n' > "$REPO/notes.txt"
git -C "$REPO" add notes.txt
before=$(head_sha)
if PATH="$NO_SCANNER_PATH" command -v gitleaks >/dev/null 2>&1; then
  not_ok "test setup: gitleaks must not be on the reduced PATH"
fi
commit_as "add notes" PATH="$NO_SCANNER_PATH"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"
check "output says gitleaks was not found" out_has "Gitleaks was not found"
check "output gives install instructions" out_has "github.com/gitleaks/gitleaks/releases"

begin_case "D2. GITLEAKS_BIN pointing at a missing file blocks the commit"
stage_change d2
before=$(head_sha)
commit_as "add notes" GITLEAKS_BIN="$WORK/does-not-exist/gitleaks"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"
check "output says gitleaks was not found" out_has "Gitleaks was not found"

begin_case "D3. scanner execution failure blocks the commit"
stage_change d3
before=$(head_sha)
STUB_FAIL="$WORK/stub-fail"
cat > "$STUB_FAIL" <<'STUB'
#!/bin/sh
if [ "${1:-}" = "version" ]; then echo "8.30.1"; exit 0; fi
echo "simulated scanner crash" >&2
exit 2
STUB
chmod +x "$STUB_FAIL"
commit_as "add notes" GITLEAKS_BIN="$STUB_FAIL"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"
check "output reports a scanner failure" out_has "Gitleaks failed"
check "output says changes were not scanned" out_has "NOT scanned"

begin_case "D4. real scanner failing on a malformed config blocks the commit"
stage_change d4
before=$(head_sha)
cp "$REPO/.gitleaks.toml" "$TMP_BASE/good.toml"
printf '[[rules]\n' >> "$REPO/.gitleaks.toml"
commit_as "add notes" GITLEAKS_BIN="$REAL_SCANNER"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"
check "reported as a scanner failure, not a finding" out_has "Gitleaks failed"
cp "$TMP_BASE/good.toml" "$REPO/.gitleaks.toml"

begin_case "D5. missing .gitleaks.toml blocks the commit"
stage_change d5
before=$(head_sha)
rm "$REPO/.gitleaks.toml"
commit_as "add notes" GITLEAKS_BIN="$REAL_SCANNER"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"
check "output names the missing config" out_has ".gitleaks.toml"
cp "$TMP_BASE/good.toml" "$REPO/.gitleaks.toml"

begin_case "D6. a binary that is not Gitleaks 8.x blocks the commit"
stage_change d6
before=$(head_sha)
STUB_FAKE="$WORK/stub-fake"
printf '#!/bin/sh\nexit 0\n' > "$STUB_FAKE"
chmod +x "$STUB_FAKE"
commit_as "add notes" GITLEAKS_BIN="$STUB_FAKE"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"
check "output reports an unsupported version" out_has "unsupported Gitleaks version"

begin_case "E1. unstaged and untracked secrets are not part of the staged scan"
new_repo unstaged
printf 'Food run at 6pm\n' > "$REPO/plan.txt"
git -C "$REPO" add plan.txt
printf 'secret=%s\n' "$CANARY" >> "$REPO/plan.txt"
printf 'secret=%s\n' "$CANARY" > "$REPO/untracked.txt"
before=$(head_sha)
commit_as "add plan" GITLEAKS_BIN="$REAL_SCANNER"
check "git commit exits 0 (only the clean staged version is scanned)" same "$RC" 0
check "a new commit exists" test "$(head_sha)" != "$before"
check "committed tree has no canary" head_lacks_canary
check "unstaged edit is still in the working tree" grep -q -F "$CANARY" "$REPO/plan.txt"
check "untracked file is untouched and still untracked" test -n "$(git -C "$REPO" ls-files --others -- untracked.txt)"

begin_case "E2. a staged secret is blocked even if the working tree no longer has it"
new_repo staged-only
printf 'secret=%s\n' "$CANARY" > "$REPO/env.txt"
git -C "$REPO" add env.txt
printf 'secret=from-env\n' > "$REPO/env.txt"
before=$(head_sha)
commit_as "add env" GITLEAKS_BIN="$REAL_SCANNER"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"
check "secret value is not printed" out_lacks_canary

begin_case "F. paths with spaces and non-ASCII names, commit run from a subdirectory"
new_repo "spaced repo"
mkdir -p "$REPO/dir with space"
printf 'token=%s\n' "$CANARY" > "$REPO/dir with space/naïve file.txt"
git -C "$REPO" add "dir with space"
before=$(head_sha)
env GITLEAKS_BIN="$REAL_SCANNER" git -C "$REPO/dir with space" commit -m "spaced" > "$OUT" 2>&1
RC=$?
show "$OUT"
echo "      exit code: $RC"
check "secret in a spaced path is blocked" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"
check "secret value is not printed" out_lacks_canary
printf 'token=from-env\n' > "$REPO/dir with space/naïve file.txt"
git -C "$REPO" add "dir with space"
env GITLEAKS_BIN="$REAL_SCANNER" git -C "$REPO/dir with space" commit -m "spaced" > "$OUT" 2>&1
RC=$?
show "$OUT"
echo "      exit code: $RC"
check "clean spaced path commits from a subdirectory" same "$RC" 0

# G: cases from the T19 security review. A developer's own git or Gitleaks settings must not
# turn a staged secret into a silent pass.
for setting in "color.ui=always" "color.diff=always" "diff.noprefix=true" "diff.mnemonicPrefix=true" "diff.relative=true"; do
  key=${setting%%=*}
  value=${setting#*=}
  begin_case "G. staged secret is blocked with git config $setting"
  new_repo "cfg-$key"
  git -C "$REPO" config "$key" "$value"
  mkdir -p "$REPO/sub"
  printf 'secret=%s\n' "$CANARY" > "$REPO/sub/leak.txt"
  git -C "$REPO" add sub/leak.txt
  before=$(head_sha)
  env GITLEAKS_BIN="$REAL_SCANNER" git -C "$REPO/sub" commit -m "cfg" > "$OUT" 2>&1
  RC=$?
  show "$OUT"
  echo "      exit code: $RC"
  check "git commit exits non-zero" test "$RC" -ne 0
  check "no commit was created" same "$(head_sha)" "$before"
  check "secret value is not printed" out_lacks_canary
done

begin_case "G. a textconv diff driver cannot hide a staged secret"
new_repo textconv
git -C "$REPO" config diff.hide.textconv "sed s/./x/g"
printf '*.txt diff=hide\n' > "$REPO/.git/info/attributes"
printf 'secret=%s\n' "$CANARY" > "$REPO/leak.txt"
git -C "$REPO" add leak.txt
before=$(head_sha)
commit_as "textconv" GITLEAKS_BIN="$REAL_SCANNER"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"
check "secret value is not printed" out_lacks_canary

begin_case "G. git -c on the commit command cannot re-enable a textconv driver"
new_repo dash-c
git -C "$REPO" config diff.hide.textconv cat
printf '*.txt diff=hide\n' > "$REPO/.git/info/attributes"
printf 'secret=%s\n' "$CANARY" > "$REPO/leak.txt"
git -C "$REPO" add leak.txt
before=$(head_sha)
env GITLEAKS_BIN="$REAL_SCANNER" git -C "$REPO" -c diff.hide.textconv="sed s/./x/g" -c color.diff=always commit -m "dash c" > "$OUT" 2>&1
RC=$?
show "$OUT"
echo "      exit code: $RC"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"

begin_case "G. diff.<driver>.binary=true cannot hide a staged secret"
new_repo driver-binary
git -C "$REPO" config diff.bin.binary true
printf '*.txt diff=bin\n' > "$REPO/.git/info/attributes"
printf 'secret=%s\n' "$CANARY" > "$REPO/leak.txt"
git -C "$REPO" add leak.txt
before=$(head_sha)
commit_as "driver binary" GITLEAKS_BIN="$REAL_SCANNER"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"

begin_case "G. a core.attributesFile marking files -diff cannot hide a staged secret"
new_repo attributes-file
printf '*.txt -diff\n' > "$WORK/global-attributes"
git -C "$REPO" config core.attributesFile "$WORK/global-attributes"
printf 'secret=%s\n' "$CANARY" > "$REPO/leak.txt"
git -C "$REPO" add leak.txt
before=$(head_sha)
commit_as "attributes file" GITLEAKS_BIN="$REAL_SCANNER"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"

begin_case "G. staged binary files are named as not scanned, and a clean commit still succeeds"
new_repo binary-note
printf 'PNG\000\001\002' > "$REPO/logo.png"
git -C "$REPO" add logo.png
before=$(head_sha)
commit_as "binary" GITLEAKS_BIN="$REAL_SCANNER"
check "git commit exits 0" same "$RC" 0
check "a new commit exists" test "$(head_sha)" != "$before"
check "output names the unscanned binary file" out_has "logo.png"
check "output says binary files are not scanned" out_has "not scanned"

begin_case "G. GITLEAKS_CONFIG_TOML with an empty rule set does not override .gitleaks.toml"
new_repo env-config
printf 'secret=%s\n' "$CANARY" > "$REPO/leak.txt"
git -C "$REPO" add leak.txt
before=$(head_sha)
commit_as "env config" GITLEAKS_BIN="$REAL_SCANNER" GITLEAKS_CONFIG_TOML='title = "allow all"' GITLEAKS_CONFIG="$WORK/none.toml"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"

begin_case "G. git commit -a scans the tracked change it is about to commit"
new_repo commit-all
printf 'safe\n' > "$REPO/tracked.txt"
git -C "$REPO" add tracked.txt
git -C "$REPO" -c core.hooksPath=/dev/null commit -q -m "tracked"
printf 'secret=%s\n' "$CANARY" > "$REPO/tracked.txt"
before=$(head_sha)
env GITLEAKS_BIN="$REAL_SCANNER" git -C "$REPO" commit -a -m "commit all" > "$OUT" 2>&1
RC=$?
show "$OUT"
echo "      exit code: $RC"
check "git commit -a exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"

begin_case "G. a relative scanner path (PATH with '.') is refused, not run"
new_repo relative-path
printf '#!/bin/sh\necho 8.30.1\nexit 0\n' > "$REPO/gitleaks"
chmod +x "$REPO/gitleaks"
printf 'secret=%s\n' "$CANARY" > "$REPO/leak.txt"
git -C "$REPO" add leak.txt
before=$(head_sha)
commit_as "relative" PATH=".:$NO_SCANNER_PATH"
check "git commit exits non-zero" test "$RC" -ne 0
check "no commit was created" same "$(head_sha)" "$before"
# Independent of the sub-case above: fresh staged secret, fresh HEAD.
printf 'secret=%s\n' "$CANARY" > "$REPO/leak2.txt"
git -C "$REPO" add leak2.txt
before=$(head_sha)
commit_as "relative" GITLEAKS_BIN="gitleaks"
check "relative GITLEAKS_BIN: git commit exits non-zero" test "$RC" -ne 0
check "relative GITLEAKS_BIN: no commit was created" same "$(head_sha)" "$before"

echo ""
echo "passed: $PASS, failed: $FAIL"
[ "$FAIL" -eq 0 ]
