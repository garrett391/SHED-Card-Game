import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Player } from '../engine/types';
import { PlayingCard } from './PlayingCard';
import { theme } from './theme';

/**
 * A player's cards before the game starts. Tap one in the hand and one
 * face-up, in either order, and they trade places. Give it a key per
 * player, so nobody inherits the card the last one had picked out.
 *
 * Sized so all three rows and the Done button fit a phone screen: the two
 * rows you trade between must be visible together. The face-down cards are
 * only a reminder, so they're drawn small.
 */
export function SwapRows({
  player,
  onSwap,
}: {
  player: Player;
  /** Omitted once they're done: the cards are only shown. */
  onSwap?: (handCardId: string, faceUpCardId: string) => void;
}) {
  // One side of a trade, waiting for the other.
  const [handId, setHandId] = useState<string | null>(null);
  const [faceUpId, setFaceUpId] = useState<string | null>(null);

  // Tapping the card already picked puts it back.
  const pick = (hand: string | null, faceUp: string | null) => {
    if (hand && faceUp) {
      onSwap?.(hand, faceUp);
      setHandId(null);
      setFaceUpId(null);
    } else {
      setHandId(hand);
      setFaceUpId(faceUp);
    }
  };

  return (
    <>
      <Text style={styles.section}>Face-up (mid-game)</Text>
      <View style={styles.row}>
        {player.faceUp.map((c) => (
          <PlayingCard
            key={c.id}
            card={c}
            selected={!!onSwap && faceUpId === c.id}
            onPress={onSwap && (() => pick(handId, faceUpId === c.id ? null : c.id))}
          />
        ))}
      </View>

      <Text style={styles.section}>Face-down (late game)</Text>
      <View style={styles.row}>
        {player.faceDown.map((c) => (
          <PlayingCard key={c.id} faceDown small />
        ))}
      </View>

      <Text style={styles.section}>{player.name}'s hand</Text>
      <View style={styles.row}>
        {player.hand.map((c) => (
          <PlayingCard
            key={c.id}
            card={c}
            selected={!!onSwap && handId === c.id}
            onPress={onSwap && (() => pick(handId === c.id ? null : c.id, faceUpId))}
          />
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    color: theme.color.textOnDark,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 2,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingTop: 16, // room for selected card lift
    paddingBottom: 4,
  },
});
