# DailyDrop

> **Drop it. Save it. Find it whenever you need it.**

DailyDrop is a lightweight personal assistant inside Telegram that helps you quickly save notes you do not want to forget. It stores your notes through **1Claw**, so your saved information lives in a 1Claw vault instead of inside the bot's source code.

- **Telegram bot:** [@Dailydrp_bot](https://t.me/Dailydrp_bot)
- **Telegram link:** https://t.me/Dailydrp_bot
- **Category:** Telegram Bot / Personal Productivity / Secure Data Management
- **Core technologies (actual):** Node.js, JavaScript, Telegram Bot API (long polling via built-in `fetch`), 1Claw CLI

---

## Table of Contents

- [What Is DailyDrop?](#what-is-dailydrop)
- [Main Features](#main-features)
- [How DailyDrop Works](#how-dailydrop-works)
- [Architecture](#architecture)
- [Architecture Diagram](#architecture-diagram)
- [How 1Claw Fits Into DailyDrop](#how-1claw-fits-into-dailydrop)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Installation and Setup](#installation-and-setup)
- [Configuration](#configuration)
- [Running the Application](#running-the-application)
- [Security and Privacy](#security-and-privacy)
- [Testing](#testing)
- [Current Development Status](#current-development-status)
- [Future Improvements](#future-improvements)
- [Contribution](#contribution)
- [License](#license)

---

## What Is DailyDrop?

DailyDrop is a small, personal “memory inbox” that lives in Telegram. Instead of leaving ideas in random chats, screenshots, or your own head, you can send them to DailyDrop and pick them up later.

Examples of things you might save:

- Random ideas
- Important thoughts
- Personal notes
- Tasks and reminders to yourself
- Useful information (links, names, numbers, instructions)
- Anything you want to remember later

### The problem it solves

People get useful ideas and information all day long, but capturing them is often inconvenient. Notes apps can feel like too much effort for a quick thought, and messages to yourself are easy to lose.

DailyDrop makes the process simple: open Telegram, drop a note, and retrieve it when you need it.

---

## Main Features

The table below reflects the **actual current implementation** in this repository.

| Command | Status | Description | How a user interacts with it |
|---|---|---|---|
| `/start` | Implemented | Starts the bot and introduces DailyDrop. | Open [@Dailydrp_bot](https://t.me/Dailydrp_bot) in Telegram and send `/start`. The bot replies with a welcome message and the available commands. |
| `/save` | Implemented | Saves a new note. | Send `/save Buy milk` to save immediately, or send `/save` by itself and then reply with the note text when the bot asks. The bot confirms when the note is saved. |
| `/notes` | Implemented | Displays saved notes. | Send `/notes`. The bot lists saved notes (newest first) with a number, timestamp, and the note text. |
| `/latest` | Implemented | Retrieves the most recently saved note. | Send `/latest`. The bot shows the newest saved note. |
| `/delete` | Implemented | Deletes a saved note. | Send `/delete 2` to delete note number 2, or send `/delete` and then reply with the number shown in the list. The bot confirms deletion. |
| `/help` | Implemented (extra) | Shows available commands. | Send `/help` to see the command list and usage tips. |
| `/cancel` | Implemented (extra) | Cancels a pending save/delete step. | If the bot is waiting for a note or a delete number, send `/cancel` to stop that action. |

**Notes about behavior:**
- If you send plain text without a command, the bot asks you to use `/save` (it does not guess).
- The bot only responds to the configured owner (see [Security and Privacy](#security-and-privacy)).

---

## How DailyDrop Works

Here is the basic journey, in plain language:

1. **You open Telegram.** You find the bot at [@Dailydrp_bot](https://t.me/Dailydrp_bot).
2. **You start the bot.** You send `/start` and get a short welcome message.
3. **You save a note.** You send `/save` followed by your note (or send `/save` and then the note).
4. **DailyDrop processes the message.** The Node.js app checks that the message is from the allowed owner, understands the command, and prepares the note.
5. **The note is stored through 1Claw.** The app asks the 1Claw CLI to save the note in a 1Claw vault as a secure stored record.
6. **You can retrieve notes later.** You send `/notes` to see your list, or `/latest` to see the most recent one.
7. **You can remove notes you no longer need.** You send `/delete` and pick the note number to remove.

You do not need to understand vaults or the command line to use the bot. The technical parts run behind the scenes.

---

## Architecture

DailyDrop is intentionally small. Each part has a clear job.

### Telegram
- The user interface. This is where you type commands and read replies.
- Telegram delivers your messages to the bot and delivers the bot's replies back to you.
- DailyDrop uses Telegram's Bot API with long polling (the app regularly asks Telegram for new messages).

### Node.js
- The runtime that runs the DailyDrop application.
- It starts the bot, keeps the polling loop running, coordinates commands, and handles shutdown cleanly.

### Telegram Bot API (direct integration)
- The application talks to Telegram's Bot API directly using Node.js built-in `fetch`.
- It calls methods such as `getMe`, `getUpdates`, and `sendMessage`.
- **Implementation note:** The project does not use the grammY framework or any other Telegram library. It is a zero-runtime-dependency implementation.

### Application Logic
- Validates configuration (bot token and owner ID must be present).
- Parses commands (`/start`, `/save`, `/notes`, `/latest`, `/delete`, `/help`, `/cancel`).
- Checks whether the sender is the configured owner.
- Handles two-step flows (for example, waiting for the note text after `/save`).
- Formats note lists and handles errors without crashing.

### 1Claw Integration
- A small Node.js wrapper (`src/oneclaw.js`) that runs the `1claw` CLI as a local process using `child_process.execFile` (no shell).
- It builds safe, explicit commands for saving, listing, reading, and deleting notes.
- It passes the 1Claw API URL and vault ID explicitly on every command.
- It keeps note content out of logs.

### 1Claw Vault
- The place where DailyDrop's note records are stored.
- Each saved note is stored as its own 1Claw secret record (type `note`) under a DailyDrop-specific path.
- The vault keeps the data outside the application code and keeps it available between bot restarts.

---

## Architecture Diagram

```mermaid
flowchart LR
    U[Telegram User] -->|/start, /save, /notes, /latest, /delete| TG[Telegram]
    TG -->|updates (long polling)| BOT[Node.js DailyDrop App]
    BOT --> LOGIC[Application Logic<br/>command parsing, owner check, validation]
    LOGIC -->|save / list / get / delete| CLI[1Claw Integration<br/>CLI wrapper: execFile + 1claw]
    CLI -->|secret set/get/list/delete| API[1Claw API<br/>https://api.1claw.co]
    API --> VAULT[(1Claw Vault<br/>note records: dailydrop/notes/*)]

    VAULT --> API
    API --> CLI
    CLI --> LOGIC
    LOGIC --> BOT
    BOT -->|sendMessage| TG
    TG -->|reply| U
```

**Reading the diagram:** a message goes from the user to Telegram, then to the DailyDrop app. The app decides what to do and, when needed, uses the 1Claw CLI to store or fetch note records in the vault. The result travels back the same way to the user.

---

## How 1Claw Fits Into DailyDrop

This is the core of DailyDrop's storage design.

### What 1Claw does in this project
1Claw is the storage layer DailyDrop uses for saved notes. When you save a note, DailyDrop does not write it to a local database and does not hardcode it into the project. Instead, it stores the note in a 1Claw vault through the 1Claw CLI.

### Why DailyDrop uses 1Claw
- **Separation of concerns:** note data is stored outside the source code.
- **Persistence:** notes remain in the vault between bot restarts and on the machine where the authenticated 1Claw CLI can access them.
- **A real 1Claw integration:** the project uses 1Claw vault/secret operations as a functional part of the app, not as branding.

### How the application communicates with 1Claw
The app does **not** call 1Claw through a custom web SDK in this project. It uses the local `1claw` CLI:

- `src/oneclaw.js` runs the CLI with Node.js `child_process.execFile` (arguments are passed as an array, not through a shell command string).
- Every command includes the API URL explicitly: `--api-url https://api.1claw.co` (or the configured `ONECLAW_API_URL`).
- Every secret command includes the vault explicitly: `--vault <ONECLAW_VAULT_ID>`.
- The wrapper prefers the local `1claw.js` CLI entry (when found in the standard npm location) to avoid Windows `.cmd` shim spawn issues; it can also use a configured `ONECLAW_BIN`.

### How notes are stored and retrieved
DailyDrop stores **one 1Claw secret per note** (not one big file for all notes).

- **Path:** `dailydrop/notes/<id>`
- **ID format:** a timestamp plus a small random suffix (for example, `20261211T014133Z-6b61qh`)
- **Secret type:** `note`
- **Value:** a JSON record written via stdin, for example:

```json
{"id":"20261211T014133Z-6b61qh","text":"Buy milk","createdAt":"2026-12-11T01:41:33.000Z"}
```

Actual CLI operations used by the app:

| Action | 1Claw CLI operation (conceptual) |
|---|---|
| Save a note | `1claw --api-url <url> secret set dailydrop/notes/<id> --stdin --vault <vault> -t note` |
| List note records | `1claw --api-url <url> secret list --vault <vault> --prefix dailydrop/notes/ --json` |
| Read a note | `1claw --api-url <url> secret get dailydrop/notes/<id> --vault <vault> --quiet` |
| Delete a note | `1claw --api-url <url> secret delete dailydrop/notes/<id> --vault <vault> -y` |

For `/notes` and `/latest`, the app lists note entries, sorts them newest-first by creation time, then reads the note values it needs.

### How note records are associated with individual Telegram users
**Current implementation:** note records are **not** stored per Telegram user. All notes are written under the same vault prefix (`dailydrop/notes/`) in the configured vault.

The bot is designed as a **single-owner personal bot**: it checks the sender's Telegram ID against `OWNER_TELEGRAM_ID` and ignores messages from anyone else. This is an access check in the bot, not a per-user storage partition inside 1Claw.

### How the application avoids exposing sensitive information in source code
- The bot token and owner ID are read from environment variables (`.env`), not hardcoded.
- `.env` is ignored by git (`.gitignore`); `.env.example` contains placeholders only.
- The 1Claw wrapper does not log note values or secret payloads.
- Telegram bot tokens are redacted from error messages before logging.
- The app uses the existing authenticated 1Claw CLI session on the host machine; it does not embed a 1Claw password or secret value in the source code.

### Important distinctions (be precise)

- **Secret management:** 1Claw is used to store and retrieve vault records securely. In this project, those records are note entries.
- **Storing user-generated notes:** DailyDrop stores user notes as 1Claw `note` secrets (JSON payloads). This works for a small personal note inbox, but it is not the same as a full database with queries, indexes, or multi-user transactions.
- **Application authentication:** the app relies on the local machine's existing authenticated 1Claw CLI session (`1claw whoami`). If the CLI is not logged in, 1Claw operations will fail.
- **Telegram authentication:** Telegram identifies the sender's Telegram account. DailyDrop uses that Telegram user ID to decide whether the sender is the configured owner. This is separate from 1Claw authentication.

**Limitation:** 1Claw is a real part of the storage architecture here, but this project does not claim that 1Claw by itself provides a complete application database, user management system, or automatic per-user isolation. Those behaviors depend on the application design.

---

## Technology Stack

| Technology | What it is | How DailyDrop uses it |
|---|---|---|
| **Node.js** | A program that runs JavaScript on your computer/server. | Runs the bot, handles commands, and calls the 1Claw CLI. |
| **JavaScript** | The programming language used in this project. | Implements the config, bot logic, and 1Claw integration. |
| **grammY** | A popular JavaScript framework for building Telegram bots. | **Not used in this implementation.** DailyDrop talks to the Telegram Bot API directly to keep zero runtime dependencies. (grammY could be used in a future refactor.) |
| **Telegram Bot API** | Telegram's official interface for bots. | Used directly via Node.js built-in `fetch` for `getMe`, `getUpdates`, and `sendMessage`. |
| **1Claw CLI** | The command-line tool for 1Claw. | Stores, lists, reads, and deletes note records in a 1Claw vault. |
| **dotenv** | A common package for loading `.env` files. | **Not used as a dependency.** The project includes a small built-in `.env` loader in `src/config.js` (zero runtime dependencies). |

---

## Project Structure

Actual repository structure (application files):

```text
dailydrop/
├── .env.example        # Example environment variables (placeholders only)
├── .gitignore          # Prevents .env, logs, and node_modules from being committed
├── README.md           # Project documentation (this file)
├── package.json        # Project metadata and npm scripts (no runtime dependencies)
└── src/
    ├── index.js        # App entry point: loads config, starts bot, handles shutdown
    ├── config.js       # Loads .env, reads config values, validates required settings
    ├── bot.js          # Telegram long-poll loop, command handling, owner check, replies
    └── oneclaw.js      # 1Claw CLI wrapper: save/list/get/delete note records
```

**Local-only / not committed:** `.env` (your real credentials) is expected locally but is ignored by git. There is currently no `test/`, `docs/`, or `LICENSE` file in the repository.

---

## Installation and Setup

### 1. Install Node.js

Install Node.js 18 or newer (Node 24 was used during development/testing).

- Download: https://nodejs.org/
- Check your version:

```powershell
node --version
npm --version
```

### 2. Clone the repository

```powershell
git clone https://github.com/Web3banji/dailydrop.git
```

### 3. Enter the project directory

```powershell
cd dailydrop
```

### 4. Install dependencies

This project has **no runtime npm dependencies**. There is nothing to install with npm for normal use.

You can still run the syntax check script if you want:

```powershell
npm run check
```

### 5. Install or configure the 1Claw CLI

You need the `1claw` CLI installed and available on the same machine that runs the bot.

Verify it is installed:

```powershell
1claw --version
```

> The exact installation method for 1Claw depends on your 1Claw setup. Use the official 1Claw documentation/installer for your environment. Do not guess install commands.

### 6. Authenticate with an existing 1Claw account

Log in with the 1Claw CLI on the machine that will run DailyDrop, then confirm:

```powershell
1claw whoami
```

DailyDrop uses this existing local CLI session.

### 7. Create or select the required vault

DailyDrop needs a 1Claw vault to store note records. You can list vaults with:

```powershell
1claw vault list --json
```

If you need a new vault, use the 1Claw CLI vault creation command documented by 1Claw (for example, `1claw vault create <name>`). Use the vault ID you want in your `.env`.

The default vault ID in this project is `0c501eee-5aca-4470-a156-c54a5729c8ea` (the `vaultping` vault used during development). You can change it with `ONECLAW_VAULT_ID`.

### 8. Configure Telegram bot credentials securely

1. Create a bot with [@BotFather](https://t.me/BotFather) on Telegram and copy the bot token.
2. Get your numeric Telegram user ID (for example, by messaging [@userinfobot](https://t.me/userinfobot)).
3. Copy the example config:

```powershell
Copy-Item .env.example .env
```

4. Edit `.env` and set your values:

```env
TELEGRAM_BOT_TOKEN=your-telegram-bot-token
OWNER_TELEGRAM_ID=your-numeric-telegram-id
ONECLAW_VAULT_ID=0c501eee-5aca-4470-a156-c54a5729c8ea
ONECLAW_API_URL=https://api.1claw.co
```

### 9. Start DailyDrop

```powershell
node src/index.js
```

Then open Telegram and message [@Dailydrp_bot](https://t.me/Dailydrp_bot) (or your own bot) with `/start`.

---

## Configuration

DailyDrop is configured with environment variables. You can place them in a local `.env` file (loaded by `src/config.js`) or set them in your shell/environment.

### Required

| Variable | Required | Description |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | Yes | Telegram bot token from BotFather. |
| `OWNER_TELEGRAM_ID` | Yes | Numeric Telegram user ID allowed to use the bot. The app refuses to start without it. |

### Optional

| Variable | Default | Description |
|---|---|---|
| `ONECLAW_VAULT_ID` | `0c501eee-5aca-4470-a156-c54a5729c8ea` | The 1Claw vault where notes are stored. |
| `ONECLAW_API_URL` | `https://api.1claw.co` | 1Claw API URL passed explicitly to every CLI command. |
| `ONECLAW_BIN` | `1claw` (auto-resolved) | Optional path to the 1Claw executable/JS entry. Useful if `1claw` is not in the default location. |

### 1Claw configuration requirements

- The `1claw` CLI must be installed.
- The CLI must be authenticated on the host (`1claw whoami` should work).
- The configured vault must be accessible to that authenticated 1Claw account.

### Telegram configuration requirements

- A valid Telegram bot token.
- The bot must be reachable from the machine running DailyDrop (outbound HTTPS to Telegram API).
- `OWNER_TELEGRAM_ID` must match the Telegram account that should control the bot.

### Development vs. production behavior

There is no separate production build system in this project. The same Node.js process runs in both cases (`node src/index.js`).

Practical differences:
- **Development/local:** you typically use a local `.env` file and run the bot on your machine.
- **Production/server:** set environment variables securely in the host platform/process manager, keep the 1Claw CLI installed and authenticated on that host, and run the bot as a managed process. Do not commit `.env`.

---

## Running the Application

All commands below are taken from `package.json` / actual project behavior.

### Install dependencies

No runtime dependencies to install. Optional check:

```powershell
npm run check
```

### Start the application

```powershell
npm start
```

Or directly:

```powershell
node src/index.js
```

### Development mode

There is **no separate dev/watch script** configured (no `nodemon`, no `dev` script). Use `node src/index.js` and restart the process after code changes.

### Run tests

There is **no automated test script** configured in `package.json`. The available check is:

```powershell
npm run check
```

This performs JavaScript syntax checks on the source files (`node --check`). It does **not** run unit tests or live integration tests.

---

## Security and Privacy

- **Do not hardcode credentials.** Use `.env` or environment variables.
- **Never commit Telegram bot tokens.** `.env` is gitignored; only `.env.example` belongs in git.
- **Avoid logging sensitive content.** The app does not log note text or secret values. It redacts the Telegram bot token from error messages.
- **Keep secrets out of public repositories.** Use placeholders in docs and examples.
- **Use 1Claw for intended storage operations.** DailyDrop uses 1Claw vault secrets to store and retrieve note records.
- **Validate user identity.** The bot checks the Telegram sender ID against `OWNER_TELEGRAM_ID`.
- **Restrict access.** Messages from non-owner users are ignored (no response is sent).

### Important honesty about isolation

The current implementation provides **single-owner access control at the bot layer**:

- It **does** check that the Telegram sender is the configured owner before handling commands.
- It **does not** implement multi-user accounts or per-user note partitioning in storage.
- All notes are stored under the same prefix (`dailydrop/notes/`) in the configured vault.

This means DailyDrop is suitable as a personal bot for one owner. It should **not** be described as a multi-user system with verified per-user isolation unless that behavior is implemented and tested.

---

## Testing

### Available checks

| Test/check | Type | What it verifies | What it does NOT prove |
|---|---|---|---|
| `npm run check` | Syntax check | The main source files parse correctly with `node --check`. | Does not prove runtime behavior, Telegram integration, or 1Claw integration. |

### Live 1Claw integration verification (performed during development)

The actual 1Claw storage flow was tested against the real `vaultping` vault (`0c501eee-5aca-4470-a156-c54a5729c8ea`) using the real `src/oneclaw.js` wrapper:

- Save a test note: **passed**
- Retrieve the test note by ID: **passed**
- List notes and find the saved note: **passed**
- Retrieve latest note: **passed**
- Delete the test note: **passed**
- Confirm deletion (missing from list and `get` returned not found): **passed**
- Confirm existing vault data was preserved: **passed** (pre-existing vault paths remained unchanged)

These were real 1Claw operations, not mocked tests.

### Telegram verification

- `getMe` Telegram API check: **passed** (the configured bot token connected as `@Dailydrp_bot`).
- Full end-to-end Telegram command flow (sending `/save`, `/notes`, `/latest`, `/delete` from a live Telegram chat through the running bot): **not fully verified in this environment**.

### What is not present

- No automated unit test suite.
- No mocked 1Claw tests.
- No CI test workflow.

---

## Current Development Status

### Implemented

- Node.js project structure with zero runtime dependencies.
- `.env`-based configuration loading and required-config validation.
- 1Claw CLI wrapper for save/list/get/delete note operations.
- Telegram long-polling bot with owner-only access.
- Commands: `/start`, `/help`, `/save`, `/notes`, `/latest`, `/delete`, `/cancel`.
- Graceful shutdown on `SIGINT`/`SIGTERM`.

### Tested

- Source syntax check (`npm run check`): passed.
- Live 1Claw save/retrieve/list/latest/delete/confirm-deletion flow: passed.
- Existing vault data preservation during 1Claw test: passed.
- Telegram `getMe` connectivity with configured token: passed.

### Awaiting live verification

- Full end-to-end Telegram chat flow with the running bot (real user messages for all commands).
- Long-running polling behavior over time (reconnect/backoff behavior in real use).
- Behavior on very large numbers of notes (current `/notes` reads note contents one by one).

### Known limitations

- **Single-owner design only.** Not a multi-user note system.
- **No per-user storage partitioning.** Notes are stored under one shared prefix in one configured vault.
- **No local database/index.** Listing notes relies on 1Claw `secret list` plus reading note records.
- **No edit/search/tag features.** Notes can be saved, listed, read (latest/list), and deleted.
- **Depends on local 1Claw CLI auth.** The host must have a working authenticated 1Claw CLI session.
- **Delete uses list numbering.** Numbers come from the current newest-first list; use `/notes` before deleting if the list changed.
- **No automated test suite yet.** Only syntax check and manual/live verification were performed.

---

## Future Improvements

These are ideas, not implemented features:

- Search saved notes by keyword
- Categories and tags
- Note editing
- Scheduled reminders
- Better note organization (folders/pinned notes/archive)
- Exporting notes
- Richer Telegram UX (buttons, inline confirmations)
- Optional multi-user support with strict per-user isolation (would require design changes)

---

## Contribution

Contributions are welcome. A simple way to contribute:

1. Fork the repository.
2. Create a branch for your change.
3. Make and test your change.
4. Open a pull request with a clear description.

Please do not include real bot tokens, owner IDs, vault credentials, or personal note data in commits or screenshots.

---

## License

No `LICENSE` file is currently included in this repository, so no license is declared by this README. If you plan to make the project open for reuse, add an appropriate `LICENSE` file.
