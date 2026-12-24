import { createHash } from 'node:crypto';

const normalise = (text = '') => text.trim().replace(/\s+/g, ' ');

/**
 * Identifies what a step actually tells someone to do.
 * Evidence is tied to this value, so editing the instruction or command makes
 * old evidence stop counting, while a title or whitespace change does not.
 */
export function fingerprintStep({ instruction, command }) {
  return createHash('sha256')
    .update(JSON.stringify([normalise(instruction), normalise(command)]))
    .digest('hex')
    .slice(0, 16);
}
