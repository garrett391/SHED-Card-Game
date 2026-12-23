import { Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useEffect, useState } from 'react';
import { useFonts } from 'expo-font';
import {
  ChevronLeft,
  ChevronRight,
  Gauge,
  Image as ImageIcon,
  LogOut,
  Pause,
  Play,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';
import { Rye_400Regular } from '@expo-google-fonts/rye';
import { theme } from '../src/components/theme';
import { useRadioStore, STATIONS } from '../src/store/radioStore';
import { preloadSfx, setSfxMuted } from '../src/audio/sfx';
import { useProfileStore } from '../src/store/profileStore';
import { useCampaignStore } from '../src/store/campaignStore';
import { FOLLOW_CAMPAIGN, homeScene, unlockedScenes } from '../src/campaign/homeScenes';
import { useOnlineStore } from '../src/online/onlineStore';
import { useConfirm } from '../src/table/useConfirm';
import { LeaveButton } from '../src/components/LeaveButton';

// ---------------------------------------------------------------------------
// SettingsButton  (lives in the header of every screen)
// ---------------------------------------------------------------------------
//
// A cog that opens the settings sheet. A small ♪ on it shows the radio is on.
// ---------------------------------------------------------------------------

function SettingsButton() {
  const isPlaying = useRadioStore((s) => s.isPlaying);
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.headerRow}>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={12}
        style={styles.toggleBtn}
        accessibilityLabel="Open settings"
        accessibilityRole="button"
      >
        <Settings size={22} color={theme.color.textOnDark} strokeWidth={2} />
        {/* Tiny now-playing dot keeps radio state glanceable without a
            second sound button in the header. */}
        {isPlaying && <Text style={styles.nowPlayingNote}>♪</Text>}
      </Pressable>
      <SettingsSheet visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// SettingsSheet  (the popout: game settings, the radio, and the way out
// of a table)
// ---------------------------------------------------------------------------

interface SettingsSheetProps {
  visible: boolean;
  onClose: () => void;
}

function SettingsSheet({ visible, onClose }: SettingsSheetProps) {
  const isPlaying = useRadioStore((s) => s.isPlaying);
  const isLoading = useRadioStore((s) => s.isLoading);
  const currentIndex = useRadioStore((s) => s.stationIndex);
  const loadError = useRadioStore((s) => s.loadError);
  const onToggle = useRadioStore((s) => s.toggle);
  const setStation = useRadioStore((s) => s.setStation);
  const onSelect = (i: number) => setStation(i);

  // Both saved on the device (profileStore). The root layout passes the
  // mute on to sfx.ts.
  const sfxMuted = useProfileStore((s) => s.sfxMuted);
  const saveSfxMuted = useProfileStore((s) => s.setSfxMuted);
  const gameSpeed = useProfileStore((s) => s.gameSpeed);
  const setGameSpeed = useProfileStore((s) => s.setGameSpeed);

  // The Home scene: follow the campaign, or pin one you've unlocked.
  const completed = useCampaignStore((s) => s.completed);
  const pinnedScene = useProfileStore((s) => s.homeScene);
  const setHomeScene = useProfileStore((s) => s.setHomeScene);
  const sceneChoices = [FOLLOW_CAMPAIGN, ...unlockedScenes(completed).map((s) => s.id)];
  const sceneNow = sceneChoices.includes(pinnedScene) ? pinnedScene : FOLLOW_CAMPAIGN;
  const following = sceneNow === FOLLOW_CAMPAIGN;

  // At the table there's no back arrow, so this is the way out. The game
  // is saved as it goes; Home offers to resume it.
  const router = useRouter();
  const pathname = usePathname();
  const atTable = pathname === '/game' || pathname === '/swap';
  // At an online table it's a real goodbye: a bot plays on with your cards,
  // or if it's your table, the game ends for everybody. That one asks twice.
  const atOnlineTable = useOnlineStore((s) => s.status !== 'off') && pathname === '/online';
  const hosting = useOnlineStore((s) => s.hosting);
  const inGame = useOnlineStore((s) => !!s.room?.playing && s.room.seats[s.room.you].player !== null);
  const goHome = () => {
    onClose();
    router.dismissTo('/');
  };
  const leaveOnline = () => {
    useOnlineStore.getState().leave();
    goHome();
  };
  const closeTable = useConfirm(leaveOnline);

  // Never taller than the screen: the settings scroll, and the way out of
  // the table stays pinned underneath them.
  const { height: screenHeight } = useWindowDimensions();
  const station = STATIONS[currentIndex];
  const sceneAt = sceneChoices.indexOf(sceneNow);
  const stepScene = (by: number) =>
    setHomeScene(sceneChoices[(sceneAt + by + sceneChoices.length) % sceneChoices.length]);
  const sceneName = following ? 'Follows the campaign' : homeScene(completed, sceneNow).name;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      {/* Tapping outside the card closes it. */}
      <Pressable style={styles.backdrop} onPress={onClose}>
        {/* Inner Pressable swallows taps so they don't hit the backdrop. */}
        <Pressable style={[styles.card, { maxHeight: screenHeight - 110 }]} onPress={() => {}}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Settings</Text>
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close settings"
            >
              <X size={20} color={theme.color.textMuted} strokeWidth={2.25} />
            </Pressable>
          </View>

          <ScrollView style={styles.body} bounces={false}>
            {/* ── Game: one row a setting, its control on the right ──── */}
            <Text style={styles.sectionLabel}>Game</Text>

            <Pressable
              onPress={() => saveSfxMuted(!sfxMuted)}
              style={styles.row}
              accessibilityRole="switch"
              aria-checked={!sfxMuted}
              accessibilityLabel="Game sound effects"
            >
              <View style={styles.rowIcon}>
                {sfxMuted ? (
                  <VolumeX size={18} color={theme.color.textMuted} strokeWidth={2} />
                ) : (
                  <Volume2 size={18} color={theme.color.textOnDark} strokeWidth={2} />
                )}
              </View>
              <Text style={styles.rowLabel}>Sounds</Text>
              <View style={[styles.switchTrack, !sfxMuted && styles.switchTrackOn]}>
                <View style={[styles.switchKnob, !sfxMuted && styles.switchKnobOn]} />
              </View>
            </Pressable>

            <View style={styles.row}>
              <View style={styles.rowIcon}>
                <Gauge size={18} color={theme.color.textOnDark} strokeWidth={2} />
              </View>
              <Text style={styles.rowLabel}>Bot speed</Text>
              <View style={styles.segments} accessibilityRole="radiogroup">
                {(['normal', 'fast'] as const).map((speed) => {
                  const on = gameSpeed === speed;
                  return (
                    <Pressable
                      key={speed}
                      onPress={() => setGameSpeed(speed)}
                      style={[styles.segment, on && styles.segmentOn]}
                      accessibilityRole="radio"
                      aria-checked={on}
                      accessibilityLabel={speed === 'fast' ? 'Fast bot turns' : 'Normal bot turns'}
                    >
                      <Text style={[styles.segmentText, on && styles.segmentTextOn]}>
                        {speed === 'fast' ? 'Fast' : 'Normal'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* The Home scene: its name between two arrows, so it's plain
                there are others to step through. */}
            <View style={styles.sceneRow}>
              <View style={styles.sceneHead}>
                <View style={styles.rowIcon}>
                  <ImageIcon size={18} color={theme.color.textOnDark} strokeWidth={2} />
                </View>
                <Text style={styles.rowLabel}>Home scene</Text>
                {sceneChoices.length > 1 && (
                  <Text style={styles.rowNote}>
                    {sceneAt + 1} of {sceneChoices.length}
                  </Text>
                )}
              </View>
              <View style={styles.stepper}>
                {sceneChoices.length > 1 && (
                  <Pressable
                    onPress={() => stepScene(-1)}
                    style={styles.stepBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Previous home scene"
                  >
                    <ChevronLeft size={18} color={theme.color.accent} strokeWidth={2.5} />
                  </Pressable>
                )}
                <Text
                  style={styles.stepValue}
                  numberOfLines={1}
                  accessibilityLabel={`Home scene: ${sceneName}`}
                >
                  {sceneName}
                </Text>
                {sceneChoices.length > 1 && (
                  <Pressable
                    onPress={() => stepScene(1)}
                    style={styles.stepBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Next home scene"
                  >
                    <ChevronRight size={18} color={theme.color.accent} strokeWidth={2.5} />
                  </Pressable>
                )}
              </View>
              {sceneChoices.length === 1 && (
                <Text style={styles.sceneHint}>Win campaign tables to unlock more scenes.</Text>
              )}
            </View>

            {/* ── Radio: what's on and one button to play it, then the
                stations to pick from ───────────────────────────────── */}
            <Text style={[styles.sectionLabel, styles.sectionGap]}>Radio</Text>

            <Pressable
              onPress={onToggle}
              style={styles.nowPlaying}
              accessibilityRole="button"
              accessibilityLabel={isPlaying ? 'Pause the radio' : 'Play the radio'}
            >
              <View style={styles.playBtn}>
                {isLoading ? (
                  <Text style={styles.playBtnDots}>…</Text>
                ) : isPlaying ? (
                  <Pause size={18} color={theme.color.feltBgDark} strokeWidth={2.5} />
                ) : (
                  <Play size={18} color={theme.color.feltBgDark} strokeWidth={2.5} />
                )}
              </View>
              <View style={styles.nowPlayingText}>
                <Text style={styles.nowPlayingName} numberOfLines={1}>
                  {station ? station.name : 'Radio'}
                </Text>
                <Text style={[styles.nowPlayingState, isPlaying && styles.nowPlayingStateOn]}>
                  {isLoading ? 'Tuning in…' : isPlaying ? 'Playing' : 'Paused'}
                </Text>
              </View>
            </Pressable>

            {loadError && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{loadError}</Text>
              </View>
            )}

            <View accessibilityRole="radiogroup">
              {STATIONS.map((s, index) => {
                const active = index === currentIndex;
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => onSelect(index)}
                    style={styles.stationRow}
                    accessibilityRole="radio"
                    aria-checked={active}
                    accessibilityLabel={s.name}
                  >
                    <View style={[styles.radioRing, active && styles.radioRingOn]}>
                      {active && <View style={styles.radioDot} />}
                    </View>
                    <Text style={styles.stationEmoji}>{s.emoji}</Text>
                    <Text
                      style={[styles.stationRowName, active && styles.stationRowNameActive]}
                      numberOfLines={1}
                    >
                      {s.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          {/* Not a setting, so it sits apart, and is always in view. */}
          {(atTable || atOnlineTable) && (
            <View style={styles.footer}>
              {atTable && <LeaveRow label="Leave table" note="Game is saved" onPress={goHome} />}
              {atOnlineTable &&
                (hosting ? (
                  <LeaveRow
                    label={closeTable.armed ? 'Tap again to close' : 'Close table'}
                    note={closeTable.armed ? '' : 'For everyone'}
                    onPress={closeTable.press}
                  />
                ) : (
                  <LeaveRow
                    label="Leave table"
                    note={inGame ? 'A bot plays on' : ''}
                    onPress={leaveOnline}
                  />
                ))}
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function LeaveRow({ label, note, onPress }: { label: string; note: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={styles.leaveRow}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <LogOut size={18} color={theme.color.textOnDark} strokeWidth={2} />
      <Text style={styles.leaveLabel}>{label}</Text>
      {note !== '' && <Text style={styles.rowNote}>{note}</Text>}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Root layout
// ---------------------------------------------------------------------------

export default function RootLayout() {
  const init = useRadioStore((s) => s.init);
  // The Outlaw Pass's Western face. Nothing waits on it: text that uses it
  // falls back to the system font for the moment it takes to load.
  useFonts({ Rye_400Regular });

  // The saved mute reaches sfx.ts here: once when the profile loads from
  // the device, and again whenever the setting is flipped.
  const sfxMuted = useProfileStore((s) => s.sfxMuted);
  useEffect(() => {
    setSfxMuted(sfxMuted);
  }, [sfxMuted]);

  useEffect(() => {
    init();
    // Create SFX players up front so the first sound has no load latency.
    // (Playback itself only ever happens after a user tap, which keeps web
    // autoplay policies happy.)
    preloadSfx();
  }, [init]);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.color.feltBgDark },
          headerTintColor: theme.color.textOnDark,
          headerTitleStyle: { fontSize: 18, fontWeight: '800' },
          contentStyle: { backgroundColor: theme.color.feltBg },
          headerRight: () => <SettingsButton />,
          // Back arrows carry no caption. Otherwise iOS labels them with the
          // previous screen's title, which reads as a stray word.
          headerBackButtonDisplayMode: 'minimal',
          // Centre titles on every platform (iOS already does), so a title
          // reads as the page's name, not a caption for the back arrow.
          headerTitleAlign: 'center',
        }}
      >
        {/* Home is a full-screen scene: no title bar, just the settings
            cog floating over the art. */}
        <Stack.Screen
          name="index"
          options={{
            title: '',
            headerTransparent: true,
            headerShadowVisible: false,
            headerStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen name="campaign" options={{ title: 'Campaign' }} />
        <Stack.Screen name="cinematic" options={{ headerShown: false }} />
        <Stack.Screen name="setup" options={{ title: 'Players' }} />
        <Stack.Screen name="tutorial" options={{ title: 'Tutorial' }} />
        <Stack.Screen name="swap" options={{ title: 'Swap cards' }} />
        {/* No back arrow at the table or the results: the table has a Leave
            button in its place (and in Settings), and game over has its own
            buttons. headerBackVisible covers native; the web header ignores
            it and shows an arrow unless headerLeft is set. */}
        <Stack.Screen
          name="game"
          options={{ title: 'Shed', headerBackVisible: false, headerLeft: () => <LeaveButton /> }}
        />
        <Stack.Screen
          name="game-over"
          options={{ title: 'Game over', headerBackVisible: false, headerLeft: () => null }}
        />
        <Stack.Screen name="online" options={{ title: 'Play online' }} />
        <Stack.Screen name="rules" options={{ title: 'Rules', presentation: 'modal' }} />
        <Stack.Screen name="achievements" options={{ title: 'Achievements' }} />
        <Stack.Screen name="records" options={{ title: 'Records' }} />
      </Stack>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  // Header
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 4,
  },
  toggleBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },

  // Popout
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'flex-end',
    // Push the card down so it reads as a dropdown from the header.
    paddingTop: 90,
    paddingHorizontal: 8,
  },
  card: {
    width: 300,
    maxWidth: '100%',
    backgroundColor: theme.color.feltBgDark,
    borderRadius: theme.radius.md,
    // Soft elevation on both platforms.
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  cardTitle: {
    color: theme.color.textOnDark,
    fontSize: 16,
    fontWeight: '800',
  },
  nowPlayingNote: {
    position: 'absolute',
    top: 0,
    right: 0,
    color: theme.color.accent,
    fontSize: 11,
  },
  body: { paddingHorizontal: 10, paddingBottom: 10, flexShrink: 1 },
  sectionLabel: {
    color: theme.color.textMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 12,
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  sectionGap: { marginTop: 18 },

  // A setting: icon, name, then its control.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    paddingHorizontal: 4,
  },
  rowIcon: { width: 28 },
  rowLabel: { flex: 1, color: theme.color.textOnDark, fontSize: 15 },
  rowNote: { color: theme.color.textMuted, fontSize: 12 },
  switchTrack: {
    width: 44,
    height: 26,
    borderRadius: 13,
    padding: 3,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  switchTrackOn: { backgroundColor: theme.color.accent },
  switchKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: theme.color.textOnDark },
  switchKnobOn: { marginLeft: 18, backgroundColor: theme.color.feltBgDark },
  segments: {
    flexDirection: 'row',
    padding: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  segment: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  segmentOn: { backgroundColor: theme.color.accent },
  segmentText: { color: theme.color.textOnDark, fontSize: 13, fontWeight: '600' },
  segmentTextOn: { color: theme.color.feltBgDark, fontWeight: '800' },
  sceneRow: { paddingHorizontal: 4, paddingTop: 4 },
  sceneHead: { flexDirection: 'row', alignItems: 'center', minHeight: 34 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 38,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  stepBtn: { paddingHorizontal: 10, paddingVertical: 10 },
  stepValue: {
    flex: 1,
    textAlign: 'center',
    color: theme.color.textOnDark,
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 8,
  },
  sceneHint: { color: theme.color.textMuted, fontSize: 12, marginTop: 6 },

  // Radio
  nowPlaying: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 8,
    marginBottom: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  playBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.color.accent,
  },
  playBtnDots: { color: theme.color.feltBgDark, fontSize: 16, fontWeight: '800' },
  nowPlayingText: { flex: 1 },
  nowPlayingName: { color: theme.color.textOnDark, fontSize: 15, fontWeight: '700' },
  nowPlayingState: { color: theme.color.textMuted, fontSize: 12, marginTop: 1 },
  nowPlayingStateOn: { color: theme.color.accent },
  errorBanner: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,80,80,0.15)',
  },
  errorText: {
    color: theme.color.textOnDark,
    fontSize: 12,
    textAlign: 'center',
  },
  stationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 42,
    paddingHorizontal: 4,
  },
  radioRing: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: theme.color.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  radioRingOn: { borderColor: theme.color.accent },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.color.accent },
  stationEmoji: { fontSize: 16, width: 26 },
  stationRowName: { flex: 1, color: theme.color.textOnDark, fontSize: 14 },
  stationRowNameActive: { color: theme.color.accent, fontWeight: '700' },

  // The way out of a table, pinned under the settings.
  footer: {
    padding: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  leaveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  leaveLabel: { flex: 1, color: theme.color.textOnDark, fontSize: 15, fontWeight: '700' },
});
