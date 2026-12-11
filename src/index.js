const { config, validateForBot } = require('./config');
const { createBot } = require('./bot');

async function main() {
  validateForBot();
  const bot = createBot();

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[dailydrop] received ${signal}, shutting down...`);
    try {
      await bot.stop();
    } finally {
      process.exit(0);
    }
  };

  process.on('SIGINT', () => { shutdown('SIGINT'); });
  process.on('SIGTERM', () => { shutdown('SIGTERM'); });

  console.log('[dailydrop] starting...');
  console.log(`[dailydrop] vault: ${config.oneclawVaultId}`);
  console.log(`[dailydrop] 1claw api: ${config.oneclawApiUrl}`);
  console.log(`[dailydrop] owner: ${config.ownerTelegramId}`);

  await bot.start();
}

main().catch((err) => {
  const msg = err && err.message ? err.message : String(err);
  console.error(`[dailydrop] fatal: ${msg}`);
  process.exit(1);
});
