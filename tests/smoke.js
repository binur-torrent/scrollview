const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { io } = require('socket.io-client');

const sample = process.argv[2];
if (!sample) throw new Error('Pass a local PDF path: node tests/smoke.js /path/to/sample.pdf');
const base = process.env.SLIDEPILOT_URL || 'http://localhost:3000';

async function main() {
  const form = new FormData();
  form.append('file', new Blob([await fs.readFile(sample)], { type: 'application/pdf' }), path.basename(sample));
  const upload = await fetch(`${base}/api/presentations`, { method: 'POST', body: form });
  assert.equal(upload.status, 200);
  const session = await upload.json();
  assert.match(session.id, /^[A-F0-9]{6}$/);
  assert.ok(session.qr.startsWith('data:image/png;base64,'));
  assert.ok(session.pairUrl.endsWith(`/pair/${session.id}`));
  const pdf = await fetch(`${base}${session.pdfUrl}`);
  assert.equal(pdf.status, 200);
  const presenter = io(base, { transports: ['websocket'] });
  const controller = io(base, { transports: ['websocket'] });
  try {
    await Promise.all([new Promise(resolve => presenter.on('connect', resolve)), new Promise(resolve => controller.on('connect', resolve))]);
    const joinPresenter = await new Promise(resolve => presenter.emit('presenter:join', { id: session.id, presenterKey: session.presenterKey }, resolve));
    assert.equal(joinPresenter.ok, true);
    const joinController = await new Promise(resolve => controller.emit('controller:join', { id: session.id }, resolve));
    assert.equal(joinController.ok, true);
    const stateReceived = new Promise(resolve => controller.once('presentation:state', resolve));
    presenter.emit('presenter:state', { index: 0, count: 2 });
    assert.deepEqual(await stateReceived, { index: 0, count: 2 });
    const moveReceived = new Promise(resolve => presenter.once('presentation:move', resolve));
    const moveAck = await new Promise(resolve => controller.emit('controller:move', { direction: 1 }, resolve));
    assert.equal(moveAck.ok, true);
    assert.deepEqual(await moveReceived, { direction: 1 });
    const denied = await new Promise(resolve => controller.emit('controller:tool', { type: 'laser', x: .5, y: .5 }, resolve));
    assert.equal(denied.error, 'Premium subscription required.');
    console.log('PASS: PDF upload, QR pairing, state sync, and next-slide control');
  } finally { presenter.disconnect(); controller.disconnect(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
