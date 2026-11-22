# Dev container

Runs Claude Code (and the project's tools) in a Docker container that can see **only this
project folder**. Your personal Claude skills are mounted read-only; Claude's login, settings and
history live in a Docker volume, not in your host `~/.claude`. Outbound network is limited to
Anthropic, npm, GitHub and Sigstore's key metadata (for `npm audit signatures`) by a firewall
that starts with the container. Everything else, including the browser for the tests, is
installed when the image is built, so the running container never needs more.

Name lookups go only to Docker's own resolver; port 53 to any other server is blocked. The
container accepts connections from Docker's network (for published ports and editors) but cannot
open connections into it, so it can't reach other containers or the Docker VM.

That makes it reasonable to run Claude without permission prompts. It is not a guarantee: Claude
can still change anything in this folder (which you'll see in git) and reach the allowed hosts.

## Requirements

Docker Desktop on your Mac. Optional: VS Code with the Dev Containers extension.

## Start it from a terminal

```sh
./scripts/devcontainer.sh build     # first time, or after changing .devcontainer/
./scripts/devcontainer.sh up        # start the container and firewall
./scripts/devcontainer.sh auto      # Claude Code in auto mode (a classifier checks each action)
./scripts/devcontainer.sh yolo      # no prompts at all (bypassPermissions)
./scripts/devcontainer.sh shell     # a plain terminal inside the container
```

The first `claude` run asks you to sign in. Choose the claude.ai account; when the browser shows
a code, paste it into the terminal (the browser can't call back into the container). The login is
kept in the `hardware-explorer-claude` volume.

Inside the container, `npm ci` installs the project's packages into a separate volume.

## What works inside

- `npm run check`, `npm run build`, `npm audit` and `npm audit signatures`.
- `npm run test:e2e`: headless Chromium is built into the image (`/opt/ms-playwright`), so the
  browser tests run with no extra network access.
- `npm run dev` (port 5173) and `npm run preview` (port 4173): open
  <http://localhost:5173> on your Mac. The ports are published to your Mac's `127.0.0.1` only,
  so other machines on your network can't reach them.

The container's Chromium must match the project's Playwright version. After updating
`@playwright/test`, rebuild: `./scripts/devcontainer.sh build` reads the version from
`package-lock.json`. In VS Code, update `PLAYWRIGHT_VERSION` in `.devcontainer/devcontainer.json`
first. Ports and shared memory are set when the container is created, so after changing them run
`./scripts/devcontainer.sh remove`, then `up` (volumes, including the login, are kept).

The image also has Debian's native build tools (build-essential, flex, bison, m4, texinfo,
xz-utils, bzip2, patch, file). Only `npm run build:compiler` uses them, to rebuild the in-browser
compiler (see `tools/compiler/README.md`); the downloads it needs (ftp.gnu.org,
downloads.arduino.cc, storage.googleapis.com for Emscripten) must be allowed from the Mac for
that run: `./scripts/devcontainer.sh firewall "ftp.gnu.org downloads.arduino.cc storage.googleapis.com"`.

## Or open it in VS Code

**Dev Containers: Reopen in Container.** Same image and volumes. VS Code forwards your host
git credentials and SSH agent into containers by default; to keep them out, set
`"dev.containers.copyGitConfig": false` and `"dev.containers.gitCredentialHelperConfigLocation": "none"`
in your VS Code user settings, and don't run an SSH agent for that window.

## Codex CLI

OpenAI's Codex CLI is installed in the image (`@openai/codex`), and the firewall allows
`api.openai.com`, `auth.openai.com` and `chatgpt.com`. Its login and settings live in the
`hardware-explorer-codex` volume (`/home/node/.codex`), so they survive `remove` and rebuilds.

Start it with `./scripts/devcontainer.sh codex` (or `codex` in the container's shell).

**Signing in with ChatGPT.** Run `codex login` (in the container's shell, or
`./scripts/devcontainer.sh codex login` from your Mac) and open the link it prints in your Mac's
browser. This is ChatGPT's normal browser sign-in; the login is saved in the volume, so each person
does it once per laptop.

How it reaches the container: after you sign in, the browser is sent to
`http://127.0.0.1:1455/auth/callback`. Port 1455 on your Mac is published into the container
(`127.0.0.1` only, so nothing else on your network can reach it; VS Code forwards it the same
way). Codex listens only on the container's own loopback, so `codex login` runs it through
`codex-login` (`.devcontainer/codex-login.sh`), which relays that port to Codex for the length of
the login and then stops. Without this the browser shows "127.0.0.1 refused to connect".

- A container created before this was added doesn't have the port: run
  `./scripts/devcontainer.sh remove` then `up` (logins and other volumes are kept).
- Port 1455 must be free on your Mac when the container starts; quit any Codex login running on
  the Mac itself.
- Codex's device-code sign-in (`codex login --device-auth`) also works through the firewall, but
  it needs device codes enabled on your ChatGPT account, which lets codes started by someone else
  be approved too, so we don't use it.

Or sign in with an API key instead (`OPENAI_API_KEY`; see `codex login --help`).

If Codex later can't connect, chatgpt.com's addresses have changed: run
`./scripts/devcontainer.sh firewall`.

## Skills

- **Personal skills** in `~/.claude/skills` on your Mac are mounted read-only and loaded through
  the `claude-dev` wrapper (`--add-dir /home/node/host-claude`).
- **Skills on your claude.ai account** sync automatically once you sign in with that account.

## Continuing the claude.ai session

The work before the container was done in a claude.ai session. Three ways to carry on:

1. **Handoff (always works).** `CLAUDE.md` and `docs/HANDOFF.md` hold the rules, decisions and
   current status. Start Claude in the container and say: _"Read docs/HANDOFF.md and continue."_
2. **Teleport (may not work for this session).** `./scripts/devcontainer.sh teleport session_01UwUXjPHHy8SrWdLonXCn87`
   pulls a cloud session's full conversation into the terminal. It requires the same claude.ai
   account, a clean git state, and a checkout of the **same GitHub repository** the session was
   started on. That session worked on this folder through the Claude desktop app rather than on a
   GitHub repository, so teleport may refuse it.
3. **Message it from the container.** `claude -p "your message" --cloud session_01UwUXjPHHy8SrWdLonXCn87`
   queues a message into the cloud session; replies appear on claude.ai, not in the terminal.

Don't let the cloud session and a container session edit the folder at the same time.

## What `build` downloads

- `node:22-bookworm-slim`: the Docker Official Image for Node.js (Docker Hub).
- Debian 12 packages from deb.debian.org: ca-certificates, curl, git, less, procps, sudo, jq,
  nano, bash-completion, iptables, ipset, iproute2, dnsutils, aggregate, gh.
- `@anthropic-ai/claude-code` 2.1.330 from registry.npmjs.org (Anthropic's official package).
- `@openai/codex` 0.171.0 from registry.npmjs.org (OpenAI's official package). Both versions are
  pinned in the Dockerfile (`CLAUDE_CODE_VERSION`, `CODEX_VERSION`); change them there, in a commit.
- Python 3 from Debian, and three PyPI packages for Ask (`.devcontainer/python-requirements.txt`, pinned,
  prebuilt wheels only): `onnxruntime` (Microsoft), `tokenizers` (Hugging Face), `numpy`.
- `playwright` (Microsoft, same version as the lockfile) from registry.npmjs.org, which then
  downloads its pinned Chromium build from Playwright's CDN and Chromium's libraries and fonts
  from deb.debian.org.

## Troubleshooting

- **An allowed host stopped working:** CDN addresses change. Run `./scripts/devcontainer.sh firewall`.
- **Need another host once** (after approving it): from your Mac,
  `./scripts/devcontainer.sh firewall "example.org other.example"`. It stays open until the
  firewall is next run (`./scripts/devcontainer.sh firewall` with no hosts closes it again).
  This only works from the Mac: inside the container, sudo drops the variable, so Claude can't
  widen its own firewall.
- **Browser tests say the executable doesn't exist:** the image's Chromium is for a different
  Playwright version. Rebuild the image.
- **Start over with a fresh login:** `./scripts/devcontainer.sh reset-login`.
