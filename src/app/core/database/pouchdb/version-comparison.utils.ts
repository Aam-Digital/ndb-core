/**
 * A release version like "4.6.1", "v10.0" or a pre-release like "4.6.1-edge.7".
 * Builds that are not releases (e.g. "pr-4753" of a pull request) do not match.
 */
const RELEASE_VERSION = /^v?(\d+(?:\.\d+)*)(?:-(.+))?$/;

/**
 * Returns true when `leftVersion` is newer than `rightVersion`.
 *
 * The comparison is based on numeric segments to avoid lexicographic issues,
 * e.g. 9.0.0 < 10.0.0. A pre-release is older than its release
 * (4.6.1-edge.7 < 4.6.1) but newer than the release before (4.6.0).
 * Versions that are not releases have no order: never newer, never older.
 */
export function isVersionNewer(
  leftVersion: string,
  rightVersion: string,
): boolean {
  const left = parseReleaseVersion(leftVersion);
  const right = parseReleaseVersion(rightVersion);
  if (!left || !right) {
    return false;
  }

  const releaseComparison = compareNumbers(left.release, right.release);
  if (releaseComparison !== 0) {
    return releaseComparison > 0;
  }
  if (!left.preRelease || !right.preRelease) {
    // the release is newer than any of its pre-releases
    return !left.preRelease && !!right.preRelease;
  }
  return compareNumbers(left.preRelease, right.preRelease) > 0;
}

function parseReleaseVersion(
  version: string,
): { release: number[]; preRelease?: number[] } | undefined {
  const match = RELEASE_VERSION.exec(version ?? "");
  if (!match) {
    return undefined;
  }
  return {
    release: extractNumericParts(match[1]),
    preRelease: match[2] ? extractNumericParts(match[2]) : undefined,
  };
}

/** Compares numeric segments one by one, a missing segment counting as 0. */
function compareNumbers(left: number[], right: number[]): number {
  const maxLength = Math.max(left.length, right.length);
  for (let i = 0; i < maxLength; i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return 0;
}

function extractNumericParts(version: string): number[] {
  return (version.match(/\d+/g) ?? []).map(Number);
}
