# ADR-004: SSRF protection for the website check

- Status: accepted
- Date: 2026-11-04

## Context
The website check (`rule19`) fetches a URL taken from repository metadata (untrusted). In CI this could reach internal services or cloud metadata endpoints.

## Decision
- Only `http(s)` URLs; redirects are followed manually (max `maxRedirects`) and the target host is re-checked for every hop.
- An address is allowed only if it is public unicast (`ipaddr.js` range `unicast`; IPv6 only inside 2000::/3). Loopback, private, link-local, CGNAT, multicast, reserved, documentation, IPv4-mapped/compatible, NAT64, 6to4 and Teredo are rejected.
- The default fetch uses an undici agent whose `connect.lookup` applies the same check at connect time, so the validated address is the one used (no DNS-rebinding window). A pre-check resolves the host as well, which also serves injected fetch implementations in tests.

## Consequences
- An injected `fetch` (tests only) bypasses the connect-time pinning; production code always uses the guarded fetch.
- Adds the `undici` and `ipaddr.js` dependencies.
