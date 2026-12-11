const path = require('path');
const fs = require('fs');

function loadDotEnv() {
  const envPath = path.join(process.cwd(), '.env');
  let content;
  try {
    content = fs.readFileSync(envPath, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return;
    throw err;
  }
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadDotEnv();

function required(name) {
  const value = process.env[name];
  if (!value || !String(value).trim()) return '';
  return String(value).trim();
}

const config = {
  telegramBotToken: required('TELEGRAM_BOT_TOKEN'),
  ownerTelegramId: required('OWNER_TELEGRAM_ID'),
  oneclawVaultId: required('ONECLAW_VAULT_ID') || '0c501eee-5aca-4470-a156-c54a5729c8ea',
  oneclawApiUrl: required('ONECLAW_API_URL') || 'https://api.1claw.co',
  oneclawBin: required('ONECLAW_BIN') || '1claw',
  pollTimeoutSeconds: 30,
  requestTimeoutMs: 30000,
};

function validateForBot() {
  const missing = [];
  if (!config.telegramBotToken) missing.push('TELEGRAM_BOT_TOKEN');
  if (!config.ownerTelegramId) missing.push('OWNER_TELEGRAM_ID');
  if (missing.length) {
    throw new Error(`Missing required configuration: ${missing.join(', ')}`);
  }
}

module.exports = { config, validateForBot };
