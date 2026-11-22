# Hardware Explorer development container.
#
# Everything installed here comes from official sources:
#   - Base image: the Docker Official Image for Node.js (node:22-bookworm-slim), Debian 12.
#   - System tools: Debian's own package archive (deb.debian.org) via apt.
#   - Claude Code: Anthropic's npm package @anthropic-ai/claude-code from registry.npmjs.org.
#   - Codex CLI: OpenAI's npm package @openai/codex from registry.npmjs.org.
#   - Python packages for the Ask pipeline (python-requirements.txt): onnxruntime (Microsoft),
#     tokenizers (Hugging Face) and numpy, from PyPI, pinned, as prebuilt wheels only.
#   - Headless Chromium for the browser tests: Microsoft's Playwright (npm package playwright,
#     the same version as in package-lock.json), which fetches its pinned Chromium build from
#     Playwright's CDN and the libraries Chromium needs from deb.debian.org.
# Nothing is downloaded from any other host, and no install script from the internet is piped
# into a shell. All of this happens at build time, on your Mac's Docker, before the firewall
# exists; the running container never needs these hosts.

FROM node:22-bookworm-slim

ARG TZ=Europe/London
# Pinned so every laptop builds the same tools. Update on purpose, in a commit; these lines are
# the only place the versions are set (devcontainer.json and scripts/devcontainer.sh use them).
ARG CLAUDE_CODE_VERSION=2.1.330
ARG CODEX_VERSION=0.171.0
# Must equal the @playwright/test version in package-lock.json, or the browser tests can't find
# their browser. scripts/devcontainer.sh build reads it from the lockfile automatically.
ARG PLAYWRIGHT_VERSION=1.65.1

ENV TZ=${TZ} \
    DEVCONTAINER=true \
    LANG=C.UTF-8

# Tools for development and for the network firewall (iptables, ipset, dig, aggregate).
# gh is Debian's packaged GitHub CLI, used only if you choose to sign in to GitHub inside the
# container (for example so `claude --teleport` can fetch a private repository).
# The last line is for building avr-gcc to WebAssembly (tools/compiler/, Phase 10): GCC builds
# its generator programs natively first, and the GCC and binutils builds run flex, bison, m4 and
# makeinfo (texinfo). apt verifies every package against Debian's archive keyring.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates curl git less procps sudo jq nano bash-completion \
      iptables ipset iproute2 dnsutils aggregate \
      gh python3 python3-venv \
      build-essential flex bison m4 texinfo xz-utils bzip2 patch file \
 && rm -rf /var/lib/apt/lists/*

# Python for the Ask pipeline (tools/ask/), in its own virtual environment on PATH.
# --only-binary: wheels only, so no package runs setup code while installing.
COPY python-requirements.txt /opt/ask-venv-requirements.txt
RUN python3 -m venv /opt/ask-venv \
 && /opt/ask-venv/bin/pip install --no-cache-dir --only-binary=:all: -r /opt/ask-venv-requirements.txt
ENV PATH=/opt/ask-venv/bin:$PATH

# Headless Chromium and its system libraries, in a shared read-only folder so the browser tests
# run without any network access beyond localhost.
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright
RUN npx -y "playwright@${PLAYWRIGHT_VERSION}" install --with-deps chromium \
 && chmod -R a+rX,go-w /opt/ms-playwright \
 && rm -rf /root/.npm /var/lib/apt/lists/*

# Global npm packages go to a directory the non-root user owns.
ENV NPM_CONFIG_PREFIX=/usr/local/share/npm-global
ENV PATH=/usr/local/share/npm-global/bin:$PATH
# Login shells (and some editors' terminals) rebuild PATH from /etc/profile, so add it there too.
RUN echo 'export PATH=/usr/local/share/npm-global/bin:/opt/ask-venv/bin:$PATH' > /etc/profile.d/npm-global.sh

# Claude Code keeps its login, settings, session history and synced claude.ai skills in
# CLAUDE_CONFIG_DIR. A named Docker volume is mounted there, so nothing lands on the host.
ENV CLAUDE_CONFIG_DIR=/home/node/.claude
# Updates come from rebuilding the image, so the version stays pinned between rebuilds.
ENV DISABLE_AUTOUPDATER=1

RUN mkdir -p /usr/local/share/npm-global /home/node/.claude /home/node/.codex /home/node/host-claude/.claude/skills \
             /commandhistory /workspace /workspace/node_modules \
 && chown -R node:node /usr/local/share/npm-global /home/node /commandhistory /workspace

# The firewall is the only thing the non-root user may run as root.
COPY init-firewall.sh /usr/local/bin/init-firewall.sh
COPY allowed-domains.txt /etc/hardware-explorer/allowed-domains.txt
COPY claude-dev.sh /usr/local/bin/claude-dev
COPY codex-login.sh /usr/local/bin/codex-login
RUN chmod 0755 /usr/local/bin/init-firewall.sh /usr/local/bin/claude-dev /usr/local/bin/codex-login \
 && chmod 0644 /etc/hardware-explorer/allowed-domains.txt \
 && echo 'node ALL=(root) NOPASSWD: /usr/local/bin/init-firewall.sh' > /etc/sudoers.d/node-firewall \
 && chmod 0440 /etc/sudoers.d/node-firewall

USER node
WORKDIR /workspace

RUN npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" \
 && npm cache clean --force

# Codex keeps its login and settings in ~/.codex, also a named Docker volume.
RUN npm install -g "@openai/codex@${CODEX_VERSION}" \
 && npm cache clean --force

# Persistent shell history across container restarts.
RUN echo 'export HISTFILE=/commandhistory/.bash_history PROMPT_COMMAND="history -a"' >> /home/node/.bashrc \
 && echo 'alias claude-auto="claude-dev --permission-mode auto"' >> /home/node/.bashrc \
 && echo 'alias claude-yolo="claude-dev --permission-mode bypassPermissions"' >> /home/node/.bashrc

# `codex login` goes through codex-login, which lets the host's browser reach Codex's sign-in
# callback on 127.0.0.1:1455 inside the container (see codex-login.sh).
RUN echo 'codex() { if [ "${1:-}" = login ]; then shift; codex-login "$@"; else command codex "$@"; fi; }' >> /home/node/.bashrc

CMD ["sleep", "infinity"]
