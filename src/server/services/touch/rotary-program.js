// L4 is separate from the historical XYZ travel verdict. All callers must gate it on the
// installation setting. An unsupported program is refused, even with a travel override.
// Explicit extensions support the native Node page benches.
// eslint-disable-next-line import/extensions
import { parseGrblSentLine, interpretedGrblLine } from '../../lib/grbl-sent-line.js';

const number = (value) => {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const NUMBER = '[-+]?(?:\\d+\\.?\\d*|\\.\\d+)';
const G_GROUPS = { 0: 'motion', 1: 'motion', 17: 'plane', 21: 'units', 90: 'distance', 94: 'feedMode', 54: 'wcs', 55: 'wcs', 56: 'wcs', 57: 'wcs', 58: 'wcs', 59: 'wcs' };
const M_GROUPS = { 2: 'program', 30: 'program', 3: 'spindle', 4: 'spindle', 5: 'spindle', 8: 'coolant', 9: 'coolant' };
const REASONS = {
  expression: 'Expressions et variables interdites avec A configuré.',
  directive: 'Directives CNCjs interdites avec A configuré.',
  axis: 'Axes B et C non pris en charge.',
  home: 'Rappel ou mémorisation G28/G30 interdit avec A configuré.',
  system: 'Commande carte interdite dans un programme avec A configuré.',
  wordSpace: 'Espace à l’intérieur d’un mot : la carte lirait une autre valeur.',
  syntax: 'Syntaxe ou nombre non fini non pris en charge.',
  unsupported: 'Mot non pris en charge dans un programme avec A.',
  duplicate: 'Paramètre répété sur la même ligne.',
  modal: 'Plusieurs commandes du même groupe modal sur la même ligne.',
  motion: 'G0 ou G1 doit être fixé avant tout mouvement X, Y, Z ou A.',
  units: 'G21 doit être fixé avant le premier mot A.',
  distance: 'G90 doit être fixé avant le premier mot A.',
  feedMode: 'G94 doit être fixé avant le premier mot A.',
  feed: 'Une avance F positive doit être fixée au plus tard sur la première ligne en G1.',
  yWithA: 'Une ligne A ne peut pas porter Y.',
  yAfterA: 'En enroulé, aucun mot Y après le premier mot A.',
  afterEnd: 'Aucune commande exécutable admise après M2/M30.',
  wcs: 'Le programme doit conserver le repère dont le décalage A est prouvé.',
  offset: 'Décalage A inconnu ou non prouvé.',
  travel: 'Course A $133 inconnue ou non positive.',
  softLimits: 'Les limites logicielles $20 doivent valoir 1.',
  initialRange: 'Position machine A initiale hors de la course de −$133 à 0°.',
  range: 'Cible A hors course (marge 0,02°). Si A est au zéro machine et que le programme va de 0 vers les angles positifs, tournez A vers le négatif en prévoyant toute l’étendue du programme et un peu plus de 0,02° de marge. Appuyez ensuite sur « Zéro A ici ».'
};

export const rotaryRefusal = (line, reason, params = {}) => ({
  code: 'ETOUCH_START_ROTARY',
line,
reason,
  params: { line, reason, ...params },
  message: 'Ligne ' + line + ' : ' + REASONS[reason]
});

// Full coverage of the compact input, unlike the XYZ walk's permissive word collector.
const wordsOf = (code) => {
  const re = new RegExp('([A-Z])(' + NUMBER + ')', 'g');
  const words = [];
  let at = 0;
  let match;
  while ((match = re.exec(code))) {
    if (match.index !== at || !Number.isFinite(Number(match[2]))) {
      return null;
    }
    words.push({ letter: match[1], value: Number(match[2]), text: match[0] });
    at = re.lastIndex;
  }
  return at === code.length ? words : null;
};

// No unbounded line copies are retained. The program walk keeps only the A targets and
// repère selections needed to recheck current proof/range at both start decisions.
export const analyzeRotaryProgram = (source) => {
  const refusals = [];
  const blocks = [];
  let line = 0;
  const rawLines = String(source).split('\n');
  rawLines.forEach((raw) => {
    // Sender splits only on LF. A CR anywhere else can become another Grbl block;
    // other control/Unicode separators must not disappear during compact interpretation.
    // A single terminal CR is the existing Windows line ending, left untouched for sending.
    const body = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    // eslint-disable-next-line no-control-regex
    const control = /[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(body);
    if (!raw.trim() && !control) {
      return;
    }
    line++;
    const refuse = (reason, params) => refusals.push(rotaryRefusal(line, reason, params));
    if (control) {
      refuse('syntax');
      return;
    }
    // Raw expressions can change the comment structure. Refuse before stripping or evaluating.
    if (/[\[#]/.test(raw)) {
      refuse('expression');
    }
    if (/^\s*%/.test(raw)) {
      refuse('directive');
    }
    const sent = parseGrblSentLine(raw).line;
    const code = interpretedGrblLine(sent);
    if (/^\$/.test(code)) {
      refuse('system');
    }
    if (/[A-Z]\s+[-+\d.]|[\d.+-]\s+[\d.+-]/i.test(sent)) {
      refuse('wordSpace');
    }
    const tokens = wordsOf(code);
    // These global bans must also catch malformed lines without any A.
    const loose = Array.from(code.matchAll(new RegExp('([A-Z])(' + NUMBER + ')', 'g')));
    loose.forEach((m) => {
      if (m[1] === 'B' || m[1] === 'C') {
        refuse('axis', { word: m[0] });
      }
      if (m[1] === 'G' && [28, 30, 28.1, 30.1].includes(Number(m[2]))) {
        refuse('home', { word: m[0] });
      }
    });
    blocks.push({ line, code, tokens, a: tokens ? tokens.some((w) => w.letter === 'A') : /A/.test(code) });
  });
  const aBlocks = blocks.filter((b) => b.a);
  if (!aBlocks.length) {
    return { refusals, program: null };
  }
  const firstLine = aBlocks[0].line;
  const wrapped = aBlocks.some((b) => b.tokens && b.tokens.some((w) => w.letter === 'X' || w.letter === 'Z'));
  const program = { contract: wrapped ? 'wrapped' : 'indexing', line: firstLine, count: aBlocks.length, targets: [], selections: [], yMin: null, yMax: null };
  const state = { motion: null, units: false, distance: false, feedMode: false, feed: null, ended: false };
  blocks.forEach((block) => {
    const { code, tokens } = block;
    const refuse = (reason, params) => refusals.push(rotaryRefusal(block.line, reason, params));
    if (!code) {
      return;
    }
    if (!tokens) {
      refuse('syntax');
      return;
    }
    if (state.ended) {
      refuse('afterEnd');
    }
    const seen = new Set();
    const groups = new Set();
    const has = (letter) => tokens.some((w) => w.letter === letter);
    tokens.forEach(({ letter, value, text }, index) => {
      if (letter === 'G' || letter === 'M') {
        const group = (letter === 'G' ? G_GROUPS : M_GROUPS)[value];
        if (!group) {
          refuse('unsupported', { word: text });
        } else if (groups.has(letter + group)) {
          refuse('modal', { word: text });
        }
        groups.add(letter + group);
        if (letter === 'G') {
          if (value === 0 || value === 1) {
            state.motion = value;
          } else if (value === 21) {
            state.units = true;
          } else if (value === 90) {
            state.distance = true;
          } else if (value === 94) {
            state.feedMode = true;
          } else if (value >= 54 && value <= 59) {
            program.selections.push({ line: block.line, wcs: 'G' + value });
          }
        } else if (value === 2 || value === 30) {
          state.ended = true;
          if (index < tokens.length - 1) {
            refuse('afterEnd');
          }
        }
      } else {
        if (!'XYZAFSTN'.includes(letter)) {
          refuse('unsupported', { word: text });
        }
        if (seen.has(letter)) {
          refuse('duplicate', { word: text });
        }
        seen.add(letter);
        if (letter === 'F') {
          state.feed = value;
          if (!(value > 0)) {
            refuse('feed', { word: text });
          }
        } else if (letter === 'A') {
          program.targets.push({ line: block.line, value });
        } else if (letter === 'Y') {
          program.yMin = program.yMin === null ? value : Math.min(program.yMin, value);
          program.yMax = program.yMax === null ? value : Math.max(program.yMax, value);
        }
      }
    });
    if (['X', 'Y', 'Z', 'A'].some(has) && state.motion === null) {
      refuse('motion');
    }
    if (state.motion === 1 && !(state.feed > 0)) {
      refuse('feed');
    }
    if (has('A')) {
      // G94 may stay implicit (Vectric rotary posts never write it): the file cannot set G93
      // (unsupported), and the start requires a fresh $G reporting G94 (axis-a-program.js).
      ['units', 'distance'].forEach((mode) => {
        if (!state[mode]) {
          refuse(mode);
        }
      });
      if (has('Y')) {
        refuse('yWithA');
      }
    }
    if (wrapped && block.line > firstLine && has('Y')) {
      refuse('yAfterA');
    }
  });
  return { refusals, program };
};

// Refusals travel in every state snapshot: a file refused on each of its lines must not
// fill the event stream (a 200 000-line program gave 1578 refusals, 330 kB per snapshot).
const MAX_REFUSALS = 20;
const bounded = (refusals) => (refusals.length > MAX_REFUSALS
  ? { rotaryRefusals: refusals.slice(0, MAX_REFUSALS), rotaryRefusalCount: refusals.length }
  : { rotaryRefusals: refusals });

export const checkRotaryProgram = (analysis, machine) => {
  const refusals = analysis.refusals.slice();
  const p = analysis.program;
  if (!p) {
    return refusals.length ? bounded(refusals) : {};
  }
  const a = machine.axisA || {};
  const settings = a.settings || machine.settings || {};
  const travel = number(settings.$133);
  const wco = number(a.wco);
  const mpos = number(a.mpos);
  const wcs = /^G5[4-9]$/.test(a.wcs || '') ? a.wcs : null;
  const refuse = (line, reason, params) => refusals.push(rotaryRefusal(line, reason, params));
  const proven = a.offsetProven === true && wco !== null && wcs !== null;
  if (!proven) {
    refuse(p.line, 'offset');
  }
  p.selections.forEach((selection) => {
    if (!wcs || selection.wcs !== wcs) {
      refuse(selection.line, 'wcs', { word: selection.wcs, wcs });
    }
  });
  if (!(travel > 0)) {
    refuse(p.line, 'travel');
  }
  if (number(settings.$20) !== 1) {
    refuse(p.line, 'softLimits');
  }
  if (mpos === null || (travel > 0 && (mpos < -travel || mpos > 0))) {
    refuse(p.line, 'initialRange');
  }
  let aMin = null;
  let aMax = null;
  p.targets.forEach((target) => {
    aMin = aMin === null ? target.value : Math.min(aMin, target.value);
    aMax = aMax === null ? target.value : Math.max(aMax, target.value);
    const value = wco === null ? null : target.value + wco;
    // Raw values, no display rounding and no tolerance outside the inner margin.
    if (proven && travel > 0 && (value < -travel + 0.02 || value > -0.02)) {
      refuse(target.line, 'range', { target: value, low: -travel + 0.02, high: -0.02 });
    }
  });
  const first = p.targets[0];
  const distance = first && wco !== null && mpos !== null ? Math.abs(first.value + wco - mpos) : null;
  const rotaryProgram = {
    contract: p.contract,
line: p.line,
count: p.count,
aMin,
aMax,
    machineMin: proven && aMin !== null ? aMin + wco : null,
    machineMax: proven && aMax !== null ? aMax + wco : null,
    travel,
wcs,
    holds: a.holds === true,
yMin: p.yMin,
yMax: p.yMax,
    firstTurns: distance > 360 ? distance / 360 : null
  };
  return { ...bounded(refusals), rotaryProgram };
};
