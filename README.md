# DailyDrop

Personal Telegram memory inbox backed by a 1Claw vault. Zero runtime dependencies.

## What it does

- `/start` — welcome message
- `/save <note>` — saves a note to 1Claw (or prompts for the note)
- `/notes` — lists saved notes
- `/latest` — shows the most recent note
- `/delete <number>` — deletes a note by list number
- `/help` — shows commands

Notes are stored as individual `note` secrets in 1Claw under `dailydrop/notes/<id>`.
Access is restricted to the configured owner Telegram ID.

## Requirements

- Node.js 18+ (tested on Node 24)
- `1claw` CLI installed and authenticated (`1claw whoami`)
- A 1Claw vault (default: `vaultping`)
- A Telegram bot token from @BotFather
- Your Telegram numeric user ID

## Setup

1. Copy `.env.example` to `.env` and fill in values:
   - `TELEGRAM_BOT_TOKEN`
   - `OWNER_TELEGRAM_ID`
   - `ONECLAW_VAULT_ID` (defaults to vaultping)
   - `ONECLAW_API_URL` (defaults to `https://api.1claw.co`)
2. Ensure 1Claw CLI is logged in: `1claw whoami`

## Run (PowerShell)

```powershell
cd "C:\Users\HP\AppData\Roaming\Kilo Desktop\chats\session-GDEZSE"
node src/index.js
```

## Notes

- No database. No runtime npm dependencies.
- Secrets/tokens are never printed to logs; note content is not logged.
- The bot uses Telegram long polling and exits cleanly on Ctrl+C.
