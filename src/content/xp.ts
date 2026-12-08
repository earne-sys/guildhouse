/**
 * Provisional XP curve, fitted to these pacing targets for one skill trained
 * with the Greenlands actions (hours of activity, not hours of play):
 *
 *   level 2 ≈ first 15-minute task · 10 ≈ one 8-hour task · 20 ≈ 3–4 days
 *   30 ≈ 2 weeks · 50 ≈ 2 months · 99 ≈ years (later regions add faster actions)
 *
 * XP needed to go from level l to l + 1 = 2.3 · l^2.4 · 1.016^l + 40
 */
export const XP_CURVE = { a: 2.3, p: 2.4, g: 1.016, b: 40 } as const;

/** Returns xpTotals where xpTotals[level] is the total XP needed to reach that level. */
export function buildXpTable(maxLevel = 99): number[] {
  const totals = [0, 0];
  let sum = 0;
  for (let l = 1; l < maxLevel; l++) {
    sum += Math.round(XP_CURVE.a * Math.pow(l, XP_CURVE.p) * Math.pow(XP_CURVE.g, l) + XP_CURVE.b);
    totals.push(sum);
  }
  return totals;
}

export const XP_TABLE = buildXpTable(99);

/** Level for a given XP total (same rule as the server's game_private.level_for_xp). */
export function levelForXp(xp: number, maxLevel = 99): number {
  let level = 1;
  for (let l = 2; l <= maxLevel; l++) {
    if ((XP_TABLE[l] ?? Infinity) <= xp) level = l;
    else break;
  }
  return level;
}
