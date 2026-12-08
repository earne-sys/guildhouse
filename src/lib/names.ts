/** Same rule as the server (create_character): 2–20 letters with single spaces, apostrophes or hyphens. */
export function nameProblem(name: string): 'length' | 'characters' | null {
  const n = name.trim();
  if (n.length < 2 || n.length > 20) return 'length';
  if (/[0-9_!@#$%^&*()+=[\]{}<>?/\\|"`~;:,.]/.test(n) || /\s\s/.test(n)) return 'characters';
  return null;
}
