#!/usr/bin/env bash
# `codex login` with ChatGPT's normal browser sign-in, from inside the container.
#
# After you sign in, the browser on the host is sent to http://127.0.0.1:1455/auth/callback.
# Codex listens on 127.0.0.1:1455 *inside the container*, which a port published by Docker can't
# reach (Docker forwards to the container's network address, not its loopback). So for the length
# of the login only, a small relay listens on the container's network address, port 1455, and
# passes each connection to Codex. The script publishes that port on the host's 127.0.0.1 only;
# VS Code forwards it to the container's loopback directly and doesn't need the relay.
#
# Installed in the image as /usr/local/bin/codex-login. Extra arguments go to `codex login`.
set -euo pipefail

node -e '
  const net = require("net");
  const os = require("os");
  const addrs = Object.values(os.networkInterfaces()).flat()
    .filter((a) => a.family === "IPv4" && !a.internal).map((a) => a.address);
  for (const addr of addrs) {
    net.createServer((client) => {
      const codex = net.connect(1455, "127.0.0.1");
      client.pipe(codex).pipe(client);
      client.on("error", () => codex.destroy());
      codex.on("error", () => client.destroy());
    }).on("error", (e) => console.error("codex-login relay:", e.message)).listen(1455, addr);
  }
' &
relay=$!
trap 'kill "$relay" 2>/dev/null || true' EXIT

codex login "$@"
