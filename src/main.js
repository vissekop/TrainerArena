import * as sim from '@pkmn/sim';
import { TRAINERS, PRESETS } from './trainers.js';
import { startBattle } from './battle.js';
import { speciesOf, fainted } from './ai.js';

const app = document.getElementById('app');
const SAVE = 'trainer-arena-v1';
const save = load();
let battle = null;

function load() {
  const base = { beaten: [], preset: 'Gebalanceerd', paste: '' };
  try { return { ...base, ...JSON.parse(localStorage.getItem(SAVE)) }; } catch { return base; }
}
function persist() { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* opslag geblokkeerd */ } }

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}
const button = (text, onclick, props = {}) => el('button', { type: 'button', textContent: text, onclick, ...props });
const typesOf = (species) => sim.Dex.species.get(species).types;
const badges = (species) => el('span', { className: 'types' },
  ...typesOf(species).map((t) => el('span', { className: `type ${t.toLowerCase()}`, textContent: t })));

function playerTeam() {
  if (save.preset !== 'Eigen team') return PRESETS[save.preset] ?? PRESETS.Gebalanceerd;
  const sets = sim.Teams.import(save.paste) ?? [];
  return sets.slice(0, 6).map((s) => ({ species: s.species || s.name, ability: s.ability, item: s.item, moves: s.moves }));
}

function teamError(team) {
  if (!team.length) return 'Plak eerst een team in Showdown-formaat.';
  for (const m of team) {
    if (!sim.Dex.species.get(m.species).exists) return `Onbekende Pokémon: ${m.species}`;
    if (!m.moves?.length) return `${m.species} heeft geen moves.`;
    const bad = m.moves.find((move) => !sim.Dex.moves.get(move).exists);
    if (bad) return `Onbekende move bij ${m.species}: ${bad}`;
  }
  return '';
}

function home() {
  battle?.stop();
  battle = null;
  const paste = el('textarea', { value: save.paste, rows: 8, placeholder: 'Plak hier een Showdown-export…',
    hidden: save.preset !== 'Eigen team', oninput: (e) => { save.paste = e.target.value; persist(); } });
  const select = el('select', { id: 'preset', onchange: (e) => { save.preset = e.target.value; persist(); home(); } },
    ...[...Object.keys(PRESETS), 'Eigen team'].map((n) => el('option', { value: n, textContent: n, selected: n === save.preset })));
  const message = el('p', { className: 'error', role: 'alert' });

  const ladder = TRAINERS.map((t, i) => {
    const beaten = save.beaten.includes(t.id);
    const locked = i > 0 && !save.beaten.includes(TRAINERS[i - 1].id);
    return el('li', { className: `trainer${beaten ? ' beaten' : ''}${locked ? ' locked' : ''}` },
      el('div', {},
        el('h3', { textContent: `${i + 1}. ${t.name}${beaten ? ' ✓' : ''}` }),
        el('p', { textContent: `${t.title} · Lv ${t.level}` }),
        el('p', { className: 'muted', textContent: t.team.map((m) => m.species).join(', ') })),
      button(locked ? 'Op slot' : beaten ? 'Opnieuw' : 'Daag uit', () => {
        const team = playerTeam();
        const error = teamError(team);
        if (error) { message.textContent = error; message.scrollIntoView({ block: 'center' }); return; }
        pick(t, team);
      }, { disabled: locked }));
  });

  app.replaceChildren(
    el('h1', { textContent: 'Trainer Arena' }),
    el('p', { textContent: `Versla de iconische trainers één voor één. ${save.beaten.length}/${TRAINERS.length} verslagen.` }),
    el('section', {}, el('label', { htmlFor: 'preset', textContent: 'Jouw team ' }), select, paste, message),
    el('ol', { className: 'ladder' }, ...ladder),
    button('Voortgang wissen', () => { save.beaten = []; persist(); home(); }, { className: 'quiet' }));
}

function pick(trainer, team) {
  const size = Math.min(trainer.team.length, team.length);
  const chosen = [];
  const draw = () => {
    app.replaceChildren(
      el('h1', { textContent: `Tegen ${trainer.name}` }),
      el('blockquote', { textContent: trainer.intro }),
      el('p', { textContent: `Kies ${size} Pokémon. De eerste die je kiest begint.` }),
      el('div', { className: 'grid' }, ...team.map((m, i) => {
        const order = chosen.indexOf(i);
        return button('', () => {
          if (order >= 0) chosen.splice(order, 1);
          else if (chosen.length < size) chosen.push(i);
          draw();
        }, { className: order >= 0 ? 'card chosen' : 'card' });
      }).map((card, i) => {
        const order = chosen.indexOf(i);
        card.append(el('strong', { textContent: `${order >= 0 ? `${order + 1}. ` : ''}${team[i].species}` }),
          badges(team[i].species), el('small', { textContent: team[i].moves.join(' · ') }));
        return card;
      })),
      el('div', { className: 'row' },
        button('Start gevecht', () => fight(trainer, chosen.map((i) => team[i])), { disabled: chosen.length !== size }),
        button('Terug', home, { className: 'quiet' })));
  };
  draw();
}

function fight(trainer, team) {
  battle = startBattle({ sim, playerName: 'Jij', playerTeam: team, trainer, onUpdate: (state) => draw(state) });
  app.replaceChildren(el('p', { textContent: 'Gevecht wordt gestart…' }));

  function side(mon, label) {
    if (!mon) return el('div', { className: 'mon' });
    return el('div', { className: 'mon' },
      el('p', { className: 'muted', textContent: label }),
      el('h2', { textContent: mon.species }),
      badges(mon.species),
      el('progress', { max: 100, value: mon.percent, ariaLabel: `HP ${mon.species}` }),
      el('p', { textContent: `${mon.percent}% HP ${mon.status.toUpperCase()}` }));
  }

  function controls(state) {
    if (state.winner) {
      const won = state.winner === 'Jij';
      if (won && !save.beaten.includes(trainer.id)) { save.beaten.push(trainer.id); persist(); }
      return el('div', { className: 'result' },
        el('h2', { textContent: won ? `Je hebt ${trainer.name} verslagen!` : state.winner === 'tie' ? 'Gelijkspel.' : `${trainer.name} wint.` }),
        button('Naar de ladder', home),
        !won && button('Opnieuw proberen', () => { battle.stop(); fight(trainer, team); }));
    }
    const request = state.request;
    if (!request) return el('p', { textContent: 'Wachten…' });
    const forced = Boolean(request.forceSwitch);
    const active = request.active?.[0];
    const moves = !forced && active && el('div', { className: 'grid moves' }, ...active.moves.map((m, i) => {
      const data = sim.Dex.moves.get(m.id);
      return button(`${m.move}${m.maxpp ? ` (${m.pp}/${m.maxpp})` : ''}`, () => battle.choose(`move ${i + 1}`),
        { className: `move ${data.type.toLowerCase()}`, disabled: Boolean(m.disabled),
          title: `${data.type} · ${data.category} · kracht ${data.basePower || '—'}` });
    }));
    const bench = el('div', { className: 'grid' }, ...request.side.pokemon.map((p, i) =>
      button(`${speciesOf(p.details)} · ${p.condition}`, () => battle.choose(`switch ${i + 1}`),
        { disabled: p.active || fainted(p) || Boolean(active?.trapped && !forced) })));
    return el('div', {}, moves, el('h3', { textContent: forced ? 'Kies je volgende Pokémon' : 'Wisselen' }), bench);
  }

  function draw(state) {
    const log = el('div', { className: 'log', role: 'log' }, ...state.log.map((line) => el('p', { textContent: line })));
    app.replaceChildren(
      el('div', { className: 'row' }, el('h1', { textContent: `Jij vs ${trainer.name}` }), button('Opgeven', home, { className: 'quiet' })),
      el('div', { className: 'field' }, side(state.active.p1, 'Jij'), side(state.active.p2, trainer.name)),
      log,
      el('p', { className: 'error', role: 'alert', textContent: state.error }),
      controls(state));
    log.scrollTop = log.scrollHeight;
  }
}

home();
