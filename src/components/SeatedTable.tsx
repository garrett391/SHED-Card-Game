import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Bot, Plus } from 'lucide-react-native';
import { characterByName } from '../campaign/characters';
import { MAX_PLAYERS } from '../campaign/lastTable';
import { emptySeats, SeatSlot, seatsFor } from '../table/seatLayout';
import { theme } from './theme';

export interface TableSeat {
  name: string;
  isBot: boolean;
  /** Your own seat: drawn larger, ringed in gold. */
  you?: boolean;
  /** Say "(you)" after the name. */
  youLabel?: boolean;
  /** A line under the name: whose rules they play by, or that they're away. */
  note?: string | null;
  /** They aren't there right now. */
  faded?: boolean;
  /** Omitted for seats that can't be changed. */
  onPress?: () => void;
}

/**
 * A table from above, before the cards are dealt, with everyone in their
 * seat. Campaign characters show their portrait. They're matched by name,
 * so renaming a bot reverts it to a plain one (and typing an exact
 * character name summons them).
 */
export function SeatedTable({
  seats,
  otherHeight,
  showEmpty,
  onAdd,
}: {
  /** In turn order, starting with the one at the bottom. */
  seats: readonly TableSeat[];
  /** Everything else on the screen. The table shrinks to leave room for it
   *  on a short one (a phone browser with its bars showing), so your own
   *  seat isn't left under the button. */
  otherHeight: number;
  /** Show the places nobody's sitting in, and how many are left. */
  showEmpty: boolean;
  /** Tapping an empty place. Without it they're only drawn. */
  onAdd?: () => void;
}) {
  const { height: windowH } = useWindowDimensions();
  // Five or six need the table's full length for two seats down each side,
  // and so do the empty places; fewer can sit round a shorter one.
  const bothSides = showEmpty || seats.length >= 5;
  const minH = bothSides ? TABLE_MIN_H : TABLE_MIN_H_FEW;
  const tableH = Math.max(minH, Math.min(TABLE_H, windowH - otherHeight));
  const place = slotStyles(tableH, bothSides);
  const slots = seatsFor(seats.length);
  const room = MAX_PLAYERS - seats.length;
  return (
    <View style={[styles.table, { height: tableH }]}>
      <View style={styles.oval} />
      <View style={styles.centre} pointerEvents="none">
        <Text style={styles.centreCount}>{seats.length}</Text>
        <Text style={styles.centreLabel}>at the table</Text>
        {showEmpty && (
          <Text style={styles.centreNote}>
            {room === 0 ? 'Full table' : `room for ${room} more`}
          </Text>
        )}
      </View>

      {seats.map((s, i) => (
        <Seat key={i} seat={s} position={place[slots[i]]} />
      ))}
      {showEmpty &&
        emptySeats(seats.length).map((slot) => (
          <Pressable
            key={slot}
            onPress={onAdd}
            disabled={!onAdd}
            style={({ pressed }) => [styles.seat, place[slot], pressed && styles.pressed]}
            accessibilityRole={onAdd ? 'button' : undefined}
            accessibilityLabel={onAdd ? 'Empty seat. Tap to add a player.' : 'Empty seat'}
          >
            <View style={[styles.avatar, styles.avatarEmpty]}>
              {onAdd && <Plus size={24} color={theme.color.textMuted} strokeWidth={2.25} />}
            </View>
            <Text style={styles.emptyLabel}>Empty</Text>
          </Pressable>
        ))}
    </View>
  );
}

function Seat({ seat, position }: { seat: TableSeat; position: object }) {
  const { name, isBot, you, youLabel, note, faded, onPress } = seat;
  const character = isBot ? characterByName(name) : null;
  const size = you ? 72 : 64;
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.seat, position, faded && styles.faded, pressed && styles.pressed]}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${name || 'Player'}, ${isBot ? 'bot' : 'human'}${note ? `, ${note}` : ''}${
        onPress ? '. Tap to change.' : ''
      }`}
    >
      {character?.portrait ? (
        <Image source={character.portrait} style={[styles.avatar, round, styles.avatarHost]} />
      ) : (
        <View
          style={[
            styles.avatar,
            round,
            isBot ? styles.avatarBot : styles.avatarHuman,
            you && styles.avatarYou,
          ]}
        >
          {character ? (
            <Text style={styles.avatarEmoji}>{character.emoji}</Text>
          ) : isBot ? (
            <Bot size={28} color="#f1e3c2" strokeWidth={2} />
          ) : (
            <Text style={styles.avatarInitial}>
              {(name.trim().charAt(0) || '?').toUpperCase()}
            </Text>
          )}
        </View>
      )}
      <Text style={styles.name} numberOfLines={2}>
        {name || 'Player'}
        {youLabel && <Text style={styles.youLabel}> (you)</Text>}
      </Text>
      {note && <Text style={styles.note} numberOfLines={1}>{note}</Text>}
    </Pressable>
  );
}

/** The table area: seats sit round an oval, anchored by their top edge. */
const TABLE_H = 520;
/** As small as it goes before the side seats would run into each other. */
const TABLE_MIN_H = 420;
/** With four or fewer there's one seat a side, so it can go shorter. */
const TABLE_MIN_H_FEW = 360;
/** The oval sits below the top seat and above yours. */
const OVAL_TOP = 104;
const OVAL_BOTTOM = 110;
const SEAT_W = 100;

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  table: {
    height: TABLE_H,
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    marginTop: 18,
  },
  oval: {
    position: 'absolute',
    top: OVAL_TOP,
    bottom: OVAL_BOTTOM,
    left: '25%',
    right: '25%',
    borderRadius: 999,
    backgroundColor: '#17604a',
    borderWidth: 12,
    borderColor: '#5a3a1c',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  centre: {
    position: 'absolute',
    top: OVAL_TOP,
    bottom: OVAL_BOTTOM,
    left: '31%',
    right: '31%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  centreCount: {
    color: theme.color.textOnDark,
    fontFamily: theme.font.western,
    fontSize: 34,
    lineHeight: 40,
  },
  centreLabel: { color: '#d5e0db', fontSize: 13, fontWeight: '600' },
  centreNote: {
    color: '#b9c6c0',
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 4,
  },

  seat: { position: 'absolute', width: SEAT_W, alignItems: 'center', gap: 4 },
  faded: { opacity: 0.55 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarHost: { borderWidth: 2, borderColor: '#7a4a24' },
  avatarBot: { backgroundColor: '#7a4a24' },
  avatarHuman: { backgroundColor: theme.color.secondary },
  avatarYou: { borderWidth: 3, borderColor: theme.color.accent },
  avatarEmpty: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#5f8576',
    backgroundColor: 'rgba(10,42,32,0.6)',
  },
  avatarEmoji: { fontSize: 28 },
  avatarInitial: { color: '#f1e3c2', fontSize: 26, fontWeight: '800' },
  name: {
    color: theme.color.textOnDark,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 15,
  },
  youLabel: { color: theme.color.textMuted, fontWeight: '500' },
  note: { color: '#c9d2ce', fontSize: 11, lineHeight: 14, textAlign: 'center' },
  emptyLabel: { color: theme.color.textMuted, fontSize: 13, fontWeight: '600' },
});

/**
 * Where each place sits in a table area `tableH` tall (seats anchor by
 * their top). With one seat a side it sits beside the oval's middle;
 * with two (`bothSides`) they start higher and keep a full seat's height
 * apart, so a two-line name and a note never run into the seat below.
 */
function slotStyles(tableH: number, bothSides: boolean): Record<SeatSlot, object> {
  const ovalH = tableH - OVAL_TOP - OVAL_BOTTOM;
  const upper = bothSides ? OVAL_TOP - 30 : OVAL_TOP + ovalH * 0.1;
  const lower = upper + Math.max(124, ovalH * 0.56);
  return {
    top: { top: 0, left: '50%', marginLeft: -SEAT_W / 2 },
    // Nudged out past the screen's padding so names clear the table's rim.
    upperLeft: { top: upper, left: -10 },
    lowerLeft: { top: lower, left: -10 },
    upperRight: { top: upper, right: -10 },
    lowerRight: { top: lower, right: -10 },
    bottom: { bottom: 0, left: '50%', marginLeft: -SEAT_W / 2 },
  };
}
