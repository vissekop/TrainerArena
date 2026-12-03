import { choose, speciesOf } from './ai.js';

const FORMAT = 'gen9customgame';

const toSet = (m, level) => ({
  name: m.species, species: m.species, ability: m.ability, item: m.item,
  moves: m.moves, level, nature: 'Hardy', gender: '',
  evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
  ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
});

const parseHp = (condition) => {
  const [hp, status = ''] = condition.split(' ');
  if (status === 'fnt' || hp === '0') return { percent: 0, status: 'fnt' };
  const [now, max] = hp.split('/').map(Number);
  return { percent: Math.max(1, Math.round((now / max) * 100)), status };
};

const nameOf = (ident = '') => ident.split(': ')[1] ?? ident;

// Vertaalt een regel van het Showdown-protocol naar de veldstatus en het logboek.
export function applyLine(state, line, names) {
  const [, cmd, a = '', b = '', c = ''] = line.split('|');
  const side = a.slice(0, 2);
  const who = side === 'p2' ? `${names.p2}s ${nameOf(a)}` : nameOf(a);
  const say = (text) => state.log.push(text);
  const mon = state.active[side];
  switch (cmd) {
    case 'switch': case 'drag': case 'replace':
      state.active[side] = { species: speciesOf(b), ...(c ? parseHp(c) : mon) };
      say(`${side === 'p1' ? 'Jij stuurt' : `${names.p2} stuurt`} ${speciesOf(b)} het veld in.`); break;
    case 'detailschange': case '-formechange':
      if (mon) mon.species = speciesOf(b); break;
    case '-damage': case '-heal': case '-sethp':
      if (mon) Object.assign(mon, parseHp(b)); break;
    case '-status': if (mon) mon.status = b; say(`${who} heeft nu status ${b}.`); break;
    case '-curestatus': if (mon) mon.status = ''; say(`${who} is genezen.`); break;
    case 'move': say(`${who} gebruikt ${b}!`); break;
    case 'faint': say(`${who} is uitgeschakeld.`); break;
    case '-supereffective': say('Supereffectief!'); break;
    case '-resisted': say('Niet erg effectief…'); break;
    case '-immune': say(`Geen effect op ${who}.`); break;
    case '-crit': say('Voltreffer!'); break;
    case '-miss': say('De aanval mist.'); break;
    case '-fail': say('Maar het mislukt.'); break;
    case '-boost': say(`${who}: ${b} +${c}.`); break;
    case '-unboost': say(`${who}: ${b} -${c}.`); break;
    case '-weather': if (!line.includes('[upkeep]')) say(a === 'none' ? 'Het weer klaart op.' : `Weer: ${a}.`); break;
    case 'turn': say(`— Beurt ${a} —`); break;
    case 'win': state.winner = a; break;
    case 'tie': state.winner = 'tie'; break;
  }
}

export function startBattle({ sim, playerName, playerTeam, trainer, onUpdate }) {
  const { BattleStreams, Teams, Dex } = sim;
  const streams = BattleStreams.getPlayerStreams(new BattleStreams.BattleStream());
  const names = { p1: playerName, p2: trainer.name };
  const state = { active: {}, log: [], request: null, winner: null, error: '' };
  let stopped = false;
  let timer = null;

  const notify = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (!stopped) onUpdate(state); }, 30);
  };
  const fail = (err) => { console.error(err); state.error = String(err?.message ?? err); notify(); };

  async function runPlayer() {
    for await (const chunk of streams.p1) {
      if (stopped) return;
      for (const line of chunk.split('\n')) {
        if (line.startsWith('|request|')) {
          const request = JSON.parse(line.slice('|request|'.length));
          if (request.teamPreview) streams.p1.write('default');
          else state.request = request.wait ? null : request;
        } else if (line.startsWith('|error|')) {
          state.error = line.slice('|error|'.length);
          state.request = state.lastRequest;
        } else {
          applyLine(state, line, names);
        }
      }
      notify();
    }
  }

  async function runTrainer() {
    let request = null;
    let foe = null;
    for await (const chunk of streams.p2) {
      if (stopped) return;
      let decide = false;
      for (const line of chunk.split('\n')) {
        const parts = line.split('|');
        if (['switch', 'drag', 'replace'].includes(parts[1]) && parts[2].startsWith('p1')) foe = speciesOf(parts[3]);
        if (parts[1] === 'request') { request = JSON.parse(line.slice('|request|'.length)); decide = true; }
        if (parts[1] === 'error') streams.p2.write('default');
      }
      // Kort wachten zodat de beurtinfo (wie staat er nu) eerst binnenkomt.
      if (decide) {
        const current = request;
        setTimeout(() => {
          const choice = !stopped && choose(Dex.forFormat(FORMAT), current, foe);
          if (choice) streams.p2.write(choice);
        }, 20);
      }
    }
  }

  runPlayer().catch(fail);
  runTrainer().catch(fail);

  const player = (name, team, level) => JSON.stringify({ name, team: Teams.pack(team.map((m) => toSet(m, level))) });
  Promise.resolve(streams.omniscient.write(
    `>start ${JSON.stringify({ formatid: FORMAT })}\n` +
    `>player p1 ${player(playerName, playerTeam, 50)}\n` +
    `>player p2 ${player(trainer.name, trainer.team, trainer.level)}`,
  )).catch(fail);

  return {
    choose(choice) {
      state.lastRequest = state.request;
      state.request = null;
      state.error = '';
      onUpdate(state);
      streams.p1.write(choice);
    },
    stop() { stopped = true; clearTimeout(timer); },
  };
}
