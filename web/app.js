import * as pdfjsLib from '/vendor/pdfjs/pdf.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.mjs';

const $ = selector => document.querySelector(selector);
const socket = io();
let pdf, session, index = 0, rendering = false, pending = null;

function message(value, error = false) {
  $('#upload-status').textContent = value;
  $('#upload-status').classList.toggle('error', error);
}

async function openFile(file) {
  if (!file) return;
  if (!/\.(pdf|pptx|ppt)$/i.test(file.name)) return message('Please select a PDF, PPTX, or PPT file.', true);
  message('Uploading and preparing your slides…');
  const data = new FormData();
  data.append('file', file);
  try {
    const response = await fetch('/api/presentations', { method: 'POST', body: data });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    localStorage.setItem('slidepilot-session', JSON.stringify(result));
    await startSession(result);
  } catch (error) {
    message(error.message || 'Could not prepare the file.', true);
  }
}

async function startSession(result) {
  const response = await fetch('/api/sessions/restore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(result) });
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The Slidepilot server is running an older version. Restart the server, then refresh this page.');
  }
  const restored = await response.json();
  if (!response.ok) throw new Error(restored.error || 'Could not restore the presentation.');
  session = restored;
  localStorage.setItem('slidepilot-session', JSON.stringify(restored));
  pdf = await pdfjsLib.getDocument({ url: restored.pdfUrl }).promise;
  index = Math.max(0, Math.min(pdf.numPages - 1, restored.index || 0));
  $('#deck-name').textContent = restored.fileName;
  $('#qr').src = restored.qr;
  $('#pair-code').textContent = restored.id;
  $('#pair-link').href = restored.pairUrl;
  $('#pair-link').textContent = restored.pairUrl;
  $('#setup').classList.add('hidden');
  $('#presentation').classList.remove('hidden');
  socket.emit('presenter:join', { id: restored.id, presenterKey: restored.presenterKey }, joined => {
    if (joined.ok) publish();
  });
  await renderSlide();
}

async function renderSlide() {
  if (!pdf) return;
  if (rendering) { pending = index; return; }
  rendering = true;
  $('#loading-slide').classList.remove('hidden');
  try {
    const page = await pdf.getPage(index + 1);
    const stage = $('#slide-stage');
    const base = page.getViewport({ scale: 1 });
    const pixelRatio = Math.min(devicePixelRatio || 1, 2);
    const scale = Math.min(stage.clientWidth / base.width, stage.clientHeight / base.height) * pixelRatio;
    const viewport = page.getViewport({ scale });
    const canvas = $('#slide-canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.style.width = `${viewport.width / pixelRatio}px`;
    canvas.style.height = `${viewport.height / pixelRatio}px`;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    const backdrop = $('#slide-backdrop');
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    backdrop.getContext('2d').drawImage(canvas, 0, 0);
    $('#loading-slide').classList.add('hidden');
  } catch (error) { $('#loading-slide').textContent = `Could not render slide: ${error.message}`; }
  rendering = false;
  if (pending !== null) { pending = null; renderSlide(); }
}

function publish() {
  if (!pdf || !session) return;
  $('#slide-counter').textContent = `Slide ${index + 1} of ${pdf.numPages}`;
  $('#control-count').textContent = `${String(index + 1).padStart(2, '0')} / ${String(pdf.numPages).padStart(2, '0')}`;
  $('#prev').disabled = index === 0;
  $('#next').disabled = index === pdf.numPages - 1;
  socket.emit('presenter:state', { index, count: pdf.numPages });
}

function move(direction) {
  if (!pdf) return;
  const next = Math.max(0, Math.min(pdf.numPages - 1, index + direction));
  if (next === index) return;
  index = next;
  publish();
  renderSlide();
}

$('#file').addEventListener('change', e => openFile(e.target.files[0]));
const dropzone = $('#dropzone');
dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('dragging'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragging'));
dropzone.addEventListener('drop', e => { e.preventDefault(); dropzone.classList.remove('dragging'); openFile(e.dataTransfer.files[0]); });
$('#prev').onclick = () => move(-1);
$('#next').onclick = () => move(1);
$('#fullscreen').onclick = () => $('#slide-stage').requestFullscreen();
$('#new-deck').onclick = () => { localStorage.removeItem('slidepilot-session'); location.reload(); };
document.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') move(1);
  if (e.key === 'ArrowLeft') move(-1);
});
socket.on('connect', () => { if (session) socket.emit('presenter:join', { id: session.id, presenterKey: session.presenterKey }, publish); });
socket.on('presentation:move', ({ direction }) => move(direction));
const pointer = $('#remote-pointer');
let pointerX = .5, pointerY = .5;
socket.on('presentation:tool', async ({ type, x, y, dx, dy, value }) => {
  if (type === 'laser') { pointerX = x; pointerY = y; }
  else if (type === 'touchpad') { pointerX = Math.max(0, Math.min(1, pointerX + dx * .1)); pointerY = Math.max(0, Math.min(1, pointerY + dy * .1)); }
  if (type === 'laser' || type === 'touchpad') {
    pointer.style.display = 'block'; pointer.style.left = `${pointerX * 100}%`; pointer.style.top = `${pointerY * 100}%`;
  } else {
    const result = await window.slidepilotDesktop?.control(type, value);
    $('#desktop-status').textContent = result?.error || (result?.ok ? '' : 'System controls require the desktop app.');
  }
});
socket.on('controller:count', count => {
  $('#connected-text').textContent = count ? `${count} phone${count === 1 ? '' : 's'} connected` : 'Waiting for your phone';
  $('#connected').classList.toggle('is-connected', count > 0);
});
window.addEventListener('resize', () => { if (pdf) renderSlide(); });
document.addEventListener('fullscreenchange', () => { if (pdf) renderSlide(); });
try {
  const saved = JSON.parse(localStorage.getItem('slidepilot-session') || sessionStorage.getItem('slidepilot-session'));
  if (saved?.id && saved?.presenterKey) startSession(saved).catch(error => {
    session = undefined;
    message(error.message || 'Could not restore the presentation.', true);
  });
} catch { localStorage.removeItem('slidepilot-session'); }
