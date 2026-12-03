// Computertegenstander. Ziet enkel zijn eigen team en wat zichtbaar op het veld staat.
export const speciesOf = (details) => details.split(',')[0];
export const fainted = (p) => p.condition.endsWith(' fnt');

export function effectiveness(dex, type, species) {
  const types = dex.species.get(species).types;
  if (!dex.getImmunity(type, types)) return 0;
  return 2 ** dex.getEffectiveness(type, types);
}

export function scoreMove(dex, moveName, attacker, defender) {
  const move = dex.moves.get(moveName);
  if (move.category === 'Status') return 25;
  const stab = dex.species.get(attacker).types.includes(move.type) ? 1.5 : 1;
  const accuracy = move.accuracy === true ? 1 : move.accuracy / 100;
  return (move.basePower || 60) * stab * accuracy * effectiveness(dex, move.type, defender);
}

function matchup(dex, p, foe) {
  const me = speciesOf(p.details);
  const offence = Math.max(...p.moves.map((m) => scoreMove(dex, m, me, foe)));
  const danger = Math.max(...dex.species.get(foe).types.map((t) => effectiveness(dex, t, me)));
  return offence / (0.5 + danger);
}

export function choose(dex, request, foe, random = Math.random) {
  if (request.wait) return null;
  if (request.teamPreview) return 'default';
  const team = request.side.pokemon;
  if (request.forceSwitch) {
    const options = team
      .map((p, i) => ({ p, slot: i + 1 }))
      .filter(({ p }) => !p.active && !fainted(p));
    if (!options.length) return 'pass';
    if (foe) options.sort((a, b) => matchup(dex, b.p, foe) - matchup(dex, a.p, foe));
    return `switch ${options[0].slot}`;
  }
  const me = speciesOf(team.find((p) => p.active).details);
  const moves = request.active[0].moves
    .map((m, i) => ({ m, slot: i + 1 }))
    .filter(({ m }) => !m.disabled && m.pp !== 0)
    .map((o) => ({ ...o, score: (foe ? scoreMove(dex, o.m.move, me, foe) : 50) * (0.85 + random() * 0.3) }))
    .sort((a, b) => b.score - a.score);
  return moves.length ? `move ${moves[0].slot}` : 'default';
}
