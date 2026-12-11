// One-time TOS board member bootstrap. Values only enter a 0600 env file.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.env.TCOS_BOARD_DATA_DIR ?? '/srv/fleet/TriCompany/data/os';
const membersPath = join(root, 'board-members.json');
const secretPath = join(root, 'board-member-tokens.env');
if (existsSync(membersPath) || existsSync(secretPath)) {
  throw new Error('board bootstrap refused: existing member/token files');
}
mkdirSync(root, { recursive: true });
const definitions = [
  ['ceo', 'ceo', 'ceo', 'full', true],
  ['m-sg-cos', 'cos', 'm-duty-cos', 'full', true],
  ['m-local-cos', 'cos', 'm-cos', 'full', true],
  ['r-hy-cos', 'cos', 'r-duty-cos', 'full', true],
  ['r-local-cos', 'cos', 'rlc-cos', 'full', false],
];
const members = [];
const secretLines = ['# 0600 only. Do not print or commit this file.'];
for (const [memberId, kind, seatRef, authLevel, enabled] of definitions) {
  const token = randomBytes(32).toString('hex');
  members.push({
    member_id: memberId,
    kind,
    seat_ref: seatRef,
    auth_level: authLevel,
    token_hash: createHash('sha256').update(token).digest('hex'),
    enabled,
  });
  const envName = `TCOS_BOARD_${memberId.toUpperCase().replaceAll('-', '_')}_TOKEN`;
  secretLines.push(`${envName}=${token}`);
}
writeFileSync(membersPath, `${JSON.stringify({ version: 1, members }, null, 2)}\n`, { mode: 0o600 });
writeFileSync(secretPath, `${secretLines.join('\n')}\n`, { mode: 0o600 });
console.log(`board members initialized: ${members.length}; secret file: ${secretPath}`);
