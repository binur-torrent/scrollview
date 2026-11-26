const fs = require('fs');
const path = require('path');

function loadEnv(file = path.join(__dirname, '..', '.env')) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}

module.exports = { loadEnv };
