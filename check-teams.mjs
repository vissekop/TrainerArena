// Controleert met de echte Showdown-data of alle namen in trainers.js bestaan.
import { Dex } from '@pkmn/sim';
import { TRAINERS, PRESETS } from './src/trainers.js';
const teams = [...TRAINERS.map((t) => [t.name, t.team]), ...Object.entries(PRESETS)];
let errors = 0;
for (const [owner, team] of teams) for (const m of team) {
  const checks = [['species', m.species], ['abilities', m.ability], ['items', m.item], ...m.moves.map((v) => ['moves', v])];
  for (const [kind, name] of checks) if (name && !Dex[kind].get(name).exists) { console.log(`${owner}: onbekend ${kind}: ${name}`); errors++; }
}
console.log(errors ? `${errors} fout(en)` : 'Alle teams in orde.');
process.exit(errors ? 1 : 0);
