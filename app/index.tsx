/**
 * Home: you're sat at a table, cards in hand, and the menu is laid over
 * it. The scene behind is a campaign place (src/campaign/homeScenes.ts):
 * it moves on with the campaign, or stays on one you've pinned in Settings.
 *
 * Campaign, Free play and Play online are the big choices; Records,
 * Achievements (Feats, to fit a tile), Tutorial and Rules sit in a row
 * beneath. Each of the three keeps its own game in progress: its button
 * says so and goes back to it, with a small button beside it for the
 * section itself (the map, a new table). Playing online takes a browser,
 * so the apps don't offer it.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { ReactNode, useCallback } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { setPageColour } from '../src/web/pageColour';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Constants from 'expo-constants';
import {
  BookOpen,
  ChevronRight,
  GraduationCap,
  Map as MapIcon,
  ScrollText,
  Spade,
  Trophy,
  Users,
} from 'lucide-react-native';
import { theme } from '../src/components/theme';
import { latestSection, savedGame, Section, useGameStore } from '../src/store/gameStore';
import { useCampaignStore } from '../src/store/campaignStore';
import { useProfileStore } from '../src/store/profileStore';
import { HomeScene, homeScene } from '../src/campaign/homeScenes';
import { GameState } from '../src/engine/types';
import { restoreTable } from '../src/campaign/lastTable';
import { PRESET_ORDER, RULE_PRESETS } from '../src/campaign/presets';
import { useMyTable } from '../src/online/hooks';

const CREAM = '#f6e7c1';
const INK = '#20140a';
/** How far the art fades into the scene's dark above the menu, where there's
 *  room between it and the title. */
const FADE = 150;
/** The screen's height without the art between the title and the menu. */
const MENU_AND_TITLE = 512;

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // On a short screen the menu comes up over the art, to stay in view.
  const artGap = Math.max(80, Math.min(170, height - insets.top - insets.bottom - MENU_AND_TITLE));
  const fade = Math.min(FADE, artGap);
  // A game left unfinished (or cut off by a refresh) waits in the section
  // it was dealt from, until a new one is dealt there.
  const campaignGame = useGameStore((s) => savedGame(s, 'campaign'));
  const freePlayGame = useGameStore((s) => savedGame(s, 'freePlay'));
  const lastPlayed = useGameStore(latestSection);
  const online = useMyTable();
  // One button in gold: the game most likely to be picked back up, or the
  // campaign when there's none.
  const lit: Section | 'online' = online ? 'online' : lastPlayed ?? 'campaign';
  const resume = (section: Section) => {
    useGameStore.getState().resume(section);
    const game = savedGame(useGameStore.getState(), section);
    router.push(game?.phase === 'swap' ? '/swap' : '/game');
  };
  const completed = useCampaignStore((s) => s.completed);
  const pinned = useProfileStore((s) => s.homeScene);
  const lastTable = useProfileStore((s) => s.lastTable);
  const scene = homeScene(completed, pinned);
  const appVersion = Constants.expoConfig?.version ?? '0.0.0';

  // While Home is showing, the browser's own bars take the scene's colour;
  // on every other screen they match the title bar.
  useFocusEffect(
    useCallback(() => {
      setPageColour(scene.base);
      return () => setPageColour(theme.color.feltBgDark);
    }, [scene.base]),
  );

  const done = PRESET_ORDER.filter((id) => completed[id]).length;
  const campaignNote =
    done === 0
      ? 'The road begins at Jake\'s table'
      : done === PRESET_ORDER.length
      ? `All ${done} tables restored`
      : `${done} of ${PRESET_ORDER.length} tables restored`;
  const last = restoreTable(lastTable, completed);
  const freePlayNote = last
    ? `${RULE_PRESETS[last.modeId].name} · ${last.players.length} at the table`
    : 'Any table, any company';

  return (
    <View style={[styles.screen, { backgroundColor: scene.base }]}>
      {/* A phone-wide column, so a desktop browser shows the same picture
          instead of a sliver of it stretched across the window. */}
      <View style={styles.column}>
        <Image
          source={scene.image}
          // Explicit size: on web a bundled image otherwise takes its own
          // pixel size and ignores the fill.
          style={[StyleSheet.absoluteFill, styles.art]}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
        <Fade id="top" color={scene.base} stops={[[0, 0.88], [0.6, 0.6], [1, 0]]} style={styles.topFade} />

        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={[styles.hero, { paddingTop: insets.top + 52, paddingBottom: artGap }]}>
            <Text style={[styles.title, { textShadowColor: scene.accent }]}>SHED</Text>
          </View>

          <View>
            <Fade
              id="menu"
              color={scene.base}
              stops={[[0, 0], [0.7, 0.85], [1, 1]]}
              style={[styles.menuFade, { top: -fade, height: fade }]}
            />
            <View style={[styles.menu, { backgroundColor: scene.base }]}>
              <BigButton
                scene={scene}
                primary={lit === 'campaign'}
                western
                icon={<MapIcon size={26} color={lit === 'campaign' ? INK : scene.accent} strokeWidth={2} />}
                title="Campaign"
                note={campaignGame ? resumeNote(campaignGame) : campaignNote}
                onPress={campaignGame ? () => resume('campaign') : () => router.push('/campaign')}
                other={
                  campaignGame && {
                    title: 'Map',
                    label: 'Open the campaign map',
                    onPress: () => router.push('/campaign'),
                  }
                }
              />
              <BigButton
                scene={scene}
                primary={lit === 'freePlay'}
                icon={
                  <Spade
                    size={26}
                    color={lit === 'freePlay' ? INK : scene.accent}
                    fill={lit === 'freePlay' ? INK : scene.accent}
                    strokeWidth={2}
                  />
                }
                title="Free play"
                note={freePlayGame ? resumeNote(freePlayGame) : freePlayNote}
                onPress={freePlayGame ? () => resume('freePlay') : () => router.push('/setup')}
                other={
                  freePlayGame && {
                    title: 'New',
                    label: 'Set up a new free play table',
                    onPress: () => router.push('/setup'),
                  }
                }
              />
              {Platform.OS === 'web' && (
                <BigButton
                  scene={scene}
                  primary={lit === 'online'}
                  icon={<Users size={26} color={lit === 'online' ? INK : scene.accent} strokeWidth={2} />}
                  title="Play online"
                  note={
                    online
                      ? `Back to table ${online.code}${online.hosting ? " · you're hosting" : ''}`
                      : 'Friends join from their own phones'
                  }
                  onPress={() => router.push('/online')}
                />
              )}

              <View style={styles.tiles}>
                <Tile scene={scene} label="Records" onPress={() => router.push('/records')}>
                  <ScrollText size={22} color={scene.accent} strokeWidth={2} />
                </Tile>
                <Tile
                  scene={scene}
                  label="Feats"
                  accessibilityLabel="Achievements"
                  onPress={() => router.push('/achievements')}
                >
                  <Trophy size={22} color={scene.accent} strokeWidth={2} />
                </Tile>
                <Tile scene={scene} label="Tutorial" onPress={() => router.push('/tutorial')}>
                  <GraduationCap size={22} color={scene.accent} strokeWidth={2} />
                </Tile>
                <Tile scene={scene} label="Rules" onPress={() => router.push('/rules')}>
                  <BookOpen size={22} color={scene.accent} strokeWidth={2} />
                </Tile>
              </View>

              <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
                <Text style={styles.footerText}>Long live Jake the Elder.</Text>
                <Text style={styles.version}>v{appVersion}</Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

/**
 * A strip of `color` over the art, its opacity set by `stops` (offset,
 * opacity) from top to bottom. `id` must differ between strips: gradient
 * ids are shared by the whole page on web.
 */
function Fade({
  id,
  color,
  stops,
  style,
}: {
  id: string;
  color: string;
  stops: [offset: number, opacity: number][];
  style: object;
}) {
  return (
    <View style={style} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`home-fade-${id}`} x1="0" y1="0" x2="0" y2="1">
            {stops.map(([offset, opacity]) => (
              <Stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#home-fade-${id})`} />
      </Svg>
    </View>
  );
}

/** What a section's button says while it has a game waiting. Kept short:
 *  it shares the line with the small button. */
function resumeNote(game: GameState): string {
  return `${game.phase === 'gameOver' ? 'See results' : 'Resume'} · ${game.ruleConfig.name}`;
}

function BigButton({
  scene,
  primary,
  western,
  icon,
  title,
  note,
  onPress,
  other,
}: {
  scene: HomeScene;
  primary?: boolean;
  /** The title in the Western face (Campaign). */
  western?: boolean;
  icon: ReactNode;
  title: string;
  note: string;
  onPress: () => void;
  /** A second, smaller thing to do, at the button's right-hand end. It takes
   *  the place of the arrow. */
  other?: { title: string; label: string; onPress: () => void } | null;
}) {
  const ink = primary ? INK : scene.accent;
  return (
    <View
      style={[
        styles.big,
        primary
          ? { backgroundColor: scene.accent, height: 74 }
          : { backgroundColor: scene.panel, borderWidth: 1.5, borderColor: scene.line },
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${note}`}
        style={({ pressed }) => [styles.bigMain, other && styles.bigMainShared, pressed && styles.pressed]}
      >
        {icon}
        <View style={styles.bigText}>
          <Text
            style={[
              styles.bigTitle,
              western && styles.bigTitleWestern,
              { color: primary ? INK : CREAM },
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
          <Text
            style={[styles.bigNote, { color: primary ? 'rgba(32,20,10,0.78)' : '#d9c7a3' }]}
            numberOfLines={1}
          >
            {note}
          </Text>
        </View>
        {!other && <ChevronRight size={22} color={ink} strokeWidth={2.5} />}
      </Pressable>
      {other && (
        <Pressable
          onPress={other.onPress}
          accessibilityRole="button"
          accessibilityLabel={other.label}
          hitSlop={6}
          style={({ pressed }) => [
            styles.bigOther,
            { borderColor: primary ? 'rgba(32,20,10,0.45)' : scene.line },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.bigOtherText, { color: ink }]}>{other.title}</Text>
        </Pressable>
      )}
    </View>
  );
}

function Tile({
  scene,
  label,
  accessibilityLabel,
  onPress,
  children,
}: {
  scene: HomeScene;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: scene.panel, borderColor: scene.line },
        pressed && styles.pressed,
      ]}
    >
      {children}
      <Text style={styles.tileLabel} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', overflow: 'hidden' },
  art: { width: '100%', height: '100%' },
  // Keeps the title and the settings cog readable over bright art.
  topFade: { position: 'absolute', top: 0, left: 0, right: 0, height: 300 },
  // Fills the screen when there's room (the menu sits at the bottom, the
  // art shows between); scrolls on short screens.
  scroll: { flexGrow: 1, justifyContent: 'space-between' },
  hero: { alignItems: 'center' },
  title: {
    color: CREAM,
    fontFamily: theme.font.western,
    fontSize: 80,
    lineHeight: 92,
    letterSpacing: 4,
    textShadowRadius: 24,
    textShadowOffset: { width: 0, height: 0 },
  },
  menuFade: { position: 'absolute', left: 0, right: 0 },
  menu: { paddingHorizontal: 20, gap: 12 },
  big: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 64,
    borderRadius: 14,
  },
  bigMain: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
  },
  bigMainShared: { paddingRight: 10 },
  bigOther: {
    marginRight: 12,
    paddingHorizontal: 11,
    height: 36,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: 10,
  },
  bigOtherText: { fontSize: 13, fontWeight: '800' },
  bigText: { flex: 1, gap: 1 },
  bigTitle: { fontSize: 18, fontWeight: '800' },
  bigTitleWestern: { fontFamily: theme.font.western, fontWeight: '400', fontSize: 23 },
  bigNote: { fontSize: 13, fontWeight: '600' },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 2 },
  tile: {
    flex: 1,
    height: 74,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tileLabel: { color: CREAM, fontSize: 12, fontWeight: '700' },
  pressed: { opacity: 0.75 },
  footer: { alignItems: 'center', paddingTop: 8, gap: 2 },
  footerText: { color: '#b8a98a', fontSize: 12 },
  version: { color: '#9a8c70', fontSize: 10 },
});
