import { describe, expect, it } from 'vitest';

import {
  canDoSpecialist,
  capFor,
  CONTENT,
  type Condition,
  estimateGather,
  getAchievement,
  getItem,
  getPath,
  getSkill,
  getTitle,
  levelForXp,
  nextTitleFor,
  playablePaths,
  roleCanReachTitle,
  roleFor,
  TITLE_MILESTONES,
  titleRarityFor,
  titlesForPath,
  topTitleFor,
  XP_TABLE,
} from '../../src/content';
import en from '../../src/i18n/en.json';
import glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';

const { skills, paths, ranks, titles, items, actions, contracts, achievements, words, config } = CONTENT;

function unique(ids: string[]) {
  return new Set(ids).size === ids.length;
}

function lookup(path: string): unknown {
  return path.split('.').reduce<unknown>((obj, key) => (obj as Record<string, unknown> | undefined)?.[key], en);
}

const COUNTER_PATTERNS: [RegExp, (m: RegExpMatchArray) => boolean][] = [
  [/^(arrived|activities_total|contracts_fulfilled|paths_chosen)$/, () => true],
  [/^gathered:(.+)$/, (m) => !!getItem(m[1]!)],
  [/^crafted:(.+)$/, (m) => !!getItem(m[1]!)],
  [/^gathered_category:(.+)$/, (m) => items.some((i) => i.category === m[1])],
  [/^crafted_category:(.+)$/, (m) => items.some((i) => i.category === m[1])],
  [/^(gathered_skill|successes|attempts|activities):(.+)$/, (m) => !!getSkill(m[2]!)],
  [/^contracts:(.+)$/, (m) => contracts.some((c) => c.id === m[1])],
];

function checkCondition(c: Condition, where: string) {
  if ('all' in c) return c.all.forEach((s) => checkCondition(s, where));
  if ('any' in c) return c.any.forEach((s) => checkCondition(s, where));
  switch (c.type) {
    case 'skill_level':
      expect(getSkill(c.skill), `${where}: skill ${c.skill}`).toBeDefined();
      break;
    case 'achievement':
      expect(getAchievement(c.id), `${where}: achievement ${c.id}`).toBeDefined();
      break;
    case 'counter': {
      const ok = COUNTER_PATTERNS.some(([re, valid]) => {
        const m = c.key.match(re);
        return m ? valid(m) : false;
      });
      expect(ok, `${where}: counter key ${c.key}`).toBe(true);
      break;
    }
    case 'total_level':
      expect(c.gte).toBeGreaterThan(0);
      break;
    case 'path':
      expect(getPath(c.path)?.skillId, `${where}: path ${c.path} must be playable`).toBeTruthy();
      break;
    default:
      throw new Error(`${where}: unknown condition ${JSON.stringify(c)}`);
  }
}

describe('content integrity', () => {
  it('has unique ids everywhere', () => {
    expect(unique(skills.map((s) => s.id))).toBe(true);
    expect(unique(items.map((i) => i.id))).toBe(true);
    expect(unique(actions.map((a) => a.id))).toBe(true);
    expect(unique(contracts.map((c) => c.id))).toBe(true);
    expect(unique(achievements.map((a) => a.id))).toBe(true);
    expect(unique(words.map((w) => w.id))).toBe(true);
    expect(unique(paths.map((p) => p.id))).toBe(true);
    expect(unique(titles.map((t) => t.id))).toBe(true);
  });

  it('references only things that exist', () => {
    for (const a of actions) {
      expect(getSkill(a.skillId), a.id).toBeDefined();
      if (a.kind === 'gather') {
        for (const d of a.drops) expect(getItem(d.itemId), `${a.id} drop ${d.itemId}`).toBeDefined();
      } else {
        for (const i of [...a.inputs, ...a.outputs]) expect(getItem(i.itemId), `${a.id} uses ${i.itemId}`).toBeDefined();
      }
    }
    for (const c of contracts) {
      expect(getItem(c.itemId), c.id).toBeDefined();
      expect(getSkill(c.skillId), c.id).toBeDefined();
    }
    for (const p of paths) {
      if (p.skillId) expect(getSkill(p.skillId), p.id).toBeDefined();
      if (p.partner) expect(getPath(p.partner)?.skillId, `${p.id} partner`).toBeTruthy();
    }
    for (const t of config.startingTools) expect(getItem(t)?.tool, t).toBeDefined();
    for (const i of items) if (i.tool) expect(getSkill(i.tool.useSkill), i.id).toBeDefined();
  });

  it('uses a valid condition language', () => {
    for (const a of achievements) checkCondition(a.conditions, a.id);
    for (const w of words) checkCondition(w.conditions, w.id);
  });

  it('can produce every item except starter tools', () => {
    const produced = new Set<string>(config.startingTools);
    for (const a of actions) {
      if (a.kind === 'gather') a.drops.forEach((d) => produced.add(d.itemId));
      else a.outputs.forEach((o) => produced.add(o.itemId));
    }
    for (const i of items) expect(produced.has(i.id), `${i.id} has no source`).toBe(true);
  });

  it('only posts contracts the character can actually meet', () => {
    for (const c of contracts) {
      const source = actions.find(
        (a) =>
          a.skillId === c.skillId &&
          a.levelReq <= c.minLevel &&
          (a.kind === 'gather' ? a.drops.some((d) => d.itemId === c.itemId) : a.outputs.some((o) => o.itemId === c.itemId)),
      );
      expect(source, `${c.id}: nothing at ${c.skillId} ${c.minLevel} produces ${c.itemId}`).toBeDefined();
    }
  });

  it('gives every gathering action a sane success curve and a main drop', () => {
    for (const a of actions) {
      if (a.kind !== 'gather') continue;
      expect(a.success.base).toBeGreaterThan(0);
      expect(a.success.base).toBeLessThanOrEqual(a.success.max);
      expect(a.success.max).toBeLessThanOrEqual(1);
      expect(a.drops.some((d) => d.mode === 'main')).toBe(true);
      const skill = getSkill(a.skillId)!;
      expect(a.toolSlot).toBe(skill.toolSlot);
    }
  });

  it('keeps any single craft within the longest allowed activity', () => {
    for (const a of actions) if (a.kind === 'craft') expect(a.seconds).toBeLessThanOrEqual(config.maxActivitySeconds);
    expect(config.activityDurations.every((d) => d <= config.maxActivitySeconds)).toBe(true);
  });

  it('uses icons that exist in MaterialCommunityIcons', () => {
    const names = [
      ...skills.map((s) => s.icon),
      ...items.map((i) => i.icon),
      ...achievements.map((a) => a.icon),
      ...paths.map((p) => p.icon),
    ];
    for (const n of names) expect(n in glyphs, n).toBe(true);
  });
});

describe('paths and mastery limits', () => {
  it('lets every skill be mastered by exactly one playable path', () => {
    for (const s of skills) expect(paths.filter((p) => p.skillId === s.id), s.id).toHaveLength(1);
    expect(playablePaths()).toHaveLength(6);
    expect(paths.filter((p) => !p.skillId).map((p) => p.id).sort()).toEqual(['diplomat', 'merchant', 'scholar', 'warrior']);
  });

  it('opens one new path per version from 0.2 to 0.5, in roadmap order', () => {
    for (const p of paths) expect(p.opensIn === null, p.id).toBe(p.skillId !== null);
    const later = paths.filter((p) => p.opensIn !== null).sort((a, b) => a.sortOrder - b.sortOrder);
    expect(later.map((p) => [p.id, p.opensIn])).toEqual([
      ['merchant', '0.2'],
      ['scholar', '0.3'],
      ['diplomat', '0.4'],
      ['warrior', '0.5'],
    ]);
  });

  it('keeps the limits in order and within the skills', () => {
    const { primary, secondary, general, freeChangeSeconds } = config.mastery;
    expect(primary).toBeGreaterThan(secondary);
    expect(secondary).toBeGreaterThan(general);
    expect(general).toBeGreaterThanOrEqual(1);
    for (const s of skills) expect(primary, s.id).toBeLessThanOrEqual(s.maxLevel);
    expect(freeChangeSeconds).toBeGreaterThan(0);
  });

  it('works out roles and limits like the server', () => {
    expect(roleFor('smithing', 'blacksmith', 'miner')).toBe('primary');
    expect(roleFor('mining', 'blacksmith', 'miner')).toBe('secondary');
    expect(roleFor('fishing', 'blacksmith', 'miner')).toBe('general');
    expect(roleFor('fishing', null, null)).toBe('unassigned');
    expect(capFor('primary', 'smithing')).toBe(99);
    expect(capFor('secondary', 'mining')).toBe(60);
    expect(capFor('general', 'fishing')).toBe(40);
    expect(capFor('unassigned', 'fishing')).toBe(99);
  });

  it('keeps the retired rank achievements displayable but never awarded', () => {
    const retired = achievements.filter((a) => a.retired);
    expect(retired.length).toBe(playablePaths().length * (ranks.length - 1));
    for (const a of retired) expect(a.id.startsWith('path_'), a.id).toBe(true);
    // Nothing still awarded depends on a retired achievement.
    const live = JSON.stringify([...achievements.filter((a) => !a.retired).map((a) => a.conditions), ...words.map((w) => w.conditions)]);
    for (const a of retired) expect(live.includes(`"${a.id}"`), a.id).toBe(false);
  });

  it('keeps specialist work reachable for its specialists, and basic work open to all', () => {
    for (const a of actions) {
      if (!a.specialist) {
        // Solo players can do every basic activity: nothing open to all needs more than a general skill.
        expect(a.levelReq, a.id).toBeLessThanOrEqual(config.mastery.general);
        continue;
      }
      const reach = a.specialist === 'primary' ? config.mastery.primary : config.mastery.secondary;
      expect(a.levelReq, a.id).toBeLessThanOrEqual(reach);
      expect(canDoSpecialist(a, 'primary')).toBe(true);
      expect(canDoSpecialist(a, 'secondary')).toBe(a.specialist === 'any');
      expect(canDoSpecialist(a, 'general')).toBe(false);
    }
    // Every playable path has some work of its own.
    for (const p of playablePaths()) expect(actions.some((a) => a.skillId === p.skillId && a.specialist), p.id).toBe(true);
  });

  it('gives every playable path words that only its profession can say', () => {
    for (const p of playablePaths()) {
      const own = words.filter((w) => JSON.stringify(w.conditions).includes(`{"type":"path","path":"${p.id}"}`));
      expect(own.length, p.id).toBeGreaterThan(0);
    }
  });

  it('only sets total level milestones that can be reached', () => {
    const { primary, secondary, general } = config.mastery;
    const highest = primary + secondary + general * (skills.length - 2);
    for (const a of achievements) {
      const c = a.conditions;
      if ('type' in c && c.type === 'total_level') expect(c.gte, a.id).toBeLessThanOrEqual(highest);
    }
  });
});

describe('titles', () => {
  it('uses 15 rising milestones from 1 to 99', () => {
    expect([...TITLE_MILESTONES]).toEqual([1, 10, 20, 30, 40, 50, 60, 65, 70, 75, 80, 85, 90, 95, 99]);
  });

  it('stores all ten professions, and enables only those that can be chosen', () => {
    for (const p of paths) {
      const ladder = titlesForPath(p.id);
      expect(ladder.map((t) => t.minLevel), p.id).toEqual([...TITLE_MILESTONES]);
      for (const t of ladder) {
        expect(t.enabled, t.id).toBe(p.skillId !== null);
        expect(t.introducedIn, t.id).toBe(p.opensIn ?? '0.1');
      }
    }
    expect(titles.filter((t) => t.category === 'profession')).toHaveLength(150);
  });

  it('gives each title its rarity by level band', () => {
    const expected: [number, string][] = [
      [1, 'common'], [19, 'common'], [20, 'uncommon'], [39, 'uncommon'], [40, 'rare'], [59, 'rare'],
      [60, 'epic'], [79, 'epic'], [80, 'legendary'], [89, 'legendary'], [90, 'mythic'], [98, 'mythic'], [99, 'ascendant'],
    ];
    for (const [level, rarity] of expected) expect(titleRarityFor(level), String(level)).toBe(rarity);
    for (const t of titles) if (t.minLevel) expect(t.rarity, t.id).toBe(titleRarityFor(t.minLevel));
  });

  it('reaches titles by role the way the server does', () => {
    // General skills stop at 40, specialisations at 60, and only a profession goes above 60.
    expect(topTitleFor('woodcutter', 'woodcutting', 'general')?.id).toBe('woodcutter_40');
    expect(topTitleFor('woodcutter', 'woodcutting', 'secondary')?.id).toBe('woodcutter_60');
    expect(topTitleFor('woodcutter', 'woodcutting', 'primary')?.id).toBe('woodcutter_99');
    expect(roleCanReachTitle('secondary', 'smithing', 65)).toBe(false);
    expect(roleCanReachTitle('general', 'smithing', 50)).toBe(false);
    expect(roleCanReachTitle('general', 'smithing', 40)).toBe(true);
    expect(config.titles.primaryOnlyAbove).toBeLessThanOrEqual(config.mastery.secondary);
    // A title holds until the next milestone.
    expect(nextTitleFor('blacksmith', 9)?.id).toBe('blacksmith_10');
    expect(nextTitleFor('blacksmith', 19)?.id).toBe('blacksmith_20');
    expect(nextTitleFor('blacksmith', 99)).toBeUndefined();
    expect(nextTitleFor('merchant', 1)).toBeUndefined(); // not open yet
  });

  it('defines historical titles with valid conditions', () => {
    const forgemaster = getTitle('first_forgemaster');
    expect(forgemaster?.category).toBe('historical');
    expect(forgemaster?.worldFirst).toBe(true);
    for (const t of titles.filter((x) => x.category === 'historical')) {
      expect(t.conditions, t.id).not.toBeNull();
      checkCondition(t.conditions!, t.id);
    }
  });
});

describe('xp curve', () => {
  it('is strictly increasing with non-decreasing steps', () => {
    expect(XP_TABLE[1]).toBe(0);
    for (let l = 2; l <= 99; l++) {
      expect(XP_TABLE[l]!).toBeGreaterThan(XP_TABLE[l - 1]!);
      if (l > 2) expect(XP_TABLE[l]! - XP_TABLE[l - 1]!).toBeGreaterThanOrEqual(XP_TABLE[l - 1]! - XP_TABLE[l - 2]!);
    }
  });

  it('matches the pacing targets', () => {
    // A first 15-minute birch task (~6 logs × 8 XP) should reach level 2.
    expect(XP_TABLE[2]).toBeLessThanOrEqual(48);
    expect(XP_TABLE[10]).toBeGreaterThan(1500);
    expect(XP_TABLE[10]).toBeLessThan(2500);
    expect(XP_TABLE[99]).toBeGreaterThan(10_000_000);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(XP_TABLE[30]!)).toBe(30);
    expect(levelForXp(XP_TABLE[30]! - 1)).toBe(29);
    expect(levelForXp(1e12)).toBe(99);
  });

  it('gives roughly 20–30 items per hour for a fresh character', () => {
    const birch = actions.find((a) => a.id === 'chop_birch');
    if (birch?.kind !== 'gather') throw new Error('chop_birch missing');
    const e = estimateGather(birch, 1, 1);
    expect(e.itemsPerHour.birch_log).toBeGreaterThan(20);
    expect(e.itemsPerHour.birch_log).toBeLessThan(30);
  });
});

describe('english text', () => {
  it('names and describes everything', () => {
    const missing: string[] = [];
    const need = (key: string) => {
      if (typeof lookup(key) !== 'string') missing.push(key);
    };
    skills.forEach((s) => (need(`skills.${s.id}.name`), need(`skills.${s.id}.desc`)));
    paths.forEach((p) => (need(`paths.${p.id}.name`), need(`paths.${p.id}.title`), need(`paths.${p.id}.focus`)));
    playablePaths().forEach((p) => (need(`paths.${p.id}.pitch`), need(`paths.${p.id}.perk`)));
    ranks.forEach((r) => need(`ranks.${r.id}`));
    titles.forEach((t) => (need(`titles.${t.id}`), need(`titleRarity.${t.rarity}`)));
    items.forEach((i) => (need(`items.${i.id}.name`), need(`items.${i.id}.desc`), need(`itemCategories.${i.category}`)));
    actions.forEach((a) => (need(`actions.${a.id}.name`), need(`actions.${a.id}.place`)));
    achievements.forEach((a) => need(a.title.key));
    words.forEach((w) => (need(`words.${w.id}`), need(`tones.${w.tone}`)));
    contracts.forEach((c) => (need(`contracts.${c.id}.title`), need(`contracts.${c.id}.text`), need(`givers.${c.giver}`)));
    items.filter((i) => i.tool).forEach((i) => need(`toolSlots.${i.tool!.slot}`));
    expect(missing).toEqual([]);
  });
});
