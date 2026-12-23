import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { playSfx } from '../src/audio/sfx';
import { Button } from '../src/components/Button';
import { OnlineLeaveButton } from '../src/components/LeaveButton';
import { OnlineLobby } from '../src/components/online/OnlineLobby';
import { OnlineResults } from '../src/components/online/OnlineResults';
import { OnlineStart } from '../src/components/online/OnlineStart';
import { OnlineSwap } from '../src/components/online/OnlineSwap';
import { OnlineTable } from '../src/components/online/OnlineTable';
import { theme } from '../src/components/theme';
import { useKeepAwake, useLongWait } from '../src/online/hooks';
import { useOnlineStore } from '../src/online/onlineStore';
import { parseCode } from '../src/online/protocol';
import { findSeat } from '../src/online/savedSeat';

/**
 * Everything about playing online, on one address: /online, or
 * /online?code=BKTR for a particular table, which is the link friends are
 * sent. Which screen it shows follows from what the table is doing, so
 * everyone at it moves on together, and a refresh comes back to wherever
 * the game has got to.
 */
export default function OnlineScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string }>();
  const linked = typeof params.code === 'string' ? parseCode(params.code) : null;
  const status = useOnlineStore((s) => s.status);
  const problem = useOnlineStore((s) => s.problem);
  const code = useOnlineStore((s) => s.code);
  const seated = useOnlineStore((s) => s.room !== null);
  useKeepAwake(status !== 'off');

  // Opened fresh, by a refresh or a link: if we have a seat to go back to,
  // go. A link to some other table is taken at its word.
  const [looking, setLooking] = useState(status === 'off');
  useEffect(() => {
    if (!looking) return;
    let here = true;
    findSeat().then((seat) => {
      if (!here) return;
      if (seat && !seat.left && (!linked || linked === seat.code)) {
        useOnlineStore.getState().resume(seat);
      }
      setLooking(false);
    });
    return () => {
      here = false;
    };
  }, []);

  // Once we're at a table its code goes in the address, so that a refresh
  // comes back here and the address can be passed on as it is.
  useEffect(() => {
    if (seated && code && code !== linked) router.setParams({ code });
  }, [seated, code]);
  // Once a table is no more, neither is its link.
  const forgetLink = () => router.setParams({ code: undefined });
  useEffect(() => {
    if (problem === 'closed' || problem === 'removed') forgetLink();
  }, [problem]);

  const leave = () => {
    useOnlineStore.getState().leave();
    router.dismissTo('/');
  };

  if (looking) return <Stack.Screen options={{ title: '' }} />;
  if (status === 'off') {
    return (
      <>
        <Header title="Play online" />
        <OnlineStart invitedTo={linked} onOtherTable={forgetLink} />
      </>
    );
  }
  return seated ? <AtTable onLeave={leave} /> : <OnTheWay onLeave={leave} />;
}

/** The title bar. During a game the back arrow gives way to a Leave button
 *  (the results have their own buttons), as at a table on this device. */
function Header({
  title,
  inGame = false,
  leave = false,
}: {
  title: string;
  inGame?: boolean;
  leave?: boolean;
}) {
  return (
    <Stack.Screen
      options={{
        title,
        headerBackVisible: !inGame,
        headerLeft: inGame ? () => (leave ? <OnlineLeaveButton /> : null) : undefined,
      }}
    />
  );
}

function OnTheWay({ onLeave }: { onLeave: () => void }) {
  const status = useOnlineStore((s) => s.status);
  const code = useOnlineStore((s) => s.code);
  const hosting = useOnlineStore((s) => s.hosting);
  const slow = useLongWait(`${code}`, 6000);
  const lost = status === 'lost';
  return (
    <View style={styles.onTheWay}>
      <Header title="Play online" />
      <ActivityIndicator color={theme.color.accent} />
      <Text style={styles.text}>
        {hosting
          ? 'Setting up your table…'
          : lost
          ? `Table ${code} isn't answering. The host's page may be closed, or their phone locked. Still trying…`
          : slow
          ? `No answer from table ${code} yet. Check the code, and that the host has the page on screen. Still trying…`
          : `Looking for table ${code}…`}
      </Text>
      <Button
        title={lost ? 'Leave the table' : 'Cancel'}
        variant="ghost"
        onPress={lost ? onLeave : () => useOnlineStore.getState().leave()}
      />
    </View>
  );
}

function AtTable({ onLeave }: { onLeave: () => void }) {
  const phase = useOnlineStore((s) => s.game?.phase);
  const deal = useOnlineStore((s) => s.deal);
  // Games are known by their number at this table.
  // The one we've been watching: its last play is left up for a moment
  // before the results. Coming back to a game that's over skips that.
  const [watched, setWatched] = useState(0);
  if (phase === 'playing' && watched !== deal) setWatched(deal);
  const [playedOut, setPlayedOut] = useState(0);
  // The one whose results we've turned away from, to look at the table.
  const [putAway, setPutAway] = useState(0);

  useEffect(() => {
    if (phase === 'swap') playSfx('shuffle');
  }, [phase, deal]);

  if (phase === 'swap') {
    return (
      <>
        <Header title="Swap cards" inGame leave />
        <OnlineSwap key={deal} />
      </>
    );
  }
  if (phase === 'playing' || (phase === 'gameOver' && watched === deal && playedOut !== deal)) {
    return (
      <>
        <Header title="Shed" inGame leave />
        <OnlineTable key={deal} onFinished={() => setPlayedOut(deal)} />
      </>
    );
  }
  if (phase === 'gameOver' && putAway !== deal) {
    return (
      <>
        <Header title="Game over" inGame />
        <OnlineResults onTable={() => setPutAway(deal)} onLeave={onLeave} />
      </>
    );
  }
  return (
    <>
      <Header title="Online table" />
      <OnlineLobby onLeave={onLeave} />
    </>
  );
}

const styles = StyleSheet.create({
  onTheWay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    padding: 32,
  },
  text: {
    color: theme.color.textOnDark,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 340,
  },
});
