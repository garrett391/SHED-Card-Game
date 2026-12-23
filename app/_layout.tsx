import { Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useEffect, useState } from 'react';
import { useFonts } from 'expo-font';
import { Gauge, Image as ImageIcon, LogOut, Pause, Play, Settings, Volume2, VolumeX } from 'lucide-react-native';
import { Rye_400Regular } from '@expo-google-fonts/rye';
import { theme } from '../src/components/theme';
import { useRadioStore, STATIONS } from '../src/store/radioStore';
import { preloadSfx, setSfxMuted } from '../src/audio/sfx';
import { useProfileStore } from '../src/store/profileStore';
import { useCampaignStore } from '../src/store/campaignStore';
import { FOLLOW_CAMPAIGN, homeScene, unlockedScenes } from '../src/campaign/homeScenes';
import { useOnlineStore } from '../src/online/onlineStore';
import { useConfirm } from '../src/table/useConfirm';

// ---------------------------------------------------------------------------
// SettingsButton  (lives in the header of every screen)
// ---------------------------------------------------------------------------
//
//   [🎷]  Relaxing Jazz ▾
//    │         └────────── tap → open station picker (popout)
//    └────────────────────── tap → play / pause
//
// The 🎷 dims when paused. The name + caret opens a dropdown-style modal
// listing every station available on this platform; tapping one switches to
// it and starts playing. (Replaces the old janky ⏭ "next station" button.)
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
// SettingsSheet  (the popout: sound effects + radio in one place)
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
  const fast = gameSpeed === 'fast';

  // The Home scene: follow the campaign, or pin one you've unlocked. One
  // row that steps through the choices, like the rows above it.
  const completed = useCampaignStore((s) => s.completed);
  const pinnedScene = useProfileStore((s) => s.homeScene);
  const setHomeScene = useProfileStore((s) => s.setHomeScene);
  const sceneChoices = [FOLLOW_CAMPAIGN, ...unlockedScenes(completed).map((s) => s.id)];
  const sceneNow = sceneChoices.includes(pinnedScene) ? pinnedScene : FOLLOW_CAMPAIGN;
  const following = sceneNow === FOLLOW_CAMPAIGN;
  const nextScene = () =>
    setHomeScene(sceneChoices[(sceneChoices.indexOf(sceneNow) + 1) % sceneChoices.length]);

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
        <Pressable style={styles.card} onPress={() => {}}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Settings</Text>
          </View>

          {/* ── Sound effects ─────────────────────────────────────────── */}
          <Text style={styles.sectionLabel}>Sound effects</Text>
          <Pressable
            onPress={() => saveSfxMuted(!sfxMuted)}
            style={styles.sfxRow}
            accessibilityRole="switch"
            accessibilityState={{ checked: !sfxMuted }}
            accessibilityLabel="Game sound effects"
          >
            <View style={styles.stationIcon}>
              {sfxMuted ? (
                <VolumeX size={18} color={theme.color.textMuted} strokeWidth={2} />
              ) : (
                <Volume2 size={18} color={theme.color.textOnDark} strokeWidth={2} />
              )}
            </View>
            <Text style={styles.sfxLabel}>Card & game sounds</Text>
            <Text style={[styles.sfxState, !sfxMuted && styles.sfxStateOn]}>
              {sfxMuted ? 'Off' : 'On'}
            </Text>
          </Pressable>

          {/* ── Game speed ────────────────────────────────────────────── */}
          <Text style={[styles.sectionLabel, styles.sectionGap]}>Game speed</Text>
          <Pressable
            onPress={() => setGameSpeed(fast ? 'normal' : 'fast')}
            style={styles.sfxRow}
            accessibilityRole="switch"
            accessibilityState={{ checked: fast }}
            accessibilityLabel="Fast bot turns"
          >
            <View style={styles.stationIcon}>
              <Gauge
                size={18}
                color={fast ? theme.color.textOnDark : theme.color.textMuted}
                strokeWidth={2}
              />
            </View>
            <Text style={styles.sfxLabel}>Bot turns</Text>
            <Text style={[styles.sfxState, fast && styles.sfxStateOn]}>
              {fast ? 'Fast' : 'Normal'}
            </Text>
          </Pressable>

          {/* ── Home scene ────────────────────────────────────────────── */}
          <Text style={[styles.sectionLabel, styles.sectionGap]}>Home scene</Text>
          <Pressable
            onPress={nextScene}
            style={styles.sfxRow}
            accessibilityRole="button"
            accessibilityLabel={`Home scene: ${
              following ? 'follows the campaign' : homeScene(completed, sceneNow).name
            }. Tap to change.`}
          >
            <View style={styles.stationIcon}>
              <ImageIcon
                size={18}
                color={following ? theme.color.textMuted : theme.color.textOnDark}
                strokeWidth={2}
              />
            </View>
            <Text style={styles.sfxLabel} numberOfLines={1}>
              {following ? 'Follows the campaign' : homeScene(completed, sceneNow).name}
            </Text>
            {sceneChoices.length > 1 && (
              <Text style={[styles.sfxState, !following && styles.sfxStateOn]}>
                {sceneChoices.indexOf(sceneNow) + 1}/{sceneChoices.length}
              </Text>
            )}
          </Pressable>

          {/* ── Radio ─────────────────────────────────────────────────── */}
          <View style={styles.sectionRow}>
            <Text style={styles.sectionLabel}>Radio</Text>
            <Pressable onPress={onToggle} hitSlop={8} style={styles.playPause}>
              {!isLoading &&
                (isPlaying ? (
                  <Pause size={12} color={theme.color.accent} strokeWidth={2.5} />
                ) : (
                  <Play size={12} color={theme.color.accent} strokeWidth={2.5} />
                ))}
              <Text style={styles.playPauseText}>
                {isLoading ? '…' : isPlaying ? 'Pause' : 'Play'}
              </Text>
            </Pressable>
          </View>

          {loadError && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{loadError}</Text>
            </View>
          )}

          <ScrollView style={styles.list} bounces={false}>
            {STATIONS.map((station, index) => {
              const active = index === currentIndex;
              return (
                <Pressable
                  key={station.id}
                  onPress={() => onSelect(index)}
                  style={[styles.stationRow, active && styles.stationRowActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={styles.stationEmoji}>{station.emoji}</Text>
                  <Text
                    style={[
                      styles.stationRowName,
                      active && styles.stationRowNameActive,
                    ]}
                    numberOfLines={1}
                  >
                    {station.name}
                  </Text>
                  {active &&
                    (isLoading ? (
                      <Text style={styles.activeDot}>…</Text>
                    ) : isPlaying ? (
                      <Volume2 size={16} color={theme.color.accent} strokeWidth={2.25} />
                    ) : (
                      <Pause size={16} color={theme.color.accent} strokeWidth={2.25} />
                    ))}
                </Pressable>
              );
            })}
          </ScrollView>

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
      <View style={styles.stationIcon}>
        <LogOut size={18} color={theme.color.textOnDark} strokeWidth={2} />
      </View>
      <Text style={styles.sfxLabel}>{label}</Text>
      <Text style={styles.sfxState}>{note}</Text>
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
          // The Western face from Home's title, so every screen's name
          // reads as part of the same game.
          headerTitleStyle: { fontFamily: theme.font.western, fontSize: 19 },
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
        {/* No way back from the table or the results: Settings has "Leave
            table", and game over has its own buttons. headerBackVisible
            covers native; the web header ignores it and shows an arrow
            unless headerLeft is set. */}
        <Stack.Screen
          name="game"
          options={{ title: 'Shed', headerBackVisible: false, headerLeft: () => null }}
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
    paddingRight: 8,
  },
  card: {
    width: 240,
    maxHeight: 590, // room for a few stations under the settings rows
    backgroundColor: theme.color.feltBgDark,
    borderRadius: theme.radius.md,
    paddingVertical: 6,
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
    paddingTop: 6,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  nowPlayingNote: {
    position: 'absolute',
    top: 0,
    right: 0,
    color: '#f4c430',
    fontSize: 11,
  },
  sectionLabel: {
    color: '#9aa5a0',
    fontSize: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 12,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 6,
  },
  sfxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  sectionGap: { marginTop: 14 },
  leaveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginTop: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  sfxLabel: {
    color: '#f5f5f5',
    fontSize: 15,
    flex: 1,
    marginLeft: 10,
  },
  sfxState: {
    color: '#9aa5a0',
    fontSize: 13,
    fontWeight: '700',
  },
  sfxStateOn: {
    color: '#f4c430',
  },
  cardTitle: {
    color: theme.color.textMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  playPause: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  playPauseText: {
    color: theme.color.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  list: {
    paddingTop: 4,
  },
  errorBanner: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: 'rgba(255,80,80,0.15)',
  },
  errorText: {
    color: theme.color.danger,
    fontSize: 12,
    textAlign: 'center',
  },
  stationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  stationRowActive: {
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  stationEmoji: {
    fontSize: 18,
    width: 26,
  },
  stationIcon: { width: 26 },
  stationRowName: {
    flex: 1,
    color: theme.color.textOnDark,
    fontSize: 14,
  },
  stationRowNameActive: {
    color: theme.color.accent,
    fontWeight: '700',
  },
  activeDot: {
    color: theme.color.accent,
    fontSize: 13,
    marginLeft: 8,
  },
});
