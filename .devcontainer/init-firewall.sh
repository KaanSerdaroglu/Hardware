#!/usr/bin/env bash
# Restricts the container's outbound network to the hosts in allowed-domains.txt plus GitHub.
# Runs as root at container start (the only command the 'node' user may run with sudo).
# Extra hosts for one run can only be added from the Mac (sudo inside the container drops the
# variable on purpose, so nothing running in the container can widen its own firewall):
#   ./scripts/devcontainer.sh firewall "pypi.org files.pythonhosted.org"
set -euo pipefail
IFS=$'\n\t'

DOMAINS_FILE=/etc/hardware-explorer/allowed-domains.txt
SET=allowed-domains

log() { printf '[firewall] %s\n' "$*"; }

# Keep Docker's embedded DNS (127.0.0.11) working: save its NAT rules before flushing.
DOCKER_DNS_RULES=$(iptables-save -t nat | grep "127\.0\.0\.11" || true)

# Start open so a re-run can fetch GitHub's ranges and resolve hosts; closed again below.
iptables -P INPUT ACCEPT
iptables -P OUTPUT ACCEPT
iptables -P FORWARD ACCEPT
iptables -F
iptables -X
iptables -t nat -F
iptables -t nat -X
iptables -t mangle -F
iptables -t mangle -X
ipset destroy "$SET" 2>/dev/null || true

if [ -n "$DOCKER_DNS_RULES" ]; then
  iptables -t nat -N DOCKER_OUTPUT 2>/dev/null || true
  iptables -t nat -N DOCKER_POSTROUTING 2>/dev/null || true
  while read -r rule; do
    [ -n "$rule" ] && eval "iptables -t nat $rule"
  done <<<"$(printf '%s\n' "$DOCKER_DNS_RULES" | grep -E '^-A' || true)"
fi

# DNS only to the resolver Docker configured (root-owned /etc/resolv.conf). Port 53 to any other
# address stays blocked, so it can't be used as a side channel to an outside server.
mapfile -t RESOLVERS < <(awk '/^nameserver/ {print $2}' /etc/resolv.conf |
  grep -E '^[0-9]{1,3}(\.[0-9]{1,3}){3}$' || true)
if [ "${#RESOLVERS[@]}" -eq 0 ]; then
  log "No IPv4 nameserver in /etc/resolv.conf"; exit 1
fi
for ns in "${RESOLVERS[@]}"; do
  iptables -A OUTPUT -p udp -d "$ns" --dport 53 -j ACCEPT
  iptables -A OUTPUT -p tcp -d "$ns" --dport 53 -j ACCEPT
  log "DNS allowed only via $ns"
done

# Loopback and replies to established connections (this also lets DNS answers back in).
iptables -A INPUT -i lo -j ACCEPT
iptables -A OUTPUT -o lo -j ACCEPT
iptables -A INPUT -m state --state ESTABLISHED,RELATED -j ACCEPT
iptables -A OUTPUT -m state --state ESTABLISHED,RELATED -j ACCEPT

ipset create "$SET" hash:net

# GitHub publishes its address ranges; fetch them before the firewall closes.
log "Fetching GitHub address ranges"
gh_meta=$(curl -fsS --max-time 20 https://api.github.com/meta)
if ! printf '%s' "$gh_meta" | jq -e '.web and .api and .git' >/dev/null; then
  log "GitHub's /meta response is missing expected fields"; exit 1
fi
while read -r cidr; do
  [[ "$cidr" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}/[0-9]{1,2}$ ]] || { log "Skipping unexpected range: $cidr"; continue; }
  ipset add "$SET" "$cidr" -exist
done < <(printf '%s' "$gh_meta" | jq -r '(.web + .api + .git)[]' | grep -v ':' | aggregate -q)

# Each allowed host, resolved now. CDN addresses can change; rerun this script if a host
# that should work starts failing.
domains=$(grep -vE '^\s*(#|$)' "$DOMAINS_FILE" | tr -d ' \r')
if [ -n "${EXTRA_ALLOWED_DOMAINS:-}" ]; then
  domains=$(printf '%s\n%s' "$domains" "$(printf '%s' "$EXTRA_ALLOWED_DOMAINS" | tr ' ,' '\n\n')")
fi
for domain in $domains; do
  [ -z "$domain" ] && continue
  ips=$(dig +short A "$domain" | grep -E '^[0-9]{1,3}(\.[0-9]{1,3}){3}$' || true)
  if [ -z "$ips" ]; then log "Could not resolve $domain (left blocked)"; continue; fi
  for ip in $ips; do ipset add "$SET" "$ip" -exist; done
  log "Allowed $domain"
done

# Connections coming in from Docker's network: published ports (dev server, preview) and editors
# such as VS Code. Replies leave through the established-connections rule. The container itself
# may not open connections into that network (other containers, the Docker VM).
host_ip=$(ip route | awk '/default/ {print $3; exit}')
if [ -n "$host_ip" ]; then
  host_net=$(printf '%s' "$host_ip" | sed 's/\.[0-9]*$/.0\/24/')
  iptables -A INPUT -s "$host_net" -j ACCEPT
fi

iptables -P INPUT DROP
iptables -P FORWARD DROP
iptables -P OUTPUT DROP
iptables -A OUTPUT -m set --match-set "$SET" dst -j ACCEPT
# Reject the rest immediately so blocked requests fail fast instead of hanging.
iptables -A OUTPUT -j REJECT --reject-with icmp-admin-prohibited

# No IPv6 at all, so nothing can route around the IPv4 rules.
if command -v ip6tables >/dev/null && ip6tables -L >/dev/null 2>&1; then
  ip6tables -F
  ip6tables -A INPUT -i lo -j ACCEPT
  ip6tables -A OUTPUT -o lo -j ACCEPT
  ip6tables -P INPUT DROP
  ip6tables -P FORWARD DROP
  ip6tables -P OUTPUT DROP
fi

# Check both directions.
if curl -fsS --max-time 5 https://example.com >/dev/null 2>&1; then
  log "FAILED: example.com is reachable, the firewall is not working"; exit 1
fi
if ! curl -sS --max-time 10 -o /dev/null https://api.anthropic.com; then
  log "FAILED: api.anthropic.com is not reachable"; exit 1
fi
if dig +time=2 +tries=1 @1.1.1.1 example.com >/dev/null 2>&1; then
  log "FAILED: a public DNS server is reachable directly"; exit 1
fi
if ! getent hosts registry.npmjs.org >/dev/null; then
  log "FAILED: name lookups through the configured resolver do not work"; exit 1
fi
log "Ready: only the allowed hosts and GitHub are reachable; DNS only via ${RESOLVERS[*]}"
