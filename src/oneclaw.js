const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { config } = require('./config');

const NOTE_PREFIX = 'dailydrop/notes/';

let resolved = null;

function resolveOneclaw() {
  if (resolved) return resolved;
  const bin = config.oneclawBin;
  if (bin && bin !== '1claw') {
    if (bin.toLowerCase().endsWith('.js')) {
      resolved = { cmd: process.execPath, prefix: [bin] };
    } else {
      resolved = { cmd: bin, prefix: [] };
    }
    return resolved;
  }
  // Prefer the JS entry to avoid .cmd shim spawn issues on Windows/Node 24.
  const appData = process.env.APPDATA || '';
  const guess = path.join(appData, 'npm', 'node_modules', '@1claw', 'cli', 'dist', 'bin', '1claw.js');
  if (appData && fs.existsSync(guess)) {
    resolved = { cmd: process.execPath, prefix: [guess] };
    return resolved;
  }
  resolved = { cmd: '1claw', prefix: [] };
  return resolved;
}

function runCli(args, options = {}) {
  const { cmd, prefix } = resolveOneclaw();
  const fullArgs = [...prefix, '--api-url', config.oneclawApiUrl, ...args];
  const timeout = options.timeoutMs || config.requestTimeoutMs;
  return new Promise((resolve, reject) => {
    const child = execFile(
      cmd,
      fullArgs,
      {
        timeout,
        windowsHide: true,
        maxBuffer: 1024 * 1024,
        env: { ...process.env, NO_COLOR: '1' },
      },
      (error, stdout, stderr) => {
        const out = String(stdout || '').trim();
        const errOut = String(stderr || '').trim();
        if (error) {
          // Never include secret-bearing stdin in errors; args do not contain values.
          const detail = errOut || out || error.message || '1claw command failed';
          const e = new Error(`1claw error: ${detail}`);
          e.code = error.code;
          e.exitCode = typeof error.code === 'number' ? error.code : null;
          e.stderr = errOut;
          e.stdout = out;
          return reject(e);
        }
        resolve({ stdout: out, stderr: errOut });
      }
    );
    if (options.input !== undefined && options.input !== null) {
      child.stdin.write(String(options.input));
    }
    if (child.stdin) child.stdin.end();
  });
}

function makeId() {
  const ts = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const rand = Math.random().toString(36).slice(2, 8);
  return `${ts}-${rand}`;
}

function notePath(id) {
  // Restrict id to safe path chars.
  if (!/^[A-Za-z0-9._-]+$/.test(id)) {
    throw new Error('Invalid note id.');
  }
  return `${NOTE_PREFIX}${id}`;
}

async function saveNote(text) {
  const id = makeId();
  const record = {
    id,
    text: String(text),
    createdAt: new Date().toISOString(),
  };
  await runCli(
    ['secret', 'set', notePath(id), '--stdin', '--vault', config.oneclawVaultId, '-t', 'note'],
    { input: JSON.stringify(record) }
  );
  return record;
}

async function listNoteEntries() {
  const { stdout } = await runCli([
    'secret', 'list',
    '--vault', config.oneclawVaultId,
    '--prefix', NOTE_PREFIX,
    '--json',
  ]);
  if (!stdout) return [];
  let items;
  try {
    items = JSON.parse(stdout);
  } catch {
    throw new Error('1claw error: failed to parse secret list.');
  }
  if (!Array.isArray(items)) return [];
  // Keep only note paths directly under the prefix.
  return items
    .filter((it) => it && typeof it.path === 'string' && it.path.startsWith(NOTE_PREFIX))
    .map((it) => ({
      id: it.path.slice(NOTE_PREFIX.length),
      path: it.path,
      createdAt: it.created_at || null,
      version: it.version,
    }))
    .filter((it) => it.id);
}

async function getNoteById(id) {
  const { stdout } = await runCli([
    'secret', 'get', notePath(id),
    '--vault', config.oneclawVaultId,
    '--quiet',
  ]);
  if (!stdout) throw new Error('1claw error: empty secret value.');
  try {
    const parsed = JSON.parse(stdout);
    if (parsed && typeof parsed === 'object') {
      return {
        id: parsed.id || id,
        text: typeof parsed.text === 'string' ? parsed.text : String(parsed.text ?? ''),
        createdAt: parsed.createdAt || null,
      };
    }
  } catch {
    // fall through to plain text
  }
  return { id, text: stdout, createdAt: null };
}

async function listNotesWithText() {
  const entries = await listNoteEntries();
  // Sort newest first by createdAt metadata.
  entries.sort((a, b) => {
    const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
    const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
    return tb - ta;
  });
  const notes = [];
  for (const entry of entries) {
    try {
      const note = await getNoteById(entry.id);
      notes.push({
        ...note,
        createdAt: note.createdAt || entry.createdAt || null,
      });
    } catch {
      // Skip unreadable individual note; keep listing resilient.
      notes.push({
        id: entry.id,
        text: '[unreadable note]',
        createdAt: entry.createdAt || null,
      });
    }
  }
  return notes;
}

async function getLatestNote() {
  const notes = await listNotesWithText();
  return notes.length ? notes[0] : null;
}

async function deleteNoteById(id) {
  await runCli([
    'secret', 'delete', notePath(id),
    '--vault', config.oneclawVaultId,
    '-y',
  ]);
  return true;
}

module.exports = {
  saveNote,
  listNoteEntries,
  listNotesWithText,
  getLatestNote,
  getNoteById,
  deleteNoteById,
  notePath,
  NOTE_PREFIX,
};
