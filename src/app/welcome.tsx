import { Redirect } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { T } from '@/components/T';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/state/session';
import { colors, radius, space } from '@/theme';

type Mode = 'signIn' | 'signUp';

/** Email accounts keep a character safe across reinstalls and devices. */
export default function Welcome() {
  const { t } = useTranslation();
  const { session } = useSession();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  if (session) return <Redirect href="/" />;

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      if (mode === 'signIn') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) setMessage({ kind: 'error', text: authMessage(error.code, error.message) });
      } else {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) setMessage({ kind: 'error', text: authMessage(error.code, error.message) });
        else if (!data.session) setMessage({ kind: 'info', text: t('auth.confirmEmail', { email: email.trim() }) });
      }
    } catch {
      setMessage({ kind: 'error', text: t('errors.NETWORK') });
    } finally {
      setBusy(false);
    }
  }

  function authMessage(code: string | undefined, fallback: string): string {
    switch (code) {
      case 'invalid_credentials':
        return t('auth.errors.invalidCredentials');
      case 'user_already_exists':
        return t('auth.errors.userExists');
      case 'weak_password':
        return t('auth.errors.weakPassword');
      case 'email_not_confirmed':
        return t('auth.errors.notConfirmed');
      default:
        return fallback;
    }
  }

  const canSubmit = /.+@.+\..+/.test(email.trim()) && password.length >= 6;

  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.center}>
      <View style={styles.hero}>
        <T v="display" style={styles.centerText}>
          {t('app.title')}
        </T>
        <T v="quote" style={[styles.centerText, { color: colors.textMuted }]}>
          {t('app.tagline')}
        </T>
        <T v="label" style={styles.centerText}>
          {t('app.version')}
        </T>
      </View>

      <Panel>
        <View style={styles.tabs} accessibilityRole="tablist">
          {(['signIn', 'signUp'] as Mode[]).map((m) => (
            <Pressable
              key={m}
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === m }}
              onPress={() => {
                setMode(m);
                setMessage(null);
              }}
              style={[styles.tab, mode === m && styles.tabActive]}
            >
              <T v="subheading" style={{ color: mode === m ? colors.onGold : colors.text }}>
                {t(`auth.${m}`)}
              </T>
            </Pressable>
          ))}
        </View>

        <T v="caption">{t('auth.email')}</T>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          inputMode="email"
          placeholder="you@example.com"
          placeholderTextColor={colors.textFaint}
          style={styles.input}
          accessibilityLabel={t('auth.email')}
        />
        <T v="caption">{t('auth.password')}</T>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
          placeholder={t('auth.passwordHint')}
          placeholderTextColor={colors.textFaint}
          style={styles.input}
          onSubmitEditing={() => canSubmit && void submit()}
          accessibilityLabel={t('auth.password')}
        />

        {message ? (
          <T v="body" style={{ color: message.kind === 'error' ? colors.danger : colors.success }} accessibilityRole="alert">
            {message.text}
          </T>
        ) : null}

        <Button
          title={mode === 'signIn' ? t('auth.enter') : t('auth.create')}
          onPress={() => void submit()}
          loading={busy}
          disabled={!canSubmit}
        />
        <T v="caption">{t('auth.saveNote')}</T>
      </Panel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { justifyContent: 'center', flexGrow: 1 },
  hero: { alignItems: 'center', gap: space(2), marginVertical: space(6) },
  centerText: { textAlign: 'center' },
  tabs: { flexDirection: 'row', gap: space(2) },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: space(2),
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabActive: { backgroundColor: colors.gold, borderColor: colors.goldBright },
  input: {
    minHeight: 48,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundDeep,
    color: colors.text,
    paddingHorizontal: space(3),
    fontSize: 16,
  },
});
