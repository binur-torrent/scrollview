const os = require('os');

function localAddress() {
  if (process.env.SLIDEPILOT_LAN_IP && /^\d{1,3}(?:\.\d{1,3}){3}$/.test(process.env.SLIDEPILOT_LAN_IP)) return process.env.SLIDEPILOT_LAN_IP;
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const item of entries || []) {
      if (item.family === 'IPv4' && !item.internal && !item.address.startsWith('169.254.')) return item.address;
    }
  }
  return 'localhost';
}

function pairingBaseUrl(req, port) {
  const publicUrl = process.env.PUBLIC_BASE_URL?.trim();
  if (publicUrl) {
    try { const parsed = new URL(publicUrl); if (['https:', 'http:'].includes(parsed.protocol)) return parsed.origin; }
    catch { /* Fall back to the local address. */ }
  }
  return `${req.protocol}://${localAddress()}:${port}`;
}

module.exports = { pairingBaseUrl };
