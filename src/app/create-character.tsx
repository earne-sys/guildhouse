import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { Portrait as PortraitData } from '@/api/schemas';
import { Button } from '@/components/Button';
import { ErrorText, Loading } from '@/components/misc';
import { Panel } from '@/components/Panel';
import { type PathChoice, PathPicker } from '@/components/PathPicker';
import { BEARD_STYLES, CLOAK, HAIR_COLOR, HAIR_STYLES, Portrait, SKIN } from '@/components/Portrait';
import { Screen } from '@/components/Screen';
import { T } from '@/components/T';
import { CONFIG } from '@/content';
import { useCreateCharacter, useGameState } from '@/state/game';
import { nameProblem } from '@/lib/names';
import { useSession } from '@/state/session';
import { colors, radius, space } from '@/theme';

type Key = keyof PortraitData;

const random = (n: number) => Math.floor(Math.random() * n);

function randomPortrait(): PortraitData {
  const o = CONFIG.portraitOptions;
  return { skin: random(o.skin), hair: random(o.hair), hairColor: random(o.hairColor), beard: random(o.beard), cloak: random(o.cloak) };
}

export default function CreateCharacter() {
  const { t } = useTranslation();
  const { session, ready } = useSession();
  const state = useGameState();
  const create = useCreateCharacter();
  const [portrait, setPortrait] = useState<PortraitData>(randomPortrait);
  const [name, setName] = useState('');
  // Two steps: who you are, then your path ("Every legacy begins with a choice").
  const [step, setStep] = useState<'who' | 'path'>('who');
  const [paths, setPaths] = useState<PathChoice>({ primary: null, secondary: null });

  if (!ready) return <Loading />;
  if (!session) return <Redirect href="/welcome" />;
  if (state.data?.character) return <Redirect href="/adventure" />;

  const set = (key: Key, value: number) => setPortrait((p) => ({ ...p, [key]: value }));
  const problem = nameProblem(name);

  if (step === 'path') {
    const { primary, secondary } = paths;
    return (
      <Screen edges={['top', 'bottom']}>
        <View style={styles.pathHead}>
          <Portrait portrait={portrait} size={72} />
          <View style={styles.flex}>
            <T v="title">{t('pathScreen.title')}</T>
            <T v="muted">{t('pathScreen.subtitle')}</T>
          </View>
        </View>

        <PathPicker value={paths} onChange={setPaths} />

        <ErrorText error={create.error} />
        <Button
          title={t('create.begin')}
          icon="flag-variant-outline"
          disabled={!primary || !secondary}
          loading={create.isPending}
          onPress={() => {
            if (!primary || !secondary) return;
            create.mutate(
              { name: name.trim(), portrait, primaryPath: primary, secondaryPath: secondary },
              { onSuccess: () => router.replace('/adventure') },
            );
          }}
        />
        <Button title={t('pathScreen.back')} variant="ghost" icon="arrow-left" onPress={() => setStep('who')} />
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <T v="title">{t('create.title')}</T>
      <T v="body">{t('create.intro')}</T>

      <View style={styles.preview}>
        <Portrait portrait={portrait} size={168} />
        <Button title={t('create.randomise')} variant="ghost" icon="dice-5-outline" small onPress={() => setPortrait(randomPortrait())} />
      </View>

      <Panel>
        <Swatches label={t('create.skin')} colors={SKIN} value={portrait.skin} onChange={(v) => set('skin', v)} />
        <Choices
          label={t('create.hair')}
          options={HAIR_STYLES.map((s) => t(`create.hairStyles.${s}`))}
          value={portrait.hair}
          onChange={(v) => set('hair', v)}
        />
        <Swatches label={t('create.hairColor')} colors={HAIR_COLOR} value={portrait.hairColor} onChange={(v) => set('hairColor', v)} />
        <Choices
          label={t('create.beard')}
          options={BEARD_STYLES.map((s) => t(`create.beardStyles.${s}`))}
          value={portrait.beard}
          onChange={(v) => set('beard', v)}
        />
        <Swatches label={t('create.cloak')} colors={CLOAK} value={portrait.cloak} onChange={(v) => set('cloak', v)} />
      </Panel>

      <Panel label={t('create.nameLabel')}>
        <TextInput
          value={name}
          onChangeText={setName}
          maxLength={20}
          placeholder={t('create.namePlaceholder')}
          placeholderTextColor={colors.textFaint}
          style={styles.input}
          autoCorrect={false}
          accessibilityLabel={t('create.nameLabel')}
        />
        <T v="caption" style={problem && name ? { color: colors.danger } : undefined}>
          {problem === 'characters' && name ? t('create.nameCharacters') : t('create.nameHint')}
        </T>
      </Panel>

      <Button title={t('pathScreen.next')} icon="arrow-right" disabled={!!problem} onPress={() => setStep('path')} />
    </Screen>
  );
}

function Swatches({ label, colors: list, value, onChange }: { label: string; colors: string[]; value: number; onChange: (v: number) => void }) {
  return (
    <View style={styles.group}>
      <T v="caption">{label}</T>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {list.map((c, i) => (
          <Pressable
            key={c}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === i }}
            accessibilityLabel={`${label} ${i + 1}`}
            onPress={() => onChange(i)}
            style={[styles.swatch, { backgroundColor: c }, value === i && styles.selected]}
          />
        ))}
      </View>
    </View>
  );
}

function Choices({ label, options, value, onChange }: { label: string; options: string[]; value: number; onChange: (v: number) => void }) {
  return (
    <View style={styles.group}>
      <T v="caption">{label}</T>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o, i) => (
          <Pressable
            key={o}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === i }}
            onPress={() => onChange(i)}
            style={[styles.chip, value === i && styles.chipSelected]}
          >
            <T v="caption" style={{ color: value === i ? colors.onGold : colors.text }}>
              {o}
            </T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pathHead: { flexDirection: 'row', alignItems: 'center', gap: space(4) },
  preview: { alignItems: 'center', gap: space(1) },
  group: { gap: space(2) },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  swatch: { width: 36, height: 36, borderRadius: radius.round, borderWidth: 2, borderColor: colors.border },
  selected: { borderColor: colors.goldBright, borderWidth: 3, transform: [{ scale: 1.08 }] },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: space(3),
    borderRadius: radius.round,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: { backgroundColor: colors.gold, borderColor: colors.goldBright },
  input: {
    minHeight: 48,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundDeep,
    color: colors.text,
    paddingHorizontal: space(3),
    fontSize: 18,
  },
});
