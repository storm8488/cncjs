// eslint-disable-next-line import/extensions
import { interpretedGrblLine, parseGrblSentLine } from './grbl-sent-line.js';

// Inspect only: never rewrite the historical serial bytes. Split before stripping comments,
// since CR and LF finish a Grbl block (including a semicolon comment).
export const hasGrblSettingWrite = (data) => [].concat(data).some((part) => String(part).split(/[\r\n]/).some((raw) => {
  const line = interpretedGrblLine(parseGrblSentLine(raw).line);
  // $J= is a jog, not a persistent setting. All other dollar assignments are treated
  // conservatively, including numeric settings, $N startup blocks, $I and extensions.
  return !line.startsWith('$J=') && (/^\$[^=]*=/.test(line) || /^\$RST(?:$|=)/.test(line));
}));

// One instance per physical serial stream, used only at its final write hook. Raw `write`
// calls may split a dollar assignment anywhere; socket/feeder observers must not feed this
// accumulator a second time. It sees queries and realtime bytes too, without changing them.
export const createGrblSettingWriteObserver = () => {
  const limit = 1024;
  let block = '';
  let overflow = false;
  return (data) => {
    let written = false;
    for (const ch of String(data)) {
      const code = ch.charCodeAt(0);
      if (ch === '\x18') {
        // Grbl's reset abandons the unterminated block.
        block = '';
        overflow = false;
      } else if (ch === '?' || ch === '!' || ch === '~' || code >= 0x80) {
        // These are handled by Grbl's realtime receiver, never by its line parser.
        continue;
      } else if (ch === '\r' || ch === '\n') {
        written = hasGrblSettingWrite(block) || overflow || written;
        block = '';
        overflow = false;
      } else if (code < 0x20) {
        // Grbl ignores other control whitespace, including NUL, within the block.
        continue;
      } else if (block.length < limit) {
        block += ch;
      } else {
        // Never grow with an unbounded raw socket write. Its effects are unqualified
        // until a real delimiter/reset and a fresh settings read plus A zero.
        overflow = true;
      }
    }
    return hasGrblSettingWrite(block) || overflow || written;
  };
};
