// Paytm's Node SDK uses an uppercase cipher alias unsupported by Deno.
// Keep its checksum format and algorithm. Normalize the cipher spelling only.
import sdk from 'npm:paytmchecksum@1.5.1';
import { createCipheriv, createDecipheriv } from 'node:crypto';
import { Buffer } from 'node:buffer';
sdk.encrypt = (input: string, key: string) => {
  const cipher = createCipheriv('aes-128-cbc', key, sdk.iv);
  return Buffer.concat([
    cipher.update(input, 'latin1'),
    cipher.final(),
  ]).toString('base64');
};
sdk.decrypt = (input: string, key: string) => {
  const cipher = createDecipheriv('aes-128-cbc', key, sdk.iv);
  return Buffer.concat([
    cipher.update(input, 'base64'),
    cipher.final(),
  ]).toString('latin1');
};
export default sdk;
