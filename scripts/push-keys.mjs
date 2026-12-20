import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
const contact = process.argv[2];
if (!/^\S+@\S+\.\S+$/.test(contact)) throw Error('Supply a contact email');
const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const { x, y, d } = privateKey.export({ format: 'jwk' });
const pub = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(x, 'base64url'),
  Buffer.from(y, 'base64url'),
]).toString('base64url');
const file = homedir() + '/.safarbook-push.env';
writeFileSync(
  file,
  [
    'VAPID_PUBLIC=' + pub,
    'VAPID_PRIVATE=' + d,
    'VAPID_CONTACT=mailto:' + contact,
    'REMINDER_KEY=' + randomBytes(32).toString('hex'),
    '',
  ].join('\n'),
  { mode: 0o600, flag: 'wx' },
);
console.log(
  'Private secrets saved outside project in',
  file,
  '\nFrontend only:\nVITE_VAPID_PUBLIC_KEY=' + pub,
);
