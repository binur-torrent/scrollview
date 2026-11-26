const id = location.pathname.split('/').pop().toUpperCase();
document.querySelector('#code').textContent = id;
const status = document.querySelector('#pair-status');
const progress = document.querySelector('#pair-progress');
const socket = io();
socket.on('connect', () => socket.emit('controller:join', { id }, result => {
  status.textContent = result.error || `Connected to ${result.fileName}`;
  if (result.ok) progress.textContent = result.count ? `Slide ${result.index + 1} of ${result.count}` : 'Waiting for slides…';
}));
socket.on('disconnect', () => status.textContent = 'Reconnecting…');
socket.on('presentation:state', ({ index, count }) => progress.textContent = `Slide ${index + 1} of ${count}`);
document.querySelector('#left').onclick = () => socket.emit('controller:move', { direction: -1 });
document.querySelector('#right').onclick = () => socket.emit('controller:move', { direction: 1 });
