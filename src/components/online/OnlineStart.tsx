import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { restoreTable } from '../../campaign/lastTable';
import { PRESET_ORDER } from '../../campaign/presets';
import { OnlineProblem, useOnlineStore } from '../../online/onlineStore';
import { CODE_LENGTH, parseCode } from '../../online/protocol';
import { useCampaignStore } from '../../store/campaignStore';
import { DEFAULT_PLAYER_NAME, useProfileStore } from '../../store/profileStore';
import { Button } from '../Button';
import { NameInput } from '../NameInput';
import { theme } from '../theme';

const PROBLEMS: Record<OnlineProblem, string> = {
  offline: "Couldn't get online. Check your connection and try again.",
  blocked:
    "Found the table, but there's no way through to it from this network. Another one might work: mobile data instead of wifi, say.",
  unsupported: "This device can't play online. It takes an up-to-date web browser.",
  full: 'That table is full.',
  version:
    'You and the host are on different versions of the game. Refresh the page, both of you, and try again.',
  removed: 'The host took you off the table.',
  closed: 'The host closed the table.',
  elsewhere: 'You opened this table in another window, so this one got up.',
};

/** Before you're at an online table: host one, or join a friend's. */
export function OnlineStart({
  invitedTo,
  onOtherTable,
}: {
  /** The table whose link was opened. It only needs a name. */
  invitedTo: string | null;
  /** Never mind that link. */
  onOtherTable: () => void;
}) {
  const router = useRouter();
  const problem = useOnlineStore((s) => s.problem);
  const savedName = useProfileStore((s) => s.playerName);
  const [typedName, setTypedName] = useState<string | null>(null);
  const [typedCode, setTypedCode] = useState('');
  const [badCode, setBadCode] = useState(false);

  // What went wrong last time isn't worth repeating on the next visit.
  useEffect(() => () => useOnlineStore.setState({ problem: null }), []);

  // Everyone starts out as "Player 1", which is no use at a table of them:
  // leave that blank and ask.
  const name = typedName ?? (savedName === DEFAULT_PLAYER_NAME ? '' : savedName);

  /** The name to go in under, remembered for next time. */
  const signIn = () => {
    useProfileStore.getState().setPlayerName(name);
    return name.trim() || DEFAULT_PLAYER_NAME;
  };
  const host = () => {
    // On the rules free play was last dealt with. They can be changed there.
    const last = restoreTable(
      useProfileStore.getState().lastTable,
      useCampaignStore.getState().completed,
    );
    useOnlineStore.getState().host(signIn(), last?.modeId ?? PRESET_ORDER[0]);
  };
  const join = (text: string) => {
    const code = parseCode(text);
    setBadCode(!code);
    if (code) useOnlineStore.getState().join(code, signIn());
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {invitedTo ? (
        <View style={styles.invite}>
          <Text style={styles.label}>You're invited to table</Text>
          <Text style={styles.code}>{invitedTo}</Text>
        </View>
      ) : (
        <Text style={styles.intro}>
          Everyone plays on their own device. One of you hosts the table and gives the others its
          code.
        </Text>
      )}

      {problem && (
        <Text style={styles.problem} accessibilityLiveRegion="polite">
          {PROBLEMS[problem]}
        </Text>
      )}

      <NameInput
        value={name}
        onChange={setTypedName}
        placeholder="Your name"
        onDone={invitedTo ? () => join(invitedTo) : undefined}
      />

      {invitedTo ? (
        <>
          <Button title="Join the table" onPress={() => join(invitedTo)} />
          <Button title="Not this table" variant="ghost" onPress={onOtherTable} />
        </>
      ) : (
        <>
          <Button title="Host a table" onPress={host} />
          <View style={styles.or}>
            <View style={styles.rule} />
            <Text style={styles.orText}>or join one</Text>
            <View style={styles.rule} />
          </View>
          <View style={styles.joinRow}>
            <TextInput
              value={typedCode}
              onChangeText={(t) => {
                // A pasted link is as good as the code in it.
                setTypedCode(parseCode(t) ?? t.toUpperCase());
                setBadCode(false);
              }}
              onSubmitEditing={() => join(typedCode)}
              style={styles.codeInput}
              placeholder="Table code"
              placeholderTextColor={theme.color.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              accessibilityLabel="Table code"
              returnKeyType="go"
            />
            <Button title="Join" variant="secondary" onPress={() => join(typedCode)} />
          </View>
          {badCode && (
            <Text style={styles.problem} accessibilityLiveRegion="polite">
              A table code is {CODE_LENGTH} letters, like BKTR.
            </Text>
          )}
        </>
      )}

      <Text style={styles.note}>
        The game runs on the host's device. If they close the page or their phone locks, it waits
        until they're back.
      </Text>
      {!router.canGoBack() && (
        <Button title="Main menu" variant="ghost" onPress={() => router.dismissTo('/')} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    padding: theme.space.lg,
    paddingTop: 24,
    gap: 12,
  },
  intro: { color: theme.color.textOnDark, fontSize: 15, lineHeight: 22, marginBottom: 4 },
  invite: { alignItems: 'center', marginBottom: 8 },
  label: { color: theme.color.textMuted, fontSize: 14 },
  code: {
    color: theme.color.accent,
    fontSize: 48,
    lineHeight: 60,
    fontWeight: '900',
    letterSpacing: 8,
  },
  problem: { color: '#f0a58c', fontSize: 14, lineHeight: 20 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 2 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.25)' },
  orText: { color: theme.color.textMuted, fontSize: 13 },
  joinRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  codeInput: {
    flex: 1,
    minWidth: 0,
    color: theme.color.textOnDark,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 2,
    backgroundColor: theme.color.feltBgDark,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: '#4d6d61',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  note: { color: theme.color.textMuted, fontSize: 13, lineHeight: 19, marginTop: 4 },
});
