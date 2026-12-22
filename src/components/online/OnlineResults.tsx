import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { MIN_PLAYERS } from '../../campaign/lastTable';
import { useOnlineStore } from '../../online/onlineStore';
import { useConfirm } from '../../table/useConfirm';
import { GameResults, ResultButton, ResultButtonRow } from '../GameResults';
import { theme } from '../theme';
import { OnlineAlert } from './OnlineAlert';

/** How an online game went. The host can deal the next one from here. */
export function OnlineResults({ onTable, onLeave }: { onTable: () => void; onLeave: () => void }) {
  const router = useRouter();
  const game = useOnlineStore((s) => s.game)!;
  const me = useOnlineStore((s) => s.me);
  const stats = useOnlineStore((s) => s.stats);
  const earned = useOnlineStore((s) => s.earnedThisGame);
  const room = useOnlineStore((s) => s.room)!;
  const hosting = useOnlineStore((s) => s.hosting);
  const change = useOnlineStore((s) => s.change);
  const close = useConfirm(onLeave);
  const hostName = room.seats.find((s) => s.kind === 'host')?.name ?? 'the host';

  return (
    <View style={styles.screen}>
      <OnlineAlert />
      <GameResults
        game={game}
        stats={stats}
        you={game.players[me]}
        earned={earned}
        onAchievements={() => router.push('/achievements')}
      >
        {hosting && room.seats.length >= MIN_PLAYERS && (
          <ResultButton primary title="Deal again" onPress={() => change({ type: 'deal' })} />
        )}
        {!hosting && <Text style={styles.waiting}>Waiting for {hostName} to deal again…</Text>}
        <ResultButtonRow>
          <ResultButton title={hosting ? 'Change the table' : 'See the table'} onPress={onTable} />
          {hosting ? (
            <ResultButton title={close.armed ? 'Tap again to close' : 'Close the table'} onPress={close.press} />
          ) : (
            <ResultButton title="Leave" onPress={onLeave} />
          )}
        </ResultButtonRow>
      </GameResults>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.color.feltBg },
  waiting: {
    color: theme.color.textOnDark,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    paddingVertical: 8,
  },
});
