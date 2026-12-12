/**
 * Turns src/content into SQL.
 *
 *   npm run content            writes supabase/seed.sql, supabase/setup.sql and src/content/version.ts
 *   npm run content -- --check  fails if any of them is out of date (used by `npm run check`)
 *
 * seed.sql is idempotent: run it again after any content change.
 * setup.sql is for a brand-new Supabase project: every migration plus the seed, in one paste.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { CONTENT } from '../src/content';

const ROOT = join(__dirname, '..');
const MIGRATIONS = join(ROOT, 'supabase', 'migrations');

const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;

function lit(v: unknown): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error(`Non-finite number in content: ${v}`);
    return String(v);
  }
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'string') return quote(v);
  return json(v);
}

const json = (v: unknown) => `${quote(JSON.stringify(v))}::jsonb`;

function upsert(table: string, cols: string[], rows: unknown[][], key: string[]): string {
  if (rows.length === 0) return '';
  const values = rows.map((r) => `  (${r.map(lit).join(', ')})`).join(',\n');
  const updates = cols.filter((c) => !key.includes(c)).map((c) => `${c} = excluded.${c}`);
  const onConflict = updates.length ? `do update set ${updates.join(', ')}` : 'do nothing';
  return `insert into public.${table} (${cols.join(', ')}) values\n${values}\non conflict (${key.join(', ')}) ${onConflict};\n`;
}

function replaceAll(table: string, cols: string[], rows: unknown[][]): string {
  const values = rows.map((r) => `  (${r.map(lit).join(', ')})`).join(',\n');
  return `delete from public.${table};\n` + (rows.length ? `insert into public.${table} (${cols.join(', ')}) values\n${values};\n` : '');
}

function buildBody(): string {
  const { regions, skills, paths, titles, items, actions, contracts, achievements, words, config, xpTable } = CONTENT;
  const parts: string[] = [];

  parts.push(upsert('regions', ['id', 'sort_order'], regions.map((r) => [r.id, r.sortOrder]), ['id']));

  parts.push(
    upsert(
      'skills',
      ['id', 'kind', 'sort_order', 'max_level', 'tool_slot'],
      skills.map((s) => [s.id, s.kind, s.sortOrder, s.maxLevel, s.toolSlot]),
      ['id'],
    ),
  );

  parts.push(
    upsert(
      'paths',
      ['id', 'skill_id', 'playable', 'sort_order'],
      paths.map((p) => [p.id, p.skillId, p.skillId !== null, p.sortOrder]),
      ['id'],
    ),
  );

  parts.push(
    upsert(
      'titles',
      ['id', 'category', 'path_id', 'min_level', 'name_key', 'rarity', 'introduced_in', 'enabled', 'world_first', 'conditions', 'sort_order'],
      titles.map((t) => [
        t.id,
        t.category,
        t.pathId,
        t.minLevel,
        `titles.${t.id}`,
        t.rarity,
        t.introducedIn,
        t.enabled,
        t.worldFirst,
        t.conditions,
        t.sortOrder,
      ]),
      ['id'],
    ),
  );

  const maxLevel = Math.max(...skills.map((s) => s.maxLevel));
  const levels: unknown[][] = [];
  for (let l = 1; l <= maxLevel; l++) levels.push([l, xpTable[l]]);
  parts.push(upsert('xp_levels', ['level', 'xp_total'], levels, ['level']));
  parts.push(`delete from public.xp_levels where level > ${maxLevel};\n`);

  parts.push(
    upsert(
      'items',
      ['id', 'category', 'stackable', 'rarity', 'value', 'tool_slot', 'tool_tier', 'time_factor', 'use_skill', 'use_level'],
      items.map((i) => [
        i.id,
        i.category,
        i.stackable,
        i.rarity,
        i.value,
        i.tool?.slot ?? null,
        i.tool?.tier ?? null,
        i.tool?.timeFactor ?? null,
        i.tool?.useSkill ?? null,
        i.tool?.useLevel ?? null,
      ]),
      ['id'],
    ),
  );

  parts.push(
    upsert(
      'actions',
      ['id', 'skill_id', 'kind', 'region_id', 'level_req', 'seconds', 'xp', 'success_base', 'success_per_level', 'success_max', 'tool_slot', 'specialist', 'sort_order'],
      actions.map((a) => [
        a.id,
        a.skillId,
        a.kind,
        a.regionId,
        a.levelReq,
        a.seconds,
        a.xp,
        a.kind === 'gather' ? a.success.base : null,
        a.kind === 'gather' ? a.success.perLevel : null,
        a.kind === 'gather' ? a.success.max : null,
        a.kind === 'gather' ? a.toolSlot : null,
        a.specialist ?? null,
        a.sortOrder,
      ]),
      ['id'],
    ),
  );

  parts.push(
    replaceAll(
      'action_drops',
      ['action_id', 'item_id', 'mode', 'weight', 'chance', 'qty_min', 'qty_max'],
      actions.flatMap((a) =>
        a.kind === 'gather'
          ? a.drops.map((d) => [
              a.id,
              d.itemId,
              d.mode,
              d.mode === 'main' ? (d.weight ?? null) : null,
              d.mode === 'bonus' ? (d.chance ?? null) : null,
              d.qtyMin ?? 1,
              d.qtyMax ?? d.qtyMin ?? 1,
            ])
          : [],
      ),
    ),
  );
  parts.push(
    replaceAll(
      'action_inputs',
      ['action_id', 'item_id', 'qty'],
      actions.flatMap((a) => (a.kind === 'craft' ? a.inputs.map((i) => [a.id, i.itemId, i.qty]) : [])),
    ),
  );
  parts.push(
    replaceAll(
      'action_outputs',
      ['action_id', 'item_id', 'qty'],
      actions.flatMap((a) => (a.kind === 'craft' ? a.outputs.map((o) => [a.id, o.itemId, o.qty]) : [])),
    ),
  );

  parts.push(
    upsert(
      'achievements',
      ['id', 'category', 'rarity', 'conditions', 'sort_order', 'retired'],
      achievements.map((a) => [a.id, a.category, a.rarity, a.conditions, a.sortOrder, a.retired ?? false]),
      ['id'],
    ),
  );

  parts.push(
    upsert(
      'word_templates',
      ['id', 'tone', 'rarity', 'conditions', 'sort_order'],
      words.map((w) => [w.id, w.tone, w.rarity, w.conditions, w.sortOrder]),
      ['id'],
    ),
  );

  parts.push(
    upsert(
      'contract_templates',
      ['id', 'giver', 'item_id', 'qty', 'reward_coins', 'skill_id', 'min_level', 'weight'],
      contracts.map((c) => [c.id, c.giver, c.itemId, c.qty, c.rewardCoins, c.skillId, c.minLevel, c.weight]),
      ['id'],
    ),
  );

  const configRows: [string, unknown][] = [
    ['world_id', config.worldId],
    ['starting_region', config.startingRegion],
    ['activity_durations', config.activityDurations],
    ['max_activity_seconds', config.maxActivitySeconds],
    ['contract_slots', config.contractSlots],
    ['contract_set_aside_after_seconds', config.contractSetAsideAfterSeconds],
    ['starting_coins', config.startingCoins],
    ['starting_tools', config.startingTools],
    ['portrait_options', config.portraitOptions],
    [
      'mastery',
      {
        primary: config.mastery.primary,
        secondary: config.mastery.secondary,
        general: config.mastery.general,
        free_change_seconds: config.mastery.freeChangeSeconds,
      },
    ],
    ['titles', { primary_only_above: config.titles.primaryOnlyAbove }],
    ['world_persistent', config.worldPersistent],
  ];
  parts.push(
    `insert into public.game_config (key, value) values\n` +
      configRows.map(([k, v]) => `  (${quote(k)}, ${json(v)})`).join(',\n') +
      `\non conflict (key) do update set value = excluded.value;\n`,
  );

  return parts.filter(Boolean).join('\n');
}

function build() {
  const body = buildBody();
  const version = createHash('sha256').update(body).digest('hex').slice(0, 12);
  const seed =
    `-- GENERATED by scripts/build-content.ts from src/content. Do not edit by hand.\n` +
    `-- Safe to run again after any content change (it upserts).\n` +
    `-- content_version: ${version}\n\n` +
    `begin;\n\n${body}\n` +
    `insert into public.game_config (key, value) values ('content_version', ${json(version)})\n` +
    `on conflict (key) do update set value = excluded.value;\n\ncommit;\n`;

  const migrations = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => `-- ===== migrations/${f} =====\n\n${readText(join(MIGRATIONS, f))}`);
  const setup =
    `-- GENERATED by scripts/build-content.ts. Do not edit by hand.\n` +
    `-- First-time setup of a NEW Supabase project: paste all of this into the SQL editor and run it once.\n` +
    `-- After that, apply new migrations one by one and re-run seed.sql when content changes.\n\n` +
    migrations.join('\n') +
    `\n-- ===== seed.sql =====\n\n${seed}`;

  const versionTs = `// GENERATED by scripts/build-content.ts. Do not edit by hand.\nexport const CONTENT_VERSION = '${version}';\n`;

  return {
    files: [
      [join(ROOT, 'supabase', 'seed.sql'), seed],
      [join(ROOT, 'supabase', 'setup.sql'), setup],
      [join(ROOT, 'src', 'content', 'version.ts'), versionTs],
    ] as [string, string][],
    version,
  };
}

/**
 * A text file with Unix line endings. On Windows, Git may check files out with CRLF line endings
 * (core.autocrlf); the generated files must come out the same on every computer.
 */
function readText(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

const { files, version } = build();
if (process.argv.includes('--check')) {
  const stale = files.filter(([path, text]) => !existsSync(path) || readText(path) !== text);
  if (stale.length) {
    console.error(`Content output is out of date: ${stale.map(([p]) => p.replace(ROOT + '/', '')).join(', ')}`);
    console.error('Run `npm run content` and commit the result.');
    process.exit(1);
  }
  console.log(`Content is up to date (version ${version}).`);
} else {
  for (const [path, text] of files) writeFileSync(path, text);
  console.log(`Wrote seed.sql, setup.sql and version.ts (content version ${version}).`);
}
