import AsyncStorage from '@react-native-async-storage/async-storage';
import { GAME_SAVE_VERSION, latestSection, savedGame, sectionOnTable, useGameStore } from '../gameStore';
import { getPreset } from '../../campaign/presets';

const SEATS = [{ name: 'You', isBot: false }, { name: 'Friend', isBot: false }];

async function saved() {
  const raw = await AsyncStorage.getItem('shed-game-v1');
  return raw ? JSON.parse(raw) : null;
}

const store = () => useGameStore.getState();
const waiting = () => ({
  campaign: savedGame(store(), 'campaign'),
  freePlay: savedGame(store(), 'freePlay'),
});

describe('a game for each section', () => {
  beforeEach(() => useGameStore.setState({ parked: null }));
  afterEach(() => {
    store().reset();
    useGameStore.setState({ parked: null });
  });

  test('dealing in one leaves the other waiting, and each can be resumed', () => {
    store().startGame(SEATS, getPreset('super-tens'), 'super-tens');
    store().finishSwap(0);
    const campaign = store().game;
    const { stats } = store();
    store().startGame(SEATS);
    const freePlay = store().game;
    expect(waiting()).toEqual({ campaign, freePlay });
    expect(sectionOnTable(store())).toBe('freePlay');

    store().revealHand();
    store().resume('campaign');
    expect(store()).toMatchObject({ game: campaign, campaignPresetId: 'super-tens', stats });
    // Whoever picks it up starts behind the gate, with nothing chosen.
    expect(store()).toMatchObject({ handRevealed: false, selectedCardIds: [], recentEvents: [] });
    expect(waiting()).toEqual({ campaign, freePlay });

    store().resume('campaign'); // already on the table
    expect(store().game).toBe(campaign);
    store().resume('freePlay');
    expect(store()).toMatchObject({ game: freePlay, campaignPresetId: null });
    expect(waiting()).toEqual({ campaign, freePlay });
  });

  test('a new game replaces the one from its own section only', () => {
    store().startGame(SEATS, getPreset('jake-classic'), 'jake-classic');
    const campaign = store().game;
    store().startGame(SEATS);
    store().startGame(SEATS);
    expect(waiting().campaign).toBe(campaign);
    // From the map, with the free play game on the table: that one waits.
    const freePlay = store().game;
    store().startGame(SEATS, getPreset('super-tens'), 'super-tens');
    expect(waiting().freePlay).toBe(freePlay);
    expect(waiting().campaign).not.toBe(campaign);
    expect(waiting().campaign!.ruleConfig.id).toBe('super-tens');
  });

  test('finishing with one does not touch the other', () => {
    store().startGame(SEATS);
    const freePlay = store().game;
    store().startGame(SEATS, getPreset('jake-classic'), 'jake-classic');
    store().reset();
    expect(waiting()).toEqual({ campaign: null, freePlay });
    expect(sectionOnTable(store())).toBeNull();
    expect(latestSection(store())).toBe('freePlay');
    // …and the next campaign game doesn't push it out either.
    store().startGame(SEATS, getPreset('jake-classic'), 'jake-classic');
    expect(waiting().freePlay).toBe(freePlay);
    store().resume('freePlay');
    store().reset();
    expect(waiting().freePlay).toBeNull();
    expect(waiting().campaign).not.toBeNull();
  });

  test('resuming a section with nothing in it changes nothing', () => {
    store().startGame(SEATS);
    const before = store().game;
    store().resume('campaign');
    expect(store().game).toBe(before);
  });

  test('both survive a restart', async () => {
    store().startGame(SEATS, getPreset('jake-classic'), 'jake-classic');
    store().startGame(SEATS);
    const before = waiting();
    const text = (await AsyncStorage.getItem('shed-game-v1'))!;
    store().reset();
    useGameStore.setState({ parked: null });
    await AsyncStorage.setItem('shed-game-v1', text);
    await useGameStore.persist.rehydrate();
    expect(waiting()).toEqual(before);
  });

  test('a game saved before sections had their own is in the right one', async () => {
    store().startGame(SEATS, getPreset('jake-classic'), 'jake-classic');
    const { game, stats, earnedThisGame } = store();
    store().reset();
    for (const campaignPresetId of ['jake-classic', null]) {
      await AsyncStorage.setItem('shed-game-v1', JSON.stringify({
        state: { game, campaignPresetId, stats, earnedThisGame },
        version: GAME_SAVE_VERSION,
      }));
      await useGameStore.persist.rehydrate();
      expect(waiting()).toEqual(
        campaignPresetId ? { campaign: game, freePlay: null } : { campaign: null, freePlay: game },
      );
    }
  });
});

describe('saving the game in progress', () => {
  test('a game survives a restart, and comes back behind the privacy gate', async () => {
    useGameStore.getState().startGame(SEATS, getPreset('jake-classic'), 'jake-classic');
    for (let i = 0; i < 2; i++) useGameStore.getState().finishSwap(i);
    useGameStore.getState().revealHand();
    const before = useGameStore.getState();
    const card = before.game!.players[before.game!.currentPlayerIndex].hand[0];
    useGameStore.getState().toggleSelect(card.id);
    expect((await saved()).version).toBe(GAME_SAVE_VERSION);

    // "Restart": blank the in-memory store without touching the save.
    useGameStore.setState(
      { game: null, campaignPresetId: null, stats: null, earnedThisGame: [],
        selectedCardIds: [], handRevealed: false, recentEvents: [] },
    );
    await AsyncStorage.setItem('shed-game-v1', JSON.stringify({
      state: { game: before.game, campaignPresetId: before.campaignPresetId,
        stats: before.stats, earnedThisGame: before.earnedThisGame },
      version: GAME_SAVE_VERSION,
    }));
    await useGameStore.persist.rehydrate();

    const after = useGameStore.getState();
    expect(after.game).toEqual(before.game);
    expect(after.campaignPresetId).toBe('jake-classic');
    expect(after.stats).toEqual(before.stats);
    // Nothing a second player shouldn't see carries over.
    expect(after.handRevealed).toBe(false);
    expect(after.selectedCardIds).toEqual([]);
  });

  test('leaving a finished game clears the save', async () => {
    useGameStore.getState().startGame(SEATS);
    expect((await saved()).state.game).not.toBeNull();
    useGameStore.getState().reset();
    expect((await saved()).state.game).toBeNull();
  });

  test('a save from another version is dropped', async () => {
    await AsyncStorage.setItem('shed-game-v1', JSON.stringify({
      state: {
        game: { phase: 'somethingOld' }, campaignPresetId: 'x', stats: null, earnedThisGame: [],
        parked: { game: { phase: 'somethingOld' }, campaignPresetId: null, stats: null, earnedThisGame: [] },
      },
      version: GAME_SAVE_VERSION - 1,
    }));
    await useGameStore.persist.rehydrate();
    expect(useGameStore.getState().game).toBeNull();
    expect(useGameStore.getState().parked).toBeNull();
    expect(useGameStore.getState().campaignPresetId).toBeNull();
  });
});
