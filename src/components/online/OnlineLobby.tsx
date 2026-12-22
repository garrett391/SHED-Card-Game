import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { MIN_PLAYERS } from '../../campaign/lastTable';
import { PRESET_ORDER, RULE_PRESETS } from '../../campaign/presets';
import { canShare, inviteLink, sendInvite } from '../../online/invite';
import { useOnlineStore } from '../../online/onlineStore';
import { Room, RoomSeat } from '../../online/protocol';
import { absence } from '../../online/seats';
import { useCampaignStore } from '../../store/campaignStore';
import { useAutoClear } from '../../table/useAutoClear';
import { useConfirm } from '../../table/useConfirm';
import { Button } from '../Button';
import { NameInput } from '../NameInput';
import { SeatedTable } from '../SeatedTable';
import { Sheet } from '../Sheet';
import { TableCard } from '../TableCard';
import { TablePicker } from '../TablePicker';
import { theme } from '../theme';
import { OnlineAlert } from './OnlineAlert';

/**
 * An online table between games: its code, its rules, and who's sitting
 * round it. The host sets it up and deals; everyone else can rename
 * themselves, pass the code on, and wait.
 */
export function OnlineLobby({ onLeave }: { onLeave: () => void }) {
  const room = useOnlineStore((s) => s.room)!;
  const code = useOnlineStore((s) => s.code)!;
  const hosting = useOnlineStore((s) => s.hosting);
  const reachable = useOnlineStore((s) => s.reachable);
  const change = useOnlineStore((s) => s.change);
  const rename = useOnlineStore((s) => s.rename);
  const completed = useCampaignStore((s) => s.completed);
  const [picking, setPicking] = useState(false);
  // Whose seat is being changed, by the name on it: people come and go
  // meanwhile, and names are unique at a table.
  const [editing, setEditing] = useState<string | null>(null);
  const close = useConfirm(onLeave);

  const { seats, you, playing } = room;
  // Seen from your own seat, whichever it is.
  const around = seats.map((_, i) => seats[(you + i) % seats.length]);
  const edited = seats.find((s) => s.name === editing);
  const rules = RULE_PRESETS[room.tableId] ?? RULE_PRESETS[PRESET_ORDER[0]];
  const enough = seats.length >= MIN_PLAYERS;
  const hostName = seats.find((s) => s.kind === 'host')?.name ?? 'the host';

  return (
    <View style={styles.screen}>
      <OnlineAlert />
      <ScrollView contentContainerStyle={styles.container}>
        <CodeCard code={code} urgent={hosting && !enough} />
        {hosting && !reachable && (
          <Text style={styles.warning} accessibilityLiveRegion="polite">
            Nobody new can reach the table right now. Check your connection; it keeps trying.
          </Text>
        )}
        <TableCard rules={rules} onChange={hosting && !playing ? () => setPicking(true) : undefined} />

        <SeatedTable
          seats={around.map((s) => ({
            name: s.name,
            isBot: s.kind === 'bot',
            you: s === seats[you],
            youLabel: s === seats[you],
            note: seatNote(s, room),
            faded: s.status !== 'here',
            onPress:
              !playing && (hosting || s === seats[you]) ? () => setEditing(s.name) : undefined,
          }))}
          otherHeight={350}
          // Only the host can do anything with an empty seat.
          showEmpty={hosting}
          onAdd={hosting && !playing ? () => change({ type: 'addBot' }) : undefined}
        />
        <Text style={styles.hint}>
          {hosting
            ? 'Tap an empty seat to add a bot, or anyone to change them.'
            : 'Tap your seat to change your name.'}
        </Text>
        <Button
          title={!hosting ? 'Leave the table' : close.armed ? 'Tap again to close it' : 'Close the table'}
          variant="ghost"
          compact
          style={styles.leave}
          onPress={hosting ? close.press : onLeave}
        />
      </ScrollView>

      <View style={styles.footer}>
        {hosting && !playing ? (
          <>
            {!enough && <Text style={styles.waiting}>Share the code, or add a bot to play.</Text>}
            <Button title="Deal cards" disabled={!enough} onPress={() => change({ type: 'deal' })} />
          </>
        ) : (
          <Text style={styles.waiting}>
            {playing
              ? "There's a game going on. You're in the next one."
              : `Waiting for ${hostName} to deal…`}
          </Text>
        )}
      </View>

      <TablePicker
        visible={picking}
        selected={room.tableId}
        completed={completed}
        onPick={(tableId) => {
          setPicking(false);
          change({ type: 'rules', tableId });
        }}
        onClose={() => setPicking(false)}
      />
      <Sheet
        form
        visible={!!edited}
        title={!edited ? '' : edited === seats[you] ? 'Your name' : edited.kind === 'bot' ? 'Bot' : 'Guest'}
        onClose={() => setEditing(null)}
      >
        {edited && (
          <SeatEditor
            seat={edited}
            mine={edited === seats[you]}
            onDone={(name) => {
              setEditing(null);
              if (name === edited.name) return;
              if (edited === seats[you]) rename(name);
              else change({ type: 'renameBot', seat: seats.indexOf(edited), name });
            }}
            onRemove={() => {
              setEditing(null);
              change({ type: 'remove', seat: seats.indexOf(edited) });
            }}
          />
        )}
      </Sheet>
    </View>
  );
}

function seatNote(seat: RoomSeat, room: Room): string | undefined {
  const waiting = room.playing && seat.player === null ? 'next game' : undefined;
  return absence(seat) ?? waiting ?? (seat.kind === 'host' ? 'host' : undefined);
}

/** `urgent`: passing the code on is the next thing to do. */
function CodeCard({ code, urgent }: { code: string; urgent: boolean }) {
  // What came of the last tap: sent, or here's the link to copy by hand.
  const [sent, setSent] = useState<'sent' | 'refused' | null>(null);
  useAutoClear(sent === 'sent', () => setSent(null), 2000);
  const share = canShare();
  return (
    <View style={styles.codeCard}>
      <View style={styles.codeRow}>
        <View>
          <Text style={styles.codeLabel}>Table code</Text>
          <Text style={styles.code} selectable>{code}</Text>
        </View>
        <Button
          title={share ? 'Share link' : sent === 'sent' ? 'Copied' : 'Copy link'}
          compact
          variant={urgent ? 'primary' : 'ghost'}
          onPress={async () => setSent((await sendInvite(code)) ? 'sent' : 'refused')}
        />
      </View>
      {sent === 'refused' && <Text style={styles.link} selectable>{inviteLink(code)}</Text>}
    </View>
  );
}

function SeatEditor({
  seat,
  mine,
  onDone,
  onRemove,
}: {
  seat: RoomSeat;
  mine: boolean;
  onDone: (name: string) => void;
  onRemove: () => void;
}) {
  const [name, setName] = useState(seat.name);
  return (
    <>
      {mine || seat.kind === 'bot' ? (
        <NameInput value={name} onChange={setName} onDone={() => onDone(name)} />
      ) : (
        <Text style={styles.guest}>{seat.name}</Text>
      )}
      <View style={styles.sheetActions}>
        {!mine && (
          <Button title="Remove" variant="ghost" onPress={onRemove} style={styles.sheetAction} />
        )}
        <Button title="Done" onPress={() => onDone(name)} style={styles.sheetAction} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.color.feltBg },
  container: { padding: theme.space.lg, paddingTop: 12, paddingBottom: theme.space.sm },
  codeCard: { width: '100%', maxWidth: 440, alignSelf: 'center', marginBottom: 10, gap: 6 },
  codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  codeLabel: {
    color: theme.color.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  // A plain face: this gets read out across a room.
  code: {
    color: theme.color.textOnDark,
    fontSize: 34,
    lineHeight: 42,
    fontWeight: '900',
    letterSpacing: 6,
  },
  link: { color: theme.color.textOnDark, fontSize: 13 },
  warning: { color: '#f0a58c', fontSize: 13, lineHeight: 18, marginBottom: 10 },
  hint: { color: theme.color.textMuted, fontSize: 13, textAlign: 'center', marginTop: 6 },
  leave: { alignSelf: 'center', marginTop: 12 },
  footer: {
    paddingHorizontal: theme.space.lg,
    paddingTop: theme.space.sm,
    paddingBottom: theme.space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.14)',
    backgroundColor: theme.color.feltBg,
  },
  waiting: {
    color: theme.color.textOnDark,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    paddingVertical: 8,
  },
  guest: { color: theme.color.textOnDark, fontSize: 18, fontWeight: '700' },
  sheetActions: { flexDirection: 'row', gap: 10 },
  sheetAction: { flex: 1 },
});
