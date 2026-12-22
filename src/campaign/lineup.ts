/**
 * Seating a table: the names, hosts and rules that go with a lineup.
 * Shared by the setup screen and online tables (src/online/hostedTable.ts).
 */
import { PlayerConfig, RuleConfig } from '../engine/types';
import { characterByName, opponentsFor } from './characters';
import { RULE_PRESETS } from './presets';

/** Lowest "Bot N" nobody at the table is using, so adding and removing
 *  players never produces two bots with the same name. */
export function nextBotName(seated: readonly { name: string }[]): string {
  const taken = new Set(seated.map((p) => p.name));
  let n = 1;
  while (taken.has(`Bot ${n}`)) n++;
  return `Bot ${n}`;
}

/** A table's own hosts as bots, each with their play style. */
export function castFor(presetId: string): PlayerConfig[] {
  return opponentsFor(presetId).map((c) => ({ name: c.name, isBot: true, botStyle: c.botStyle }));
}

/**
 * The lineup as dealt. At seat-rules tables (the Outlaw Pass, the Council)
 * each host brings the rules of their own table, matched by name like
 * portraits are.
 */
export function withSeatRules(players: readonly PlayerConfig[], preset: RuleConfig): PlayerConfig[] {
  return players.map((p) => {
    const home = p.isBot && preset.seatRules ? characterByName(p.name)?.homeTable : undefined;
    return home && RULE_PRESETS[home] ? { ...p, rules: RULE_PRESETS[home] } : p;
  });
}
