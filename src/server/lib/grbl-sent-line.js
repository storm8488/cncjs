import * as gcodeParser from 'gcode-parser';

// The sender and Touch must use precisely the same stripping operation. Expressions are
// translated by the controller before this call; L4 refuses them on the raw source instead
// of evaluating operator code. Keep lineMode: 'stripped': compacting this text would change
// the historical bytes sent to the board.
export const parseGrblSentLine = (line) => gcodeParser.parseLine(line, {
  flatten: true,
  lineMode: 'stripped',
});

// Grbl's own interpretation, never the bytes to send.
export const interpretedGrblLine = (line) => String(line).replace(/\s+/g, '').toUpperCase();
