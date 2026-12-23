import { ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MessageCircle, ScrollText } from 'lucide-react-native';
import type { AchievementId } from '../achievements/achievements';
import { getPlayableCardIds, getPlaySource, hasPlayableMove } from '../engine/engine';
import { GameState, Player } from '../engine/types';
import { needsCompactHand } from '../table/handLayout';
import { SeatedStickUp } from '../table/stickUp';
import { AchievementToast } from './AchievementToast';
import { ActionCaption, Caption } from './ActionCaption';
import { Center } from './Center';
import { GameLogModal } from './GameLogModal';
import { HandArea, WatchingHand } from './HandArea';
import { OpponentStrip } from './OpponentStrip';
import { StickUpCard } from './StickUpCard';
import { theme } from './theme';
import { TurnBanner } from './TurnBanner';
import { VariantBadge } from './VariantBadge';

/** Table talk: an ephemeral speech bubble on a player's strip. The nonce
 *  restarts the animation when the same character speaks twice. */
export interface TableTalk {
  playerId: number;
  text: string;
  nonce: number;
}

/**
 * The table, as drawn. What happens on it is up to the screen that shows
 * it: app/game.tsx for a game on this device, OnlineTable for one that
 * isn't.
 *
 * Layout: built to fit a phone screen without scrolling to reach your cards.
 *  - Top, scrolling: variant badge + log button, then the player scoreboard
 *    (ALL players, fixed order, turn indicator on active). It follows the
 *    turn, so at a big table the player who's up is always in view.
 *  - Bottom, docked: action caption (ephemeral "who played what", floating
 *    over the dock's top edge), center area (draw / pile / burned), turn
 *    banner + recent events + Play, and your hand. A hand too big for two
 *    rows switches to small cards, and scrolls within the dock if it still
 *    doesn't fit.
 */
export function TableView({
  game,
  acting,
  watching,
  title,
  recent,
  notice,
  action,
  alert,
  noteOn,
  caption,
  captionHighlighted,
  talk,
  said,
  onChat,
  selectedIds,
  onToggle,
  onSelectRank,
  onFlip,
  onPlay,
  onPickup,
  stickUp,
  isYou,
  onStickUpClose,
  earned,
}: {
  game: GameState;
  /** The player using this device, when it's their turn to act. */
  acting: Player | null;
  /** While it isn't: whose cards to keep in view so they can plan ahead, or
   *  null when nobody's may be (pass-and-play, between turns). */
  watching: Player | null;
  /** Under the pile: whose turn it is, and what just happened. */
  title: string;
  recent?: string;
  /** Speaks in place of `recent` for a moment. */
  notice?: string;
  /** Where the Play button goes when it isn't your turn. */
  action?: { label: string; onPress: () => void };
  /** Pinned above the players: something's up with the table itself. */
  alert?: ReactNode;
  /** A word beside a player's name, e.g. "away". */
  noteOn?: (player: Player) => string | undefined;
  caption: Caption | null;
  captionHighlighted: boolean;
  talk: TableTalk | null;
  /** What the players themselves have just said, by player. */
  said?: Record<number, Omit<TableTalk, 'playerId'>>;
  /** Shows the button for saying something. */
  onChat?: () => void;
  selectedIds: readonly string[];
  onToggle: (cardId: string) => void;
  onSelectRank: (cardId: string) => void;
  onFlip: (cardId: string) => void;
  onPlay: () => void;
  onPickup: () => void;
  stickUp: SeatedStickUp | null;
  /** Say "you" of this player in the stick-up panel. */
  isYou: (playerId: number) => boolean;
  onStickUpClose: () => void;
  earned: AchievementId[];
}) {
  const [historyOpen, setHistoryOpen] = useState(false);

  // The dock's hand area gets about a third of the screen at most, and a
  // hand that wouldn't fit two rows of full-size cards goes compact.
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const handMaxHeight = Math.max(150, Math.round(height * 0.34));
  const isCompactHand = (p: Player) => needsCompactHand(p, width - 2 * theme.space.md);

  // Keep the player whose turn it is in view when the scoreboard is taller
  // than its window (four or more players on a phone).
  const playersScroll = useRef<ScrollView>(null);
  const stripY = useRef<number[]>([]);
  const turnIndex = game.currentPlayerIndex;
  useEffect(() => {
    const y = stripY.current[turnIndex];
    // Leave room above the strip for its speech bubble.
    if (y !== undefined) playersScroll.current?.scrollTo({ y: Math.max(0, y - 36), animated: true });
  }, [turnIndex]);

  const current = game.players[turnIndex];
  const playableIds = acting ? getPlayableCardIds(game, acting.id) : [];
  const canPlay = !!acting && hasPlayableMove(game, acting.id);
  const blind = !!acting && getPlaySource(acting) === 'faceDown';

  return (
    <View style={styles.screen}>
      {alert}
      {/* The players scroll; everything you act on stays put below. */}
      <ScrollView
        ref={playersScroll}
        style={styles.players}
        contentContainerStyle={styles.playersContent}
      >
        {/* Variant badge (which ruleset is active) with the log button */}
        <View style={styles.tableHeader}>
          <VariantBadge config={game.ruleConfig} />
          {onChat && (
            <Pressable
              onPress={onChat}
              hitSlop={8}
              style={[styles.headerBtn, styles.chatBtn]}
              accessibilityLabel="Say something"
              accessibilityRole="button"
            >
              <MessageCircle size={20} color={theme.color.accent} strokeWidth={2.25} />
            </Pressable>
          )}
          <Pressable
            onPress={() => setHistoryOpen(true)}
            hitSlop={8}
            style={[styles.headerBtn, styles.historyBtn]}
            accessibilityLabel="Game history"
            accessibilityRole="button"
          >
            <ScrollText size={20} color={theme.color.textMuted} strokeWidth={2} />
          </Pressable>
        </View>

        {/* Player scoreboard — fixed order, turn indicator on active player */}
        {game.players.map((p, i) => (
          <View
            key={p.id}
            onLayout={(e) => {
              stripY.current[i] = e.nativeEvent.layout.y;
            }}
          >
            <OpponentStrip
              player={p}
              isCurrent={i === turnIndex}
              bubble={said?.[p.id] ?? (talk && talk.playerId === p.id ? talk : null)}
              note={noteOn?.(p)}
            />
          </View>
        ))}
      </ScrollView>

      {/* The dock: pile, turn, Play and your cards, always on screen. */}
      <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, theme.space.sm) }]}>
        {/* Floats over the dock's top edge instead of holding a row of
            its own open. */}
        <View style={styles.captionFloat} pointerEvents="none">
          <ActionCaption caption={caption} highlighted={captionHighlighted} />
        </View>

        {/* Center: draw / pile / burned — pile is tappable for pickup */}
        <Center
          game={game}
          onPickup={acting ? onPickup : undefined}
          isHumanTurn={!!acting}
          mustPickup={!!acting && !canPlay}
        />

        <TurnBanner
          title={title}
          recent={recent}
          notice={notice}
          selectedCount={selectedIds.length}
          onPlay={canPlay && !blind ? onPlay : undefined}
          action={action}
        />

        {/* Player area: scrolls on its own if the hand outgrows it */}
        <ScrollView style={[styles.playerArea, { maxHeight: handMaxHeight }]}>
          {acting ? (
            <HandArea
              player={acting}
              playableIds={playableIds}
              selectedIds={selectedIds}
              onToggle={onToggle}
              onSelectRank={onSelectRank}
              onFlip={onFlip}
              compact={isCompactHand(acting)}
            />
          ) : game.phase === 'gameOver' ? null : watching ? (
            <WatchingHand
              player={watching}
              currentName={current.name}
              compact={isCompactHand(watching)}
            />
          ) : (
            <Text style={styles.dim}>Waiting for {current.name}…</Text>
          )}
        </ScrollView>
      </View>

      <GameLogModal visible={historyOpen} onClose={() => setHistoryOpen(false)} log={game.log} />
      {stickUp && (
        <StickUpCard
          stickUp={stickUp}
          robberIsYou={isYou(stickUp.robberId)}
          victimIsYou={isYou(stickUp.victimId)}
          onClose={onStickUpClose}
        />
      )}
      <AchievementToast earned={earned} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.color.feltBg },
  players: { flex: 1 },
  playersContent: {
    paddingHorizontal: theme.space.md,
    paddingTop: theme.space.xs,
    // Lets the last strip scroll clear of the floating caption.
    paddingBottom: 14,
  },
  // The badge sits centred; the buttons ride the edges.
  tableHeader: { justifyContent: 'center', zIndex: 10 },
  historyBtn: { right: 0 },
  chatBtn: { left: 0 },
  headerBtn: {
    position: 'absolute',
    top: 0,
    // Above the badge's full-width row, which would otherwise take the tap.
    zIndex: 11,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  dock: {
    paddingHorizontal: theme.space.md,
    backgroundColor: theme.color.feltBg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  captionFloat: {
    position: 'absolute',
    left: 0,
    right: 0,
    // The caption's pill straddles the dock's top edge: it covers the
    // Draw / Pile / Burned labels for a moment, never a card.
    top: -24,
    zIndex: 5,
  },
  // Always at least one row of cards tall, so the dock doesn't jump
  // between your turn and everyone else's.
  playerArea: { flexGrow: 0, marginTop: 2, minHeight: 128 },
  dim: { color: theme.color.textMuted, fontStyle: 'italic' },
});
