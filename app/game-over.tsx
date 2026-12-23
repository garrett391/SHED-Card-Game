import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { GameResults, ResultButton, ResultButtonRow } from '../src/components/GameResults';
import { useGameHydrated, useGameStore } from '../src/store/gameStore';
import { isUnlocked, useCampaignStore } from '../src/store/campaignStore';
import { RULE_PRESETS, PRESET_ORDER, SIDE_TABLES } from '../src/campaign/presets';
import { CINEMATICS, ENDING_ID } from '../src/campaign/story';
import { endLine, endLinesFor, opponentsFor } from '../src/campaign/characters';

/**
 * How the game went (GameResults), and where to from here: another game in
 * free play, or on along the road in the campaign.
 */
export default function GameOverScreen() {
  const router = useRouter();
  const game = useGameStore((s) => s.game);
  const stats = useGameStore((s) => s.stats);
  const reset = useGameStore((s) => s.reset);
  const campaignPresetId = useGameStore((s) => s.campaignPresetId);
  const earnedThisGame = useGameStore((s) => s.earnedThisGame);
  const completed = useCampaignStore((s) => s.completed);
  const lastUnlockedId = useCampaignStore((s) => s.lastUnlockedId);
  const acknowledgeUnlock = useCampaignStore((s) => s.acknowledgeUnlock);
  const unlockedPreset = lastUnlockedId ? RULE_PRESETS[lastUnlockedId] : null;

  // The campaign host's parting words. Picked once so re-renders don't
  // swap the line mid-read.
  const [parting] = useState(() => {
    if (!game || !campaignPresetId) return null;
    const hosts = opponentsFor(campaignPresetId).filter((c) => endLinesFor(c, campaignPresetId));
    if (hosts.length === 0) return null;
    const playerWon =
      game.winnerId !== null && !game.players[game.winnerId].isBot;
    // A host who won gets the last word; otherwise (the player won, or a
    // host without lines did) any host may speak, so every voice gets heard.
    const winnerName = game.winnerId !== null ? game.players[game.winnerId].name : null;
    const host =
      (!playerWon && hosts.find((c) => c.name === winnerName)) ||
      hosts[Math.floor(Math.random() * hosts.length)];
    const text = endLine(host, playerWon, campaignPresetId);
    return text ? { name: host.name, text } : null;
  });

  // If state was wiped, bail home — but NOT when we wiped it ourselves on
  // the way out. departTo() resets the game store before navigating, which
  // re-fires this effect with game === null; without the guard its
  // router.dismissTo('/') races (and wins against) the intended destination,
  // sending every button to the main menu.
  const departing = useRef(false);
  const hydrated = useGameHydrated();
  useEffect(() => {
    if (hydrated && !game && !departing.current) router.dismissTo('/');
  }, [hydrated, game, router]);

  if (!game) return null;

  const winner = game.winnerId !== null ? game.players[game.winnerId] : null;
  // With exactly one human at the table, the screen talks to them.
  const humans = game.players.filter((p) => !p.isBot);
  const you = humans.length === 1 ? humans[0] : null;

  // ── Campaign continuation ────────────────────────────────────────────────
  // Only games launched from the campaign map get campaign actions — free
  // play with the same preset keeps the generic Play again / Home.
  //
  // "Continue" targets the node AFTER the one just played, so the campaign
  // reads as a linear march: replaying node 1 continues to node 2 (even if
  // it's already beaten), never teleporting across the map to the frontier.
  // After a win the next node is unlocked by definition; the isUnlocked
  // check is belt-and-braces for exotic states. No next node → campaign end.
  const humanWon = winner !== null && !winner.isBot;
  const nextNodeId = (() => {
    if (!campaignPresetId) return null;
    const idx = PRESET_ORDER.indexOf(campaignPresetId);
    const next = idx >= 0 ? PRESET_ORDER[idx + 1] : undefined;
    return next && isUnlocked(completed, next) ? next : null;
  })();

  /** Leave this screen for `route`, clearing transient state first. */
  const departTo = (route: Parameters<typeof router.replace>[0]) => {
    departing.current = true; // suppress the bail-home effect (see above)
    acknowledgeUnlock();
    reset();
    // Home is underneath already: go back to it, so it has no way back here.
    if (route === '/') router.dismissTo('/');
    else router.replace(route);
  };

  // Mirrors the map's node onPress: entering the next node plays its
  // cutscene (which flows into setup itself; Skip is always on screen).
  const continueCampaign = () => {
    if (!nextNodeId) return;
    departTo({
      pathname: CINEMATICS[nextNodeId] ? '/cinematic' : '/setup',
      params: { preset: nextNodeId },
    });
  };

  // Won with a node ahead → march on. Lost → rematch this node. Won the
  // final node → the ending, which returns to the map.
  const primary = !campaignPresetId
    ? { title: 'Play again', onPress: () => departTo('/setup') }
    : humanWon && SIDE_TABLES[campaignPresetId]
    ? { title: 'Back to the map', onPress: () => departTo('/campaign') } // another world: no ladder to march on
    : humanWon && nextNodeId
    ? { title: 'Continue campaign', onPress: continueCampaign }
    : humanWon
    ? { title: 'Continue', onPress: () => departTo({ pathname: '/cinematic', params: { preset: ENDING_ID } }) }
    : { title: 'Try again', onPress: () => departTo({ pathname: '/setup', params: { preset: campaignPresetId } }) };
  const showMap = !!campaignPresetId && (!humanWon || !!nextNodeId);

  return (
    <GameResults
      game={game}
      stats={stats}
      you={you}
      parting={parting}
      earned={earnedThisGame}
      onAchievements={() => router.push('/achievements')}
      news={
        unlockedPreset && {
          label: 'New table unlocked',
          title: unlockedPreset.name,
          text: unlockedPreset.flavorText,
        }
      }
    >
      <ResultButton primary title={primary.title} onPress={primary.onPress} />
      <ResultButtonRow>
        {showMap && <ResultButton title="Campaign map" onPress={() => departTo('/campaign')} />}
        <ResultButton title="Home" onPress={() => departTo('/')} />
      </ResultButtonRow>
    </GameResults>
  );
}
