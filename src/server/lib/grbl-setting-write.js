// Inspect the whole raw string, never Grbl's interpretation or rewritten serial bytes.
// Any dollar followed later by '=' is suspect, including comments and separators.
// Also retain potential $RST resets, even with whitespace/comments between the letters.
// False positives deliberately require a fresh settings read and a new A zero.
// Single exemption: a plain jog line ($J= followed only by capital letters, digits, '.',
// '+', '-' and spaces), which is what Touch and CNCjs emit for every jog; without it each
// XYZ jog or A step would erase the A settings evidence and the A zero.
const PLAIN_JOG = /^\s*\$J=[A-Z0-9.+\- ]*$/;
const suspect = (text) => /\$[\s\S]*=/.test(text) || /\$[\s\S]*r[\s\S]*s[\s\S]*t/i.test(text);
export const hasGrblSettingWrite = (data) => [].concat(data).some((part) => {
  const raw = String(part);
  if (!suspect(raw)) {
    return false;
  }
  const lines = raw.split(/[\r\n]+/).filter((line) => line.trim() !== '');
  return !(lines.length > 0 && lines.every((line) => PLAIN_JOG.test(line) || !line.includes('$')));
});

// One instance per physical serial stream, used only at its final write hook. Raw `write`
// calls may split a dollar assignment anywhere; socket/feeder observers must not feed this
// accumulator a second time. It sees queries and realtime bytes too, without changing them.
export const createGrblSettingWriteObserver = () => {
  const limit = 1024;
  let block = '';
  let overflow = false;
  return (data) => {
    // Check before interpreting any delimiter/reset/realtime byte in the accumulator:
    // even "$\n=" or "$\x18=" in a single write must invalidate conservatively.
    let written = hasGrblSettingWrite(data);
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
