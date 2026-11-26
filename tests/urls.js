const assert = require('node:assert/strict');
const { pairingBaseUrl } = require('../server/urls');

process.env.PUBLIC_BASE_URL = 'https://slides.example.org/ignored/path';
assert.equal(pairingBaseUrl({ protocol:'http' }, 3000), 'https://slides.example.org');
delete process.env.PUBLIC_BASE_URL;
assert.match(pairingBaseUrl({ protocol:'http' }, 3000), /^http:\/\/.+:3000$/);
console.log('PASS: public QR address and local fallback');
