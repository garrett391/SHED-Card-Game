import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Swords } from 'lucide-react-native';
import { Button } from '../src/components/Button';
import { NameInput } from '../src/components/NameInput';
import { SeatedTable } from '../src/components/SeatedTable';
import { Sheet } from '../src/components/Sheet';
import { TableCard } from '../src/components/TableCard';
import { TablePicker } from '../src/components/TablePicker';
import { theme } from '../src/components/theme';
import { useGameStore } from '../src/store/gameStore';
import { PlayerConfig } from '../src/engine/types';
import { RULE_PRESETS, PRESET_ORDER, SIDE_TABLES } from '../src/campaign/presets';
import { isUnlocked, useCampaignStore } from '../src/store/campaignStore';
import { characterByName } from '../src/campaign/characters';
import { castFor, nextBotName, withSeatRules } from '../src/campaign/lineup';
import { playSfx } from '../src/audio/sfx';
import { DEFAULT_PLAYER_NAME, useProfileStore } from '../src/store/profileStore';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  restoreTable,
  toSavedTable,
} from '../src/campaign/lastTable';

const DEFAULT_NAMES = ['Player 1', 'Jake', 'Erich', 'Bauer', 'Cousin', 'Elder'];

// ─── Setup screen ───────────────────────────────────────────────────────────────

export default function SetupScreen() {
  const router = useRouter();
  const startGame = useGameStore((s) => s.startGame);
  // The name you last played under, remembered on this device.
  const savedName = useProfileStore((s) => s.playerName);
  const setPlayerName = useProfileStore((s) => s.setPlayerName);

  const completed = useCampaignStore((s) => s.completed);
  // Preselect a variant when arriving from the campaign map. Guarded by the
  // unlock check so a stale/hand-typed param can't bypass the ladder.
  // When set, the screen is in CAMPAIGN mode: variant and roster are fixed
  // (you face the node's host at the node's table — no editing the story).
  const { preset: presetParam } = useLocalSearchParams<{ preset?: string }>();
  const campaignPreset =
    presetParam && RULE_PRESETS[presetParam] && isUnlocked(completed, presetParam)
      ? presetParam
      : null;
  // Free play opens on the table you last dealt (variant and seats), if
  // there is one; the campaign always seats the node's own cast.
  const [lastTable] = useState(() =>
    campaignPreset ? null : restoreTable(useProfileStore.getState().lastTable, completed),
  );
  const [selectedMode, setSelectedMode] = useState<string>(
    () => campaignPreset ?? lastTable?.modeId ?? 'jake-classic',
  );
  // The table picker (free play): a sheet over the screen, opened from the
  // table card's "Change".
  const [modeExpanded, setModeExpanded] = useState(false);
  // The seat being edited (its place in the lineup), or null.
  const [editing, setEditing] = useState<number | null>(null);
  // Campaign nodes seed their named hosts as the bot lineup (the Chaos
  // Twins are a two-bot table), each with their own play style. Free play
  // keeps the generic default. The lineup stays fully editable either way.
  const [players, setPlayers] = useState<PlayerConfig[]>(() => {
    const cast = campaignPreset ? castFor(campaignPreset) : [];
    if (cast.length > 0) return [{ name: savedName, isBot: false }, ...cast];
    if (lastTable) return lastTable.players;
    return [
      { name: savedName, isBot: false },
      { name: 'Bot 1', isBot: true },
      { name: 'Bot 2', isBot: true },
    ];
  });

  // Opened before the profile had loaded from the device (a refresh on
  // this screen): bring the last table in when it arrives.
  useEffect(() => {
    if (campaignPreset || useProfileStore.persist.hasHydrated()) return;
    return useProfileStore.persist.onFinishHydration((profile) => {
      const table = restoreTable(profile.lastTable, useCampaignStore.getState().completed);
      if (!table) return;
      setSelectedMode(table.modeId);
      setPlayers(table.players);
    });
  }, [campaignPreset]);

  // The profile loads from storage asynchronously, so on a cold start the
  // first render may still see the default. Once the saved name arrives,
  // fill it in, unless the seat was already renamed by hand.
  useEffect(() => {
    if (savedName === DEFAULT_PLAYER_NAME) return;
    setPlayers((ps) =>
      ps.map((p, i) =>
        i === 0 && !p.isBot && p.name === DEFAULT_PLAYER_NAME ? { ...p, name: savedName } : p,
      ),
    );
  }, [savedName]);

  const setName = (idx: number, name: string) =>
    setPlayers((ps) => ps.map((p, i) => (i === idx ? { ...p, name } : p)));

  const toggleBot = (idx: number) =>
    setPlayers((ps) =>
      ps.map((p, i) =>
        i === idx
          ? {
              ...p,
              isBot: !p.isBot,
              name: !p.isBot
                ? nextBotName(ps)
                : idx === 0
                ? savedName
                : DEFAULT_NAMES[idx] ?? `Player ${idx + 1}`,
            }
          : p,
      ),
    );

  const addPlayer = () => {
    if (players.length >= MAX_PLAYERS) return;
    setPlayers([...players, { name: nextBotName(players), isBot: true }]);
  };

  const removePlayer = (idx: number) => {
    if (players.length <= MIN_PLAYERS) return;
    setPlayers(players.filter((_, i) => i !== idx));
    setEditing(null);
  };

  /** Seat the table's cast when a seat-rules table is picked (the Outlaw
   *  Pass, the Council): the rules ride on the characters. Keeps as many
   *  humans as fit beside them. */
  const pickMode = (id: string) => {
    setSelectedMode(id);
    setModeExpanded(false);
    if (!RULE_PRESETS[id].seatRules) return;
    const cast = castFor(id);
    setPlayers((ps) => [
      ...ps.filter((p) => !p.isBot).slice(0, MAX_PLAYERS - cast.length),
      ...cast,
    ]);
  };

  const start = () => {
    const preset = RULE_PRESETS[selectedMode] ?? RULE_PRESETS['jake-classic'];
    playSfx('shuffle'); // the deal — fired on the tap itself
    // Remember the first human's name for next time; a blank name falls
    // back to the saved one rather than dealing in a nameless player.
    const named = players.map((p, i) =>
      !p.isBot && !p.name.trim() ? { ...p, name: i === 0 ? savedName : `Player ${i + 1}` } : p,
    );
    const lineup = withSeatRules(named, preset);
    const firstHuman = lineup.find((p) => !p.isBot);
    if (firstHuman) setPlayerName(firstHuman.name);
    // Free play remembers this table for next time (names as dealt).
    if (!campaignPreset) {
      useProfileStore.getState().setLastTable(toSavedTable(preset.id, lineup));
    }
    // campaignPreset threads through to game-over, which uses it to offer
    // "Continue campaign" / "Try again" instead of the free-play actions.
    startGame(lineup, preset, campaignPreset);
    router.replace('/swap');
  };

  const selectedPreset =
    RULE_PRESETS[selectedMode] ?? RULE_PRESETS['jake-classic'];

  const humans = players.filter((p) => !p.isBot).length;
  const tableNumber = campaignPreset ? PRESET_ORDER.indexOf(campaignPreset) + 1 : 0;
  const edited = editing !== null ? players[editing] : undefined;

  return (
    <View style={styles.screen}>
      {/* "Free play" names the screen. In the campaign the banner below
          says where you are, so the header stays empty. */}
      <Stack.Screen options={{ title: campaignPreset ? '' : 'Free play' }} />
      <ScrollView contentContainerStyle={styles.container}>
        {/* ── The table: a fixed banner in the campaign, a picker in free play ── */}
        {campaignPreset ? (
          <View style={styles.tableCard}>
            <View style={styles.campaignLabelRow}>
              <Swords size={13} color={theme.color.accent} strokeWidth={2.25} />
              <Text style={styles.campaignLabel}>
                {SIDE_TABLES[campaignPreset]
                  ? 'ANOTHER WORLD'
                  : `CAMPAIGN · TABLE ${tableNumber} OF ${PRESET_ORDER.length}`}
              </Text>
            </View>
            <Text style={styles.tableName}>{selectedPreset.name}</Text>
            <Text style={styles.tableDesc}>{selectedPreset.description}</Text>
          </View>
        ) : (
          <TableCard rules={selectedPreset} onChange={() => setModeExpanded(true)} />
        )}

        {/* ── The table from above, everyone in their seat ─────────────── */}
        <SeatedTable
          seats={players.map((p, i) => {
            // Hosts are canon in the campaign; your own seat is yours to name.
            const canEdit = !campaignPreset || !p.isBot;
            // At the Council each host brings the rules of their own table,
            // so their seat says which. Elsewhere a name is enough.
            const home =
              campaignPreset && selectedPreset.seatRules && p.isBot
                ? characterByName(p.name)?.homeTable
                : undefined;
            return {
              name: p.name,
              isBot: p.isBot,
              you: i === 0 && !p.isBot,
              youLabel: !p.isBot && humans === 1,
              note: home ? RULE_PRESETS[home]?.name : null,
              onPress: canEdit ? () => setEditing(i) : undefined,
            };
          })}
          // The campaign banner is taller than free play's table card.
          otherHeight={campaignPreset ? 330 : 290}
          // Free play always shows all six places, the empty ones as plus
          // signs. The campaign's company is what it is.
          showEmpty={!campaignPreset}
          onAdd={addPlayer}
        />

        <Text style={styles.hint}>
          {campaignPreset
            ? 'Tap your seat to change your name.'
            : 'Tap a seat to change who sits there.'}
        </Text>
      </ScrollView>

      {/* Docked under the table, so dealing never needs a scroll. */}
      <View style={styles.footer}>
        <Button title="Deal cards" onPress={start} />
      </View>

      <TablePicker
        visible={modeExpanded}
        selected={selectedMode}
        completed={completed}
        onPick={pickMode}
        onClose={() => setModeExpanded(false)}
      />

      {/* ── Seat editor ──────────────────────────────────────────────── */}
      <Sheet
        form
        visible={!!edited}
        title={campaignPreset ? 'Your name' : `Seat ${(editing ?? 0) + 1}`}
        onClose={() => setEditing(null)}
      >
        {edited && editing !== null && (
          <>
            <NameInput
              value={edited.name}
              onChange={(t) => setName(editing, t)}
              onDone={() => setEditing(null)}
            />
            {!campaignPreset && (
              <View style={styles.segment}>
                {[false, true].map((bot) => {
                  const on = edited.isBot === bot;
                  return (
                    <Pressable
                      key={String(bot)}
                      onPress={on ? undefined : () => toggleBot(editing)}
                      style={[styles.segmentHalf, on && styles.segmentHalfOn]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                    >
                      <Text style={[styles.segmentText, on && styles.segmentTextOn]}>
                        {bot ? 'Bot' : 'Human'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
            <View style={styles.sheetActions}>
              {!campaignPreset && players.length > MIN_PLAYERS && (
                <Button
                  title="Remove"
                  variant="ghost"
                  onPress={() => removePlayer(editing)}
                  style={styles.sheetAction}
                />
              )}
              <Button title="Done" onPress={() => setEditing(null)} style={styles.sheetAction} />
            </View>
          </>
        )}
      </Sheet>
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { padding: theme.space.lg, paddingBottom: theme.space.sm },

  // Docked action bar.
  footer: {
    paddingHorizontal: theme.space.lg,
    paddingTop: theme.space.sm,
    paddingBottom: theme.space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.14)',
    backgroundColor: theme.color.feltBg,
  },

  // The campaign's banner. Free play has a TableCard there instead.
  tableCard: {
    backgroundColor: theme.color.feltBgDark,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(244,196,48,0.5)',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 3,
  },
  tableName: { color: theme.color.textOnDark, fontFamily: theme.font.western, fontSize: 22 },
  tableDesc: { color: '#c9d2ce', fontSize: 13, lineHeight: 18 },
  campaignLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  campaignLabel: {
    color: theme.color.accent,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
  },

  hint: { color: theme.color.textMuted, fontSize: 13, textAlign: 'center', marginTop: 6 },

  // The seat editor.
  sheetActions: { flexDirection: 'row', gap: 10 },
  sheetAction: { flex: 1 },
  segment: {
    flexDirection: 'row',
    backgroundColor: theme.color.feltBgDark,
    borderRadius: theme.radius.md,
    padding: 4,
  },
  segmentHalf: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentHalfOn: { backgroundColor: theme.color.accent },
  segmentText: { color: '#c9d2ce', fontSize: 15, fontWeight: '600' },
  segmentTextOn: { color: '#1a1a1a', fontWeight: '800' },
});
