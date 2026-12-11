const { config } = require('./config');
const {
  saveNote,
  listNotesWithText,
  getLatestNote,
  listNoteEntries,
  deleteNoteById,
} = require('./oneclaw');

const TELEGRAM_API = 'https://api.telegram.org';

function redactToken(text) {
  if (!text) return text;
  const token = config.telegramBotToken;
  if (!token) return text;
  return String(text).split(token).join('[REDACTED_BOT_TOKEN]');
}

async function telegram(method, payload) {
  const url = `${TELEGRAM_API}/bot${config.telegramBotToken}/${method}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload || {}),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const desc = data && data.description ? data.description : `HTTP ${res.status}`;
      throw new Error(`Telegram API error: ${redactToken(desc)}`);
    }
    return data.result;
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('Telegram API error: request timed out');
    }
    throw new Error(redactToken(err && err.message ? err.message : String(err)));
  } finally {
    clearTimeout(timer);
  }
}

async function sendMessage(chatId, text, extra = {}) {
  return telegram('sendMessage', {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
    ...extra,
  });
}

function isOwner(msg) {
  if (!msg || !msg.from) return false;
  return String(msg.from.id) === String(config.ownerTelegramId);
}

function formatNote(note, index) {
  const when = note.createdAt ? new Date(note.createdAt).toLocaleString() : 'unknown time';
  const text = typeof note.text === 'string' ? note.text : '';
  return `${index}. [${when}]\n${text}`;
}

function parseCommand(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed.startsWith('/')) return { command: '', arg: trimmed };
  const parts = trimmed.split(/\s+/);
  const cmdToken = parts[0];
  const at = cmdToken.indexOf('@');
  const command = (at >= 0 ? cmdToken.slice(0, at) : cmdToken).toLowerCase();
  const arg = trimmed.slice(cmdToken.length).trim();
  return { command, arg };
}

async function handleStart(chatId) {
  await sendMessage(
    chatId,
    [
      'Welcome to DailyDrop — your personal memory inbox.',
      '',
      'Send me a note and I will store it safely in your 1Claw vault.',
      '',
      'Commands:',
      '/save <note> - save a note',
      '/notes - list saved notes',
      '/latest - show the most recent note',
      '/delete <number> - delete a note by its list number',
      '/help - show commands',
    ].join('\n')
  );
}

async function handleHelp(chatId) {
  await sendMessage(
    chatId,
    [
      'DailyDrop commands:',
      '/start - welcome message',
      '/save <note> - save a note',
      '/notes - list saved notes',
      '/latest - show the most recent note',
      '/delete <number> - delete a note (use /notes to see numbers)',
      '/help - show this help',
      '',
      'Tip: you can also send "/save" and then your note text in the next message.',
    ].join('\n')
  );
}

// Per-owner pending state for two-step /save and /delete flows.
const pending = new Map(); // chatId -> { action: 'save' | 'delete' }

async function handleSave(chatId, arg) {
  const text = String(arg || '').trim();
  if (!text) {
    pending.set(String(chatId), { action: 'save' });
    await sendMessage(chatId, 'Send the note you want to save (or /cancel).');
    return;
  }
  const note = await saveNote(text);
  pending.delete(String(chatId));
  await sendMessage(chatId, `Saved. (id: ${note.id})`);
}

async function handleNotes(chatId) {
  const notes = await listNotesWithText();
  if (!notes.length) {
    await sendMessage(chatId, 'No notes saved yet. Use /save <note> to add one.');
    return;
  }
  const lines = notes.map((n, i) => formatNote(n, i + 1));
  // Telegram message limit is 4096 chars; keep it simple and chunk if needed.
  const header = `Your notes (${notes.length}):\n\n`;
  let message = header;
  for (const line of lines) {
    const next = (message === header ? message : message + '\n\n') + line;
    if (next.length > 3800) {
      await sendMessage(chatId, message);
      message = line;
    } else {
      message = next;
    }
  }
  if (message) await sendMessage(chatId, message);
}

async function handleLatest(chatId) {
  const note = await getLatestNote();
  if (!note) {
    await sendMessage(chatId, 'No notes saved yet.');
    return;
  }
  await sendMessage(chatId, `Latest note:\n\n${formatNote(note, 1)}`);
}

async function handleDelete(chatId, arg) {
  const notes = await listNotesWithText();
  if (!notes.length) {
    pending.delete(String(chatId));
    await sendMessage(chatId, 'No notes to delete.');
    return;
  }
  const trimmed = String(arg || '').trim();
  if (!trimmed) {
    pending.set(String(chatId), { action: 'delete' });
    const lines = notes.map((n, i) => `${i + 1}. ${n.text.slice(0, 60)}${n.text.length > 60 ? '...' : ''}`);
    await sendMessage(
      chatId,
      `Reply with the number of the note to delete (or /cancel):\n\n${lines.join('\n')}`
    );
    return;
  }
  const num = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(num) || num < 1 || num > notes.length) {
    await sendMessage(chatId, `Please provide a valid note number (1-${notes.length}). Use /notes to see the list.`);
    return;
  }
  const target = notes[num - 1];
  await deleteNoteById(target.id);
  pending.delete(String(chatId));
  await sendMessage(chatId, `Deleted note ${num}.`);
}

async function handleCancel(chatId) {
  if (pending.has(String(chatId))) {
    pending.delete(String(chatId));
    await sendMessage(chatId, 'Cancelled.');
  } else {
    await sendMessage(chatId, 'Nothing to cancel.');
  }
}

async function handleMessage(msg) {
  if (!msg || typeof msg.text !== 'string') return;
  const chatId = msg.chat && msg.chat.id;
  if (chatId === undefined || chatId === null) return;

  if (!isOwner(msg)) {
    // Silent ignore to avoid leaking bot presence; no logging of content.
    return;
  }

  const text = msg.text.trim();
  const { command, arg } = parseCommand(text);
  const state = pending.get(String(chatId));

  if (command === '/cancel') {
    await handleCancel(chatId);
    return;
  }

  // Handle pending two-step flows.
  if (state && !command) {
    if (state.action === 'save') {
      await handleSave(chatId, text);
      return;
    }
    if (state.action === 'delete') {
      await handleDelete(chatId, text);
      return;
    }
  }

  // If user sends a command while a pending flow exists, clear it and handle command.
  if (command && state) {
    pending.delete(String(chatId));
  }

  switch (command) {
    case '/start':
      await handleStart(chatId);
      break;
    case '/help':
      await handleHelp(chatId);
      break;
    case '/save':
      await handleSave(chatId, arg);
      break;
    case '/notes':
      await handleNotes(chatId);
      break;
    case '/latest':
      await handleLatest(chatId);
      break;
    case '/delete':
      await handleDelete(chatId, arg);
      break;
    default:
      if (command) {
        await sendMessage(chatId, 'Unknown command. Use /help to see available commands.');
      } else {
        // Plain text with no pending action: treat as quick save? No - keep explicit to avoid surprises.
        await sendMessage(chatId, 'Use /save <note> to save a note, or /help for commands.');
      }
  }
}

async function safeHandleMessage(msg) {
  try {
    await handleMessage(msg);
  } catch (err) {
    const chatId = msg && msg.chat && msg.chat.id;
    const safeErr = redactToken(err && err.message ? err.message : String(err));
    console.error(`[dailydrop] handler error: ${safeErr}`);
    if (chatId && isOwner(msg)) {
      try {
        await sendMessage(chatId, 'Sorry, something went wrong while handling that request. Please try again.');
      } catch (sendErr) {
        console.error(`[dailydrop] failed to send error message: ${redactToken(sendErr.message)}`);
      }
    }
  }
}

function createBot() {
  let running = false;
  let offset = 0;
  let abortController = null;

  async function pollLoop() {
    running = true;
    while (running) {
      try {
        abortController = new AbortController();
        const url = `${TELEGRAM_API}/bot${config.telegramBotToken}/getUpdates`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            offset,
            timeout: config.pollTimeoutSeconds,
            allowed_updates: ['message'],
          }),
          signal: abortController.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          const desc = data && data.description ? data.description : `HTTP ${res.status}`;
          throw new Error(`getUpdates failed: ${redactToken(desc)}`);
        }
        const updates = Array.isArray(data.result) ? data.result : [];
        for (const update of updates) {
          if (typeof update.update_id === 'number') {
            offset = update.update_id + 1;
          }
          if (update.message) {
            await safeHandleMessage(update.message);
          }
        }
      } catch (err) {
        if (!running) break;
        const msg = err && err.name === 'AbortError' ? 'poll aborted' : redactToken(err.message || String(err));
        console.error(`[dailydrop] poll error: ${msg}`);
        // Back off on errors to avoid tight loops.
        await new Promise((r) => setTimeout(r, 2000));
      } finally {
        abortController = null;
      }
    }
  }

  async function stop() {
    running = false;
    if (abortController) {
      try { abortController.abort(); } catch { /* ignore */ }
    }
  }

  async function start() {
    // Validate token early.
    const me = await telegram('getMe', {});
    console.log(`[dailydrop] connected as @${me.username} (id ${me.id})`);
    console.log('[dailydrop] polling for messages...');
    await pollLoop();
  }

  return { start, stop };
}

module.exports = { createBot, telegram, sendMessage, handleMessage };
