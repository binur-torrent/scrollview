const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadEnv } = require('../server/env');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slidepilot-env-'));
const file = path.join(dir, '.env');
process.env.SLIDEPILOT_TEST_ALREADY_SET = 'shell';
fs.writeFileSync(file, 'SLIDEPILOT_TEST_FROM_FILE=from-file\nSLIDEPILOT_TEST_ALREADY_SET=from-file\n');
loadEnv(file);
assert.equal(process.env.SLIDEPILOT_TEST_FROM_FILE, 'from-file');
assert.equal(process.env.SLIDEPILOT_TEST_ALREADY_SET, 'shell');
loadEnv(path.join(dir, 'missing.env'));
console.log('PASS: .env loads without replacing existing variables');
