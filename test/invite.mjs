// short invitation links: link in the admin, pasted input, and the page behind every short name.  node test/invite.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { SHORT, inviteLink, inviteCode } from '../worker/src/invite.js';
const S = 'https://urlose.github.io/flyermap/';
assert.equal(inviteLink('JTGJ5FGS'), S + 'gibu');
assert.equal(inviteLink('ABCD2345'), S + 'app/?neu=ABCD2345');
for(const v of [S + 'gibu', S + 'gibu/', 'urlose.github.io/flyermap/gibu', ' GIBU ', S + 'app/?neu=JTGJ5FGS', 'JTGJ5FGS']) assert.equal(inviteCode(v), 'JTGJ5FGS', v);
assert.equal(inviteCode('ABCD2345'), 'ABCD2345');
for(const v of ['', 'xyz', S + 'app/?konto=11111111-2222-3333-4444-555555555555', '11111111-2222-3333-4444-555555555555']) assert.equal(inviteCode(v), null, v);
for(const [code, name] of Object.entries(SHORT)) assert.ok(readFileSync(new URL(`../admin/${name}/index.html`, import.meta.url), 'utf8').includes(`location.replace('../app/?neu=${code}')`), name);
console.log('invite ok');
