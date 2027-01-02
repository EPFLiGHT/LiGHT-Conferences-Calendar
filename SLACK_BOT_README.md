# Slack bot

The Slack side of [LiGHT Events Radar](README.md): slash commands to look up deadlines, plus daily
reminders in DMs and channels.

## What it does

- Slash commands to search conferences and view upcoming deadlines
- Opt-in DM reminders 30, 7 and 3 days before each deadline
- Deadline posts in any channel the bot is added to
- Subject filters (ML, CV, NLP, SEC, etc.)
- A Home tab with your reminder toggle and the next deadlines and events
- Multi-workspace install via OAuth

## Installing

Two options:

- **OAuth** (recommended): lets anyone install the bot to their workspace via an "Add to Slack" button. See [OAUTH_SETUP.md](./OAUTH_SETUP.md).
- **Manual single-workspace install**: quicker, no OAuth setup. Steps below.

## Manual setup

### 1. Create the Slack app

At [api.slack.com/apps](https://api.slack.com/apps), create a new app from scratch. Name it `LiGHT Events Radar` and pick your workspace.

### 2. Bot scopes

Under **OAuth & Permissions → Bot Token Scopes**, add:

```text
chat:write         # post to channels the bot is in
chat:write.public  # post to channels the bot is not in
commands           # slash commands
channels:read      # detect when the bot joins/leaves public channels
groups:read        # same, for private channels
mpim:read          # same, for group DMs
users:read
users:read.email
```

### 3. Install to the workspace

In **OAuth & Permissions**, click "Install to Workspace" and copy the bot token (`xoxb-...`).

### 4. Signing secret

Under **Basic Information → App Credentials**, copy the signing secret.

### 5. Slash commands

Under **Slash Commands**, create one command per entry below. They all share the same request URL: `https://your-project.vercel.app/api/slack/commands`. Slack shows the description and hint while someone types the command.

```text
Command             Short description                          Usage hint
/conf-upcoming      See what's coming up next
/conf-search        Search by name, city or country            geneva
/conf-subject       Browse the events of one subject           global health
/conf-info          Get every deadline and link of one event   ICML
/conf-subscribe     Turn on reminders in your DMs
/conf-unsubscribe   Turn reminders off
/conf-settings      Check whether reminders are on
/conf-help          Show all commands
```

### 6. Interactivity

Under **Interactivity & Shortcuts**, turn it on and set the request URL to `https://your-project.vercel.app/api/slack/interactions`.

### 7. Events

Under **Event Subscriptions**, enable events with request URL `https://your-project.vercel.app/api/slack/events` and subscribe to these bot events:

- `member_joined_channel` and `member_left_channel`: the bot uses these to track which channels should get channel reminders
- `app_uninstalled` and `tokens_revoked`: cleanup when a workspace removes the app
- `app_home_opened`: the bot redraws the Home tab each time someone opens it

Skipping this step means channel reminders and the Home tab won't work (personal DM reminders still will).

### 8. Home tab

Under **App Home**, turn on **Home Tab**. It needs no extra scopes, so existing installs pick it up without reinstalling.

## Deploying

Import the repo into Vercel and set these environment variables:

```text
SLACK_BOT_TOKEN=xoxb-...
SLACK_SIGNING_SECRET=...
CONFERENCES_DATA_URL=https://conferences.light-laboratory.org
APP_URL=https://your-project.vercel.app
CRON_SECRET=<random string>
CHANNEL_REMINDER_DAYS=30,7,3   # optional
```

Notes:

- `CONFERENCES_DATA_URL` is the base URL serving the YAML files. The bot appends `/data/conferences.yaml`, `/data/summits.yaml`, and `/data/workshops.yaml`.
- `APP_URL` is the deployment serving the API routes: the "Add to Calendar" links and the OAuth redirect URL are built from it. It defaults to `https://conferences-calendar.vercel.app`.
- `CRON_SECRET` authenticates the cron jobs.
- `CHANNEL_REMINDER_DAYS` sets how many days before a deadline channel reminders go out (defaults to `30,7,3`).

Then add an Upstash Redis database from the Vercel Marketplace, name it `conferences-slack-bot-kv`, and link it to the project. Credentials are injected automatically.

After the first deploy, update the request URLs in the Slack app config to point at your Vercel URL.

Every push to `main` then deploys the bot through the `vercel` job in `.github/workflows/nextjs.yml`, once the checks pass. Vercel's own Git connection is not used. The job stores no token; it needs:

- The repository variables `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`, as found in `.vercel/project.json` after `npx vercel link`.
- A Vercel OIDC policy that trusts this repository's `main` branch. Create it once, signed in with `npx vercel login`:

```bash
npx vercel oidc-policies create --name github-main-deploy \
  --issuer https://token.actions.githubusercontent.com \
  --claim aud=https://github.com/EPFLiGHT \
  --claim repository=EPFLiGHT/LiGHT-Conferences-Calendar \
  --claim ref=refs/heads/main \
  --command deploy --project conferences-calendar
```

`Not authorized` in the "Sign in to Vercel" step means the policy does not match, for example after renaming the repository.

## Commands

- `/conf-upcoming`: next 5 deadlines and next 5 event starts
- `/conf-search <name or place>`: the next 10 events whose name, city or country matches (e.g. `/conf-search geneva`)
- `/conf-subject <subject>`: the next 10 events of a subject, by name or code (e.g. `/conf-subject machine learning` or `ML`); without one, a button per subject
- `/conf-info <name>`: every open deadline and link of one event, in its next edition (add the year for another); a name that fits several events is answered like a search
- `/conf-subscribe`, `/conf-unsubscribe`, `/conf-settings`: turn DM reminders on, off, or see which; each reply has the button to flip them
- `/conf-help`: list commands

## Reminders

Two cron jobs run each morning at 9:00 UTC (configured in `vercel.json`):

- **Personal reminders** (`cron/daily-check`): subscribed users get one DM when a deadline or event start is 30, 7 or 3 days away.
- **Channel reminders** (`cron/channel-reminders`): any channel the bot is a member of gets a post when a deadline or event start is `CHANNEL_REMINDER_DAYS` days away (default 30 / 7 / 3).

A reminder that misses its day goes out on the next run: a deadline added late, a failed run, or cards that did not fit in a full digest. Each user or channel has a ledger of what it was reminded of, so nothing is sent twice, and a new one starts without a backlog. A late addition whose next reminder day is tomorrow waits for it.

Both send at most one message per target per day, even if a job runs twice, and answer with a JSON summary (`deadlines`, `eventStarts`, `targets`, `sent`, `skipped`, `failed`, `errors`). When Slack reports a workspace's token as revoked or its account inactive, that workspace is purged as on uninstall. An archived or unreachable channel is unsubscribed, and a user Slack cannot reach has DM reminders switched off.

## Stored data

Everything lives in Upstash Redis under `slackbot:` (key layout in `src/slack-bot/lib/kvKeys.ts`):

- **Users**: Slack user ID, workspace ID, whether DM reminders are on, created/updated timestamps.
- **Channels**: channel ID and name, workspace ID, who added the bot, when.
- **Workspaces**: bot token and install metadata from the OAuth flow.
- **Short-lived**: once-a-day reminder markers, a 7 day ledger of each user's or channel's reminders, and a 5 minute cache of the conference data.

When a workspace uninstalls the app, its token, metadata and channel subscriptions are deleted and its users' DM reminders are switched off. User records are kept; after a reinstall, users turn reminders back on with `/conf-subscribe`.

## Local development

```bash
pnpm install
cp .env.example .env.local   # fill in credentials
pnpm dev
```

For `.env.local` you'll need the same variables as production. For `CONFERENCES_DATA_URL` and `APP_URL`, use `http://localhost:3000`. You'll also need the Redis credentials, `KV_REST_API_URL` and `KV_REST_API_TOKEN` (pull them from the Vercel dashboard or the Upstash console).

To let Slack reach your local server:

```bash
ngrok http 3000
```

Then point the Slack app URLs at the ngrok URL.

To hit a command directly:

```bash
curl -X POST http://localhost:3000/api/slack/commands \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "command=/conf-upcoming&user_id=U123456"
```

## Layout

```text
src/app/api/slack/
├── commands/route.ts             # slash commands: dispatch and the one error boundary
├── interactions/route.ts         # button clicks
├── events/route.ts               # channel joins/leaves, Home tab opens, uninstalls
├── install/route.ts              # OAuth "Add to Slack" entry point
├── oauth/callback/route.ts       # OAuth token exchange
├── cron/daily-check/route.ts     # personal DM reminders
└── cron/channel-reminders/route.ts

src/slack-bot/
├── config/constants.ts      # settings and the COMMANDS catalog (pure data, also used by the install page)
├── commands/                # one handler per command, bound to COMMANDS in commands/index.ts
├── lib/                     # everything else: storage, Slack client, middleware, reminder job, logger
│   └── messages/            # Block Kit builders: cards, digest, command replies, Home tab
└── testing/                 # in-memory Redis and signed-request helpers for tests

src/utils/                   # shared with the frontend (YAML parsing, queries)
src/types/                   # conference + Slack types
```

## Troubleshooting

**"Invalid signature"**: `SLACK_SIGNING_SECRET` is wrong or missing in Vercel.

**Commands don't respond**: check `vercel logs`, confirm the Slack request URLs match the deployment, and curl the endpoint to make sure it's reachable.

**Reminders not sending**: check the cron job ran (Vercel logs), make sure the bot token has `chat:write`, and confirm the user is subscribed with `/conf-settings`. Reminders are switched off automatically for users and workspaces Slack reports as gone (see Reminders).

**"Failed to fetch conferences"**: `CONFERENCES_DATA_URL` is wrong, or the YAML files aren't accessible. Curl all three to confirm.

**Calendar links broken**: `APP_URL` should be the public Vercel URL, not localhost.

**Home tab is empty**: turn on **Home Tab** under App Home and subscribe to the `app_home_opened` bot event.

Vercel logs: `vercel logs --follow`. Slack event logs are under your app at api.slack.com/apps.

## Cost

Fits in the free tiers for Vercel, Upstash Redis, and Slack. Fine for small to medium teams.

## License

See the main project's LICENSE.
