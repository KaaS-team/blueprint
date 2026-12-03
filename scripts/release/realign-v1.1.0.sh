#!/bin/sh
# Moves the v1.1.0 tag onto the commit that npm's kaas-blueprint@1.1.0 was built from.
# The tag was made on 45d35e3, two commits behind that build. This script is for a maintainer to run by hand.
#
#   scripts/release/realign-v1.1.0.sh           prints what it would do and changes nothing
#   scripts/release/realign-v1.1.0.sh --apply   moves the tag locally and on the remote
#
# REMOTE picks the remote (default origin). The target is read from npm (`npm view ... gitHead`), not typed in.
#
# Pushing a v* tag starts .github/workflows/release.yml. Its `npm publish` step then fails, because 1.1.0 is
# already on npm, so expect one failed release run. Nothing is republished. If a GitHub release named v1.1.0
# exists, it follows the tag and needs no change.
set -eu

TAG=v1.1.0
VERSION=1.1.0
PKG=kaas-blueprint
REMOTE=${REMOTE:-origin}
APPLY=0
[ "${1:-}" = "--apply" ] && APPLY=1

die() { echo "realign: $*" >&2; exit 1; }

git fetch -q "$REMOTE" "+refs/tags/$TAG:refs/tags/$TAG" || die "cannot fetch $TAG from $REMOTE"
current=$(git rev-parse "$TAG^{commit}")
target=$(npm view "$PKG@$VERSION" gitHead) || die "npm view $PKG@$VERSION failed"
[ -n "$target" ] || die "npm has no gitHead for $PKG@$VERSION"
git cat-file -e "$target^{commit}" 2>/dev/null || git fetch -q "$REMOTE" "$target" || die "commit $target is not reachable"
target=$(git rev-parse "$target^{commit}")

built=$(git show "$target:package.json" | node -e 'let s="";process.stdin.on("data",(d)=>(s+=d)).on("end",()=>console.log(JSON.parse(s).version))')
[ "$built" = "$VERSION" ] || die "package.json at $target says $built, not $VERSION"
git merge-base --is-ancestor "$current" "$target" || die "$current is not an ancestor of $target; check by hand"

echo "tag:     $TAG"
echo "now on:  $current"
echo "npm:     $target"
if [ "$current" = "$target" ]; then
  echo "already aligned, nothing to do"
  exit 0
fi
if [ "$APPLY" -ne 1 ]; then
  echo "dry run: would run"
  echo "  git tag -f $TAG $target"
  echo "  git push --force $REMOTE refs/tags/$TAG"
  echo "rerun with --apply to do it"
  exit 0
fi
git tag -f "$TAG" "$target"
git push --force "$REMOTE" "refs/tags/$TAG"
echo "moved $TAG to $target"
