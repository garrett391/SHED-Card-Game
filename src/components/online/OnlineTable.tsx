import { useEffect, useRef, useState } from 'react';
import { playSfx } from '../../audio/sfx';
import { swapTargets } from '../../engine/engine';
import { Card, GameEvent } from '../../engine/types';
import { useLongWait } from '../../online/hooks';
import { useOnlineStore } from '../../online/onlineStore';
import { absence, botPlaysFor, seatOf, waitingOn } from '../../online/seats';
import { useProfileStore } from '../../store/profileStore';
import { describeAction, flipOutcome, soundOf, summarizeRecent } from '../../table/describeEvents';
import { pacingFor } from '../../table/pacing';
import { needsSwapTarget } from '../../table/selection';
import { SeatedStickUp, stickUpFrom } from '../../table/stickUp';
import { turnCaption } from '../../table/tableTalk';
import { useAutoClear } from '../../table/useAutoClear';
import { Caption } from '../ActionCaption';
import { BUBBLE_MS } from '../OpponentStrip';
import { FlipResultGate, SwapTargetPicker } from '../TableGates';
import { TableTalk, TableView } from '../TableView';
import { OnlineAlert } from './OnlineAlert';
import { QuickChat } from './QuickChat';

/** A character answering somebody else's play takes a moment to do it. */
const HECKLE_MS = 600;

/** Whose turn made these events. */
function actorOf(events: readonly GameEvent[]): number | null {
  for (const e of events) {
    if (e.type === 'cardsPlayed' || e.type === 'pileTakenUp') return e.playerId;
  }
  return null;
}

/**
 * The table during an online game.
 *
 * Unlike the table on this device (app/game.tsx) it never holds the game
 * up: the others are playing on theirs. What just happened arrives in the
 * store as `latest`, and this shows it, whoever did it. Anything that
 * covers the screen is only for the player it concerns, and the game goes
 * on underneath.
 */
export function OnlineTable({ onFinished }: { onFinished: () => void }) {
  const game = useOnlineStore((s) => s.game)!;
  const me = useOnlineStore((s) => s.me);
  const room = useOnlineStore((s) => s.room)!;
  const status = useOnlineStore((s) => s.status);
  const hosting = useOnlineStore((s) => s.hosting);
  const latest = useOnlineStore((s) => s.latest);
  const said = useOnlineStore((s) => s.said);
  const selectedCardIds = useOnlineStore((s) => s.selectedCardIds);
  const earnedThisGame = useOnlineStore((s) => s.earnedThisGame);
  const { toggleSelect, selectRank, playSelected, playFaceDown, pickup, change } =
    useOnlineStore.getState();
  const pacing = pacingFor(useProfileStore((s) => s.gameSpeed));

  const [notice, setNotice] = useState<string | null>(null);
  const [caption, setCaption] = useState<Caption | null>(null);
  // While set, the caption is news. A character's line waits for it to pass.
  const [news, setNews] = useState<{ line: Omit<TableTalk, 'nonce'> | null; ms: number } | null>(null);
  const [talk, setTalk] = useState<TableTalk | null>(null);
  const [flipResult, setFlipResult] = useState<{ card: Card; success: boolean } | null>(null);
  const [stickUp, setStickUp] = useState<SeatedStickUp | null>(null);
  const [swapPicking, setSwapPicking] = useState(false);
  const [chatting, setChatting] = useState(false);
  const lastPlayAt = useRef(0);
  // What had already happened when we got here is old news.
  const shown = useRef(latest);

  useAutoClear(notice, () => setNotice(null), 1800);
  useAutoClear(caption, () => setCaption(null), pacing.captionMs);
  useAutoClear(news, () => {
    if (news?.line) setTalk({ ...news.line, nonce: Date.now() });
    setNews(null);
  }, news?.ms ?? 0);
  useAutoClear(talk, () => setTalk(null), BUBBLE_MS);

  const mySeat = room.seats[room.you];
  const botHasMyCards = botPlaysFor(mySeat);

  // Show what just happened.
  useEffect(() => {
    const { events, talk: line } = latest;
    if (latest === shown.current || events.length === 0) return;
    shown.current = latest;
    const refusal = events.find((e) => e.type === 'playRejected');
    setNotice(refusal?.type === 'playRejected' ? refusal.reason : null);
    const sound = soundOf(events);
    if (sound) playSfx(sound);

    const actor = actorOf(events);
    if (actor === null) return;
    lastPlayAt.current = Date.now();
    const byMe = actor === me && !botHasMyCards;
    // You know what you just did, unless it was what ended the game.
    if (!byMe || game.phase === 'gameOver') {
      const display = describeAction(events, game.ruleConfig, game.players);
      setCaption({
        emoji: display.emoji,
        text: turnCaption(game.players[actor], display),
        nonce: Date.now(),
      });
    }
    if (byMe) setFlipResult(flipOutcome(events));

    // Only the two people in a stick-up get the panel, with the robber's
    // line in it. Everyone else has the caption.
    const robbery = stickUpFrom(events, game);
    const involved = robbery && (robbery.robberId === me || robbery.victimId === me);
    const quoted = involved && line?.playerId === robbery.robberId;
    if (involved) setStickUp(quoted ? { ...robbery, quote: line.text } : robbery);
    setNews({
      line: quoted ? null : line,
      ms: line && line.playerId !== actor ? HECKLE_MS : pacing.displayMs,
    });
  }, [latest]);

  // When it's over, leave the last play up long enough to be seen, and
  // whatever's covering the screen until it's been read.
  const over = game.phase === 'gameOver';
  useEffect(() => {
    if (!over || flipResult || stickUp) return;
    const left = lastPlayAt.current + pacing.displayMs - Date.now();
    const timer = setTimeout(onFinished, Math.max(0, left));
    return () => clearTimeout(timer);
  }, [over, flipResult, stickUp]);

  const player = game.players[me];
  const current = game.players[game.currentPlayerIndex];
  const currentSeat = seatOf(room, current.id)?.seat;
  const myTurn = game.phase === 'playing' && current.id === me;
  const acting = myTurn && status === 'on' && !botHasMyCards ? player : null;
  // Choosing whose hand to take is over when the turn it's for is.
  if (swapPicking && !acting) setSwapPicking(false);

  // The host can have a bot play for someone who isn't there, or seems not
  // to be, so the rest of the table isn't stuck.
  const longWait = useLongWait(`${game.log.length} ${current.id}`);
  const stuck = hosting
    ? waitingOn(room, game).find(({ seat }) => longWait || seat.status === 'away')
    : undefined;

  if (flipResult) {
    return (
      <FlipResultGate
        playerName={player.name}
        card={flipResult.card}
        success={flipResult.success}
        onContinue={() => setFlipResult(null)}
      />
    );
  }
  if (swapPicking && acting) {
    return (
      <SwapTargetPicker
        targets={swapTargets(game, me).map((id) => game.players[id])}
        onPick={(id) => {
          setSwapPicking(false);
          playSelected(id);
        }}
        onCancel={() => setSwapPicking(false)}
      />
    );
  }

  const title = over
    ? 'Game over'
    : (current.isBot ? `${current.name} is thinking…`
      : currentSeat && botPlaysFor(currentSeat) ? `A bot plays for ${current.id === me ? 'you' : current.name}`
      : current.id === me ? 'Your turn'
      : `${current.name}'s turn`) +
      // Seat-rules tables: name whose rules this turn is played by.
      (current.rules ? ` · ${current.rules.name}` : '');

  return (
    <>
      <TableView
        game={game}
        acting={acting}
        watching={player}
        title={title}
        recent={
          latest.events.length > 0
            ? summarizeRecent(latest.events, game.players, game.ruleConfig)
            : undefined
        }
        notice={notice ?? undefined}
        action={
          stuck && {
            label: 'Let a bot play',
            onPress: () => change({ type: 'standIn', seat: stuck.index }),
          }
        }
        alert={<OnlineAlert />}
        noteOn={(p) => {
          const seat = seatOf(room, p.id)?.seat;
          return seat && absence(seat);
        }}
        caption={caption}
        captionHighlighted={!!news}
        talk={talk}
        said={said}
        onChat={() => setChatting(true)}
        selectedIds={selectedCardIds}
        onToggle={toggleSelect}
        onSelectRank={selectRank}
        onFlip={playFaceDown}
        onPlay={() => {
          if (selectedCardIds.length === 0) setNotice('Select a card first');
          else if (needsSwapTarget(game, selectedCardIds)) setSwapPicking(true);
          else playSelected();
        }}
        onPickup={pickup}
        stickUp={stickUp}
        isYou={(id) => id === me}
        onStickUpClose={() => setStickUp(null)}
        earned={earnedThisGame}
      />
      <QuickChat visible={chatting} onClose={() => setChatting(false)} />
    </>
  );
}
