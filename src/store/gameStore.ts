/**
 * The game in progress.
 *
 * Saved on the device after every action (zustand/persist over AsyncStorage,
 * like the campaign and achievements), so a refresh, a tab the phone threw
 * away or an app restart picks the game back up: Home offers to resume it,
 * and the table screens wait for the save to load before giving up on a
 * game. Only the game itself is saved. The selection, the last action's
 * events and the privacy reveal start fresh, so pass-and-play comes back
 * behind the "pass the device" gate.
 *
 * The campaign and free play each have a game of their own. The one on the
 * table is `game`; the other section's waits in `parked` until it's resumed,
 * and dealing a new game only ever replaces the one from its own section.
 */
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GameEvent, GameState, PlayerConfig, RuleConfig } from '../engine/types';
import { DEFAULT_RULES } from '../engine/rules';
import * as engine from '../engine/engine';
import { decideBotSwaps } from '../ai/bot';
import { toggleCard, toggleRank } from '../table/selection';
import { AchievementId, GameStats, newGameStats, trackAction } from '../achievements/achievements';
import { useAchievementStore } from './achievementStore';
import { finishGame } from './finishGame';

/** Where a game on this device is dealt from. */
export type Section = 'campaign' | 'freePlay';

/** A game, and what's kept with it. */
interface SavedGame {
  game: GameState;
  campaignPresetId: string | null;
  stats: GameStats | null;
  earnedThisGame: AchievementId[];
}

const sectionOf = (g: { campaignPresetId: string | null }): Section =>
  g.campaignPresetId ? 'campaign' : 'freePlay';

/** The game on the table, as it would be put aside. */
const onTable = (s: GameStore): SavedGame | null =>
  s.game && {
    game: s.game,
    campaignPresetId: s.campaignPresetId,
    stats: s.stats,
    earnedThisGame: s.earnedThisGame,
  };

/** The game waiting in a section, on the table or put aside. */
export function savedGame(s: GameStore, section: Section): GameState | null {
  if (s.game && sectionOf(s) === section) return s.game;
  return s.parked && sectionOf(s.parked) === section ? s.parked.game : null;
}

/** Which section the game on the table belongs to, if there is one. */
export function sectionOnTable(s: GameStore): Section | null {
  return s.game ? sectionOf(s) : null;
}

/** The section played in last, of those with a game waiting. */
export function latestSection(s: GameStore): Section | null {
  return sectionOnTable(s) ?? (s.parked ? sectionOf(s.parked) : null);
}

interface GameStore {
  game: GameState | null;
  /** The other section's game, waiting its turn. */
  parked: SavedGame | null;
  recentEvents: GameEvent[];
  selectedCardIds: string[];
  // Privacy: hand is hidden until the current human player taps "I'm ready".
  handRevealed: boolean;
  // Set when the game was launched from the campaign map (setup passes the
  // node's preset id). Free play leaves it null — the ruleConfig alone can't
  // distinguish the two, since free play offers the same presets. Game-over
  // uses this to show "Continue campaign" / "Try again" instead of the
  // generic actions.
  campaignPresetId: string | null;
  /** Per-game counters for achievements (pickups, 8s played, …). */
  stats: GameStats | null;
  /** Achievements newly unlocked this game, in order. The table shows a
   *  toast per entry; game-over lists them. */
  earnedThisGame: AchievementId[];

  // lifecycle
  startGame: (
    configs: PlayerConfig[],
    ruleConfig?: RuleConfig,
    campaignPresetId?: string | null,
  ) => void;
  /** Put a section's game back on the table. The one that was there waits. */
  resume: (section: Section) => void;
  /** Done with the game on the table. The other section's is left alone. */
  reset: () => void;

  // swap phase
  swap: (playerIdx: number, handCardId: string, faceUpCardId: string) => void;
  finishSwap: (playerIdx: number) => void;
  /** A bot's whole swap turn: its chosen swaps, then done. */
  botSwap: (playerIdx: number) => void;

  // playing phase
  toggleSelect: (cardId: string) => void;
  /** Long-press: select every card of this card's rank in the cards being
   *  played from, or clear them if the whole set is already selected. */
  selectRank: (cardId: string) => void;
  clearSelection: () => void;
  /** swapTargetId: whose hand a swap joker takes (see engine.playCards). */
  playSelected: (swapTargetId?: number) => void;
  playFaceDown: (cardId: string) => void;
  pickup: () => void;

  // ui state
  revealHand: () => void;
  hideHand: () => void;
}

/**
 * Bump when GameState, RuleConfig or GameStats change shape: a save from
 * an older version is dropped instead of loaded into an engine that can't
 * read it.
 */
export const GAME_SAVE_VERSION = 1;

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => ({
  game: null,
  parked: null,
  recentEvents: [],
  selectedCardIds: [],
  handRevealed: false,
  campaignPresetId: null,
  stats: null,
  earnedThisGame: [],

  startGame: (configs, ruleConfig, campaignPresetId = null) => {
    const config = ruleConfig ?? DEFAULT_RULES;
    const game = engine.createGame(configs, config);
    // The new game takes its own section's place; the other section's waits.
    const s = get();
    const section = sectionOf({ campaignPresetId });
    const parked = [onTable(s), s.parked].find((g) => g && sectionOf(g) !== section) ?? null;
    set({
      game,
      parked,
      recentEvents: [],
      selectedCardIds: [],
      handRevealed: false,
      campaignPresetId,
      stats: newGameStats(game.players.length),
      earnedThisGame: [],
    });
  },

  resume: (section) => {
    const s = get();
    if (sectionOnTable(s) === section) return;
    if (!s.parked || sectionOf(s.parked) !== section) return;
    set({
      ...s.parked,
      parked: onTable(s),
      recentEvents: [],
      selectedCardIds: [],
      handRevealed: false,
    });
  },

  reset: () =>
    set({
      game: null,
      recentEvents: [],
      selectedCardIds: [],
      handRevealed: false,
      campaignPresetId: null,
      stats: null,
      earnedThisGame: [],
    }),

  swap: (playerIdx, handId, faceUpId) =>
    set((s) =>
      s.game ? { game: engine.swapCards(s.game, playerIdx, handId, faceUpId) } : s,
    ),

  finishSwap: (playerIdx) =>
    set((s) =>
      s.game
        ? { game: engine.finishSwap(s.game, playerIdx), handRevealed: false }
        : s,
    ),

  botSwap: (playerIdx) =>
    set((s) => {
      if (!s.game) return s;
      let game = s.game;
      for (const { handCardId, faceUpCardId } of decideBotSwaps(game, playerIdx)) {
        game = engine.swapCards(game, playerIdx, handCardId, faceUpCardId);
      }
      return { game: engine.finishSwap(game, playerIdx), handRevealed: false };
    }),

  toggleSelect: (id) =>
    set((s) =>
      s.game
        ? { selectedCardIds: toggleCard(s.game.players[s.game.currentPlayerIndex], s.selectedCardIds, id) }
        : s,
    ),

  selectRank: (id) =>
    set((s) =>
      s.game
        ? { selectedCardIds: toggleRank(s.game.players[s.game.currentPlayerIndex], s.selectedCardIds, id) }
        : s,
    ),

  clearSelection: () => set({ selectedCardIds: [] }),

  playSelected: (swapTargetId) => {
    const { game, selectedCardIds, handRevealed } = get();
    if (!game || selectedCardIds.length === 0) return;
    const prevIdx = game.currentPlayerIndex;
    const r = engine.playCards(game, game.currentPlayerIndex, selectedCardIds, {
      swapTargetId,
    });
    const ach = achievementsFor(get(), game, r);
    // Keep hand revealed only if the SAME player still holds the turn (e.g. burn).
    const stillSamePlayer = r.state.currentPlayerIndex === prevIdx;
    // On a rejected play, keep the selection so the player can adjust it
    // instead of re-tapping everything from scratch.
    const rejected = r.events.some((e) => e.type === 'playRejected');
    set({
      game: r.state,
      recentEvents: r.events,
      selectedCardIds: rejected ? selectedCardIds : [],
      handRevealed: stillSamePlayer ? handRevealed : false,
      ...ach,
    });
  },

  playFaceDown: (id) => {
    const { game, handRevealed } = get();
    if (!game) return;
    const prevIdx = game.currentPlayerIndex;
    const r = engine.playCards(game, game.currentPlayerIndex, [id]);
    const stillSamePlayer = r.state.currentPlayerIndex === prevIdx;
    const ach = achievementsFor(get(), game, r);
    set({
      game: r.state,
      recentEvents: r.events,
      selectedCardIds: [],
      handRevealed: stillSamePlayer ? handRevealed : false,
      ...ach,
    });
  },

  pickup: () => {
    const { game } = get();
    if (!game) return;
    const r = engine.pickupPile(game, game.currentPlayerIndex);
    const ach = achievementsFor(get(), game, r);
    // Pick up always ends turn — clear privacy reveal.
    set({
      game: r.state,
      recentEvents: r.events,
      selectedCardIds: [],
      handRevealed: false,
      ...ach,
    });
  },

  revealHand: () => set({ handRevealed: true }),
  hideHand: () => set({ handRevealed: false }),
    }),
    {
      name: 'shed-game-v1',
      version: GAME_SAVE_VERSION,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        game: s.game,
        parked: s.parked,
        campaignPresetId: s.campaignPresetId,
        stats: s.stats,
        earnedThisGame: s.earnedThisGame,
      }),
      // Any other version: start with no game rather than guess at its shape.
      migrate: () => ({
        game: null,
        parked: null,
        campaignPresetId: null,
        stats: null,
        earnedThisGame: [],
      }),
    },
  ),
);

/**
 * False until the saved game (if any) has loaded from the device. Screens
 * that send you home when there's no game wait for this first, so a
 * refresh on the table doesn't bounce to the menu before the save arrives.
 */
export function useGameHydrated(): boolean {
  const [hydrated, setHydrated] = useState(() => useGameStore.persist.hasHydrated());
  useEffect(() => {
    setHydrated(useGameStore.persist.hasHydrated());
    return useGameStore.persist.onFinishHydration(() => setHydrated(true));
  }, []);
  return hydrated;
}

/**
 * Run one engine action through achievement tracking: in-game feats on
 * every action, plus wins, streaks and the campaign when the game ends
 * (finishGame, which also writes the record book). Unlocks are saved to
 * achievementStore; returns the store fields to set.
 */
function achievementsFor(
  store: Pick<GameStore, 'stats' | 'earnedThisGame' | 'campaignPresetId'>,
  prev: GameState,
  r: { state: GameState; events: GameEvent[] },
): Pick<GameStore, 'stats' | 'earnedThisGame'> {
  const stats = store.stats ?? newGameStats(prev.players.length);
  const t = trackAction(prev, r.events, r.state, stats);
  const ids = [...t.earned];
  if (r.state.phase === 'gameOver' && prev.phase !== 'gameOver') {
    ids.push(...finishGame(r.state, t.stats, { campaignId: store.campaignPresetId }));
  }
  const fresh = useAchievementStore.getState().unlock(ids);
  return { stats: t.stats, earnedThisGame: [...store.earnedThisGame, ...fresh] };
}
