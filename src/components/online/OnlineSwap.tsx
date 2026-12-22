import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLongWait } from '../../online/hooks';
import { useOnlineStore } from '../../online/onlineStore';
import { listNames, waitingOn } from '../../online/seats';
import { Button } from '../Button';
import { SwapRows } from '../SwapRows';
import { theme } from '../theme';
import { VariantBadge } from '../VariantBadge';
import { OnlineAlert } from './OnlineAlert';

/** Swapping cards before the game. Everyone does it at once, each on their
 *  own screen, and play starts when the last of them is done. */
export function OnlineSwap() {
  const game = useOnlineStore((s) => s.game)!;
  const me = useOnlineStore((s) => s.me);
  const room = useOnlineStore((s) => s.room)!;
  const hosting = useOnlineStore((s) => s.hosting);
  const { swap, finishSwap, change } = useOnlineStore.getState();

  const player = game.players[me];
  const done = game.swapsComplete[me];
  const others = game.players.filter((p) => !game.swapsComplete[p.id]).map((p) => p.name);
  const longWait = useLongWait(`${others.join()} ${done}`);
  // The host needn't let one person who's wandered off hold up the rest.
  const stuck =
    hosting && done
      ? waitingOn(room, game).filter(({ seat }) => longWait || seat.status === 'away')
      : [];

  return (
    <View style={styles.screen}>
      <OnlineAlert />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.who}>{done ? 'Ready to play' : `${player.name}'s swap`}</Text>
        <VariantBadge config={game.ruleConfig} />
        <Text style={styles.hint}>
          {done
            ? 'The game starts once everyone has swapped.'
            : 'Tap a hand card and a face-up card to swap them. This is your only chance before play begins.'}
        </Text>
        <SwapRows player={player} onSwap={done ? undefined : swap} />
      </ScrollView>
      <View style={styles.footer}>
        {done ? (
          <>
            <Text style={styles.waiting}>Waiting for {listNames(others)}…</Text>
            {stuck.map(({ seat, index }) => (
              <Button
                key={index}
                title={`Let a bot play for ${seat.name}`}
                variant="ghost"
                onPress={() => change({ type: 'standIn', seat: index })}
              />
            ))}
          </>
        ) : (
          <Button title="Done" onPress={finishSwap} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.color.feltBg },
  content: { padding: theme.space.md, paddingBottom: theme.space.sm },
  who: {
    color: theme.color.accent,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 6,
  },
  hint: { color: theme.color.textMuted, fontSize: 13, textAlign: 'center', marginBottom: 4 },
  footer: {
    paddingHorizontal: theme.space.lg,
    paddingTop: theme.space.sm,
    paddingBottom: theme.space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  // As tall as the Done button it takes the place of.
  waiting: {
    color: theme.color.textOnDark,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    paddingVertical: 18,
  },
});
