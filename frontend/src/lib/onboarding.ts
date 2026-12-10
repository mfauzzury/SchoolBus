/**
 * Remembers, on this phone or computer, what a first-time user has already seen.
 * Storage can be blocked (private mode); then the help simply shows again.
 */
export function hasSeen(key: string): boolean {
  try {
    return localStorage.getItem(key) !== null
  } catch {
    return false
  }
}

export function markSeen(key: string): void {
  try {
    localStorage.setItem(key, '1')
  } catch {
    // Nothing to do: it comes back next visit.
  }
}
