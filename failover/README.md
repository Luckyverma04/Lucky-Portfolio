# Independent Hosting Failover (Cloudflare Worker)

## Limitation on `*.onrender.com`
Existing links pointing directly to `https://lucky-portfolio-main.onrender.com/` **cannot** be intercepted by an external router when Render suspends the service, because Render owns the `onrender.com` DNS and TLS edge and serves its suspension page before user code runs.

## Security Hardening Built In
- Only redirects to trusted configured origins (`validateTrustedOrigin` blocks open redirects and credentialed URLs).
- Strips sensitive query parameters (`token`, `code`, `auth`, `key`, `secret`, `password`, `session`, `jwt`, etc.) before redirecting.
- Strips `authorization`, `cookie`, `proxy-authorization`, and `x-forwarded-host` headers on document navigations.
- Never redirects or replays `POST`, `PATCH`, `PUT`, or `DELETE` requests (returns JSON `503`).
- Reads at most `8 KB` from upstream HTML streams for suspension detection so large responses never exhaust Worker memory.
- Marks `/api/admin/*` and `Set-Cookie` responses `Cache-Control: private, no-store, max-age=0`.
- Ignores suspension keywords inside legitimate SPA HTML containing `<div id="root">` + `<script type="module">`.

## Recommended Permanent Solution
Use **Vercel** as your canonical portfolio URL everywhere (resumes, LinkedIn, GitHub, email signatures):

`https://lucky-portfolio-tau.vercel.app/`

## Optional Custom-Domain Failover Router
If you ever want automatic Render → Vercel failover for a URL you control (either a free `*.workers.dev` URL or your own custom domain on Cloudflare DNS):

```bash
cd failover
npx wrangler login
npx wrangler deploy
```

### How it works
1. Proxies incoming requests to `PRIMARY_ORIGIN` (`https://lucky-portfolio-main.onrender.com`) with a short `4s` timeout.
2. Detects HTTP `429`/`500`/`502`/`503`/`504`, timeouts, network errors, invalid/empty HTML, and Render suspension HTML (`"This service has been suspended."`).
3. Immediately returns a `302` redirect to `FALLBACK_ORIGIN` (`https://lucky-portfolio-tau.vercel.app`) preserving the full pathname and query string.
4. Prevents redirect loops with the `__lv_fo=1` query flag, `x-lv-failover` header, and host matching.
5. Caches outage state for `COOLDOWN_MS` (`60s`) inside the Worker isolate so subsequent visitors fail over instantaneously without waiting for the timeout.
6. Set `PREFER_CANONICAL_URL = "true"` in `wrangler.toml` to redirect all traffic straight to Vercel permanently.
