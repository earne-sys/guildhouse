import { Link, Redirect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { ClaimResult, ContractResult } from '@/api/schemas';
import { Button } from '@/components/Button';
import { Icon, SkillIcon } from '@/components/icons';
import { ItemLine, Quote } from '@/components/misc';
import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { T } from '@/components/T';
import { getAchievement, getContract, getPath, getTitle } from '@/content';
import { formatDuration, formatNumber } from '@/lib/format';
import { achievementTitle, actionName, contractTitle, giverName, itemName, rarityName, skillName, titleName, titleRarityName, wordsText } from '@/lib/text';
import { useGameState } from '@/state/game';
import { useLastResult } from '@/state/last-result';
import { colors, rarityColors, space, titleRarityColors } from '@/theme';

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/adventure');
}

/** What just happened: shown after collecting an activity or fulfilling a contract. */
export default function ResultScreen() {
  const { last } = useLastResult();
  if (!last) return <Redirect href="/adventure" />;
  return (
    <Screen edges={['top', 'bottom']}>
      {last.kind === 'activity' ? <ActivityResult r={last.result} /> : <ContractOutcome r={last.result} />}
    </Screen>
  );
}

function ActivityResult({ r }: { r: ClaimResult }) {
  const { t } = useTranslation();
  const { data: state } = useGameState();
  const seconds = (Date.parse(r.ended_at) - Date.parse(r.started_at)) / 1000;
  const crafted = new Set(r.instances.map((i) => i.item_id));
  const stackGains = Object.entries(r.gained).filter(([id]) => !crafted.has(id));

  return (
    <>
      <View style={styles.head}>
        <SkillIcon skillId={r.skill} size={52} />
        <View style={styles.flex}>
          <T v="title">{actionName(r.action_id)}</T>
          <T v="muted">
            {r.stopped_early ? t('result.stoppedEarly', { time: formatDuration(seconds) }) : t('result.complete', { time: formatDuration(seconds) })}
          </T>
        </View>
      </View>

      {r.level_to > r.level_from ? (
        <Panel highlight>
          <View style={styles.levelUp}>
            <Icon name="arrow-up-bold-circle-outline" size={36} color={colors.goldBright} />
            <View style={styles.flex}>
              <T v="heading">{t('result.levelUp', { skill: skillName(r.skill) })}</T>
              <T v="body">{t('result.levelFromTo', { from: r.level_from, to: r.level_to })}</T>
            </View>
          </View>
        </Panel>
      ) : null}

      <Panel label={t('result.youGained')}>
        {stackGains.length === 0 && r.instances.length === 0 ? <T v="muted">{t('result.nothing')}</T> : null}
        {stackGains.map(([id, qty]) => (
          <ItemLine key={id} itemId={id} qty={qty} sign />
        ))}
        {r.instances.map((i) => (
          <ItemLine
            key={i.id}
            itemId={i.item_id}
            qty={1}
            sign
            note={t('result.forgedBy', { name: state?.character?.name ?? '' })}
          />
        ))}
        <View style={styles.xp}>
          <Icon name="star-four-points-outline" size={18} />
          <T v="subheading">{t('result.xp', { xp: formatNumber(r.xp), skill: skillName(r.skill) })}</T>
        </View>
        {r.kind === 'gather' ? (
          <T v="caption">{t('result.attempts', { successes: formatNumber(r.successes), attempts: formatNumber(r.attempts) })}</T>
        ) : null}
        {r.xp_over_cap > 0 && r.cap !== null ? (
          <T v="caption">{t('profession.overCap', { skill: skillName(r.skill), cap: r.cap, xp: formatNumber(r.xp_over_cap) })}</T>
        ) : null}
      </Panel>

      {r.auto_equipped.length ? (
        <Panel>
          {r.auto_equipped.map((e) => (
            <T key={e.instance_id} v="body">
              {t('result.equipped', { item: itemName(e.item_id) })}
            </T>
          ))}
        </Panel>
      ) : null}

      {Object.keys(r.refunded).length ? (
        <Panel label={t('result.returned')}>
          {Object.entries(r.refunded).map(([id, qty]) => (
            <ItemLine key={id} itemId={id} qty={qty} />
          ))}
        </Panel>
      ) : null}

      <NewTitles titles={r.titles} />
      <Unlocks achievements={r.achievements} words={r.words} />
      <Button title={t('common.continue')} onPress={close} />
    </>
  );
}

/** The title-unlocked notification: every title this collection earned, in its rarity colour. */
function NewTitles({ titles }: { titles: string[] }) {
  const { t } = useTranslation();
  if (!titles.length) return null;
  return (
    <Panel highlight label={t('titlesScreen.newTitles')}>
      {titles.map((id) => {
        const title = getTitle(id);
        if (!title) return null;
        const color = titleRarityColors[title.rarity];
        const skill = title.pathId ? getPath(title.pathId)?.skillId : null;
        return (
          <View key={id} style={styles.achievement}>
            <Icon name={title.category === 'historical' ? 'crown-outline' : 'medal-outline'} size={24} color={color} />
            <View style={styles.flex}>
              <T v="subheading" style={{ color }}>
                {titleName(id)}
              </T>
              <T v="caption">
                {[
                  skill && title.minLevel ? `${skillName(skill)} ${title.minLevel}` : title.worldFirst ? t('titlesScreen.worldFirst') : null,
                  t('titlesScreen.rarity', { rarity: titleRarityName(title.rarity) }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </T>
            </View>
          </View>
        );
      })}
      <Link href="/character/titles">
        <T v="caption" style={{ color: colors.gold }}>
          {t('titlesScreen.title')} →
        </T>
      </Link>
    </Panel>
  );
}

function ContractOutcome({ r }: { r: ContractResult }) {
  const { t } = useTranslation();
  const [itemId, qty] = Object.entries(r.delivered)[0] ?? ['', 0];
  return (
    <>
      <T v="title">{contractTitle(r.template_id)}</T>
      <Panel highlight>
        <T v="body">{t('result.contractThanks', { giver: giverName(getContract(r.template_id)?.giver ?? '') })}</T>
        <ItemLine itemId={itemId} qty={-qty} note={t('result.delivered')} />
        <ItemLine itemId="coin" qty={r.reward_coins} sign />
      </Panel>
      <Unlocks achievements={r.achievements} words={r.words} />
      <Button title={t('common.continue')} onPress={close} />
    </>
  );
}

function Unlocks({ achievements, words }: { achievements: string[]; words: string[] }) {
  const { t } = useTranslation();
  if (!achievements.length && !words.length) return null;
  return (
    <>
      {achievements.length ? (
        <Panel label={t('result.achievements')}>
          {achievements.map((id) => {
            const rarity = getAchievement(id)?.rarity ?? 'common';
            return (
              <View key={id} style={styles.achievement}>
                <Icon name={getAchievement(id)?.icon ?? 'trophy-variant-outline'} size={22} color={rarityColors[rarity]} />
                <View style={styles.flex}>
                  <T v="subheading">{achievementTitle(id)}</T>
                  <T v="caption" style={{ color: rarityColors[rarity] }}>
                    {rarityName(rarity)}
                  </T>
                </View>
              </View>
            );
          })}
        </Panel>
      ) : null}
      {words.length ? (
        <Panel highlight label={t('result.newWords')}>
          {words.map((id) => (
            <Quote key={id}>{wordsText(id)}</Quote>
          ))}
          <Link href="/character/words">
            <T v="caption" style={{ color: colors.gold }}>
              {t('result.wordsHint')}
            </T>
          </Link>
        </Panel>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: space(3), alignItems: 'center' },
  flex: { flex: 1, gap: 2 },
  levelUp: { flexDirection: 'row', gap: space(3), alignItems: 'center' },
  xp: { flexDirection: 'row', gap: space(2), alignItems: 'center', marginTop: space(1) },
  achievement: { flexDirection: 'row', gap: space(3), alignItems: 'center' },
});
