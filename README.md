# ZENYA SPEEDTEST

A GitHub Pages-hosted internet performance test frontend.

## Deploy
1. Upload the contents of this folder to the root of the public repository.
2. Open **Settings → Pages**.
3. Set **Deploy from a branch**, branch `main`, folder `/ (root)`.
4. Save and wait for the GitHub Pages deployment.

Existing project URL remains:
`https://xdisr6819-code.github.io/zenya-speedtest/`

## What it measures
- HTTP round-trip latency (10 sequential probes), average and minimum
- Jitter estimate (mean absolute difference between successful consecutive probes)
- Download throughput (10-second timed test, 4 parallel streams)
- Upload throughput (10-second timed test, 4 parallel requests)
- Approximate failed-probe percentage (not ICMP packet loss)
- Public IP / ISP / location lookup
- Local browser history, copy and share result

## Infrastructure and limitations
- The frontend is hosted entirely on GitHub Pages. No project-owned backend or VPS is required.
- Throughput tests use Cloudflare's public speed-test endpoints at `speed.cloudflare.com`.
- IP and ISP lookup uses `ipwho.is`.
- Browser requests go directly to these third-party providers. Their availability, CORS policy, rate limits, routing, distance, and capacity affect test results.
- This measures throughput to Cloudflare, not a guaranteed maximum of the user's ISP plan. Multiple concurrent requests improve link utilization but cannot guarantee line-rate results.
- The latency metric is HTTP request round-trip time, not ICMP ping. The displayed failed-probe percentage is HTTP probe failure rate, not network-layer packet loss.
- History is stored locally in the visitor's browser and is not synced across devices.
- External providers receive the relevant requests and may process visitor IP/network information under their own policies.

## Project files
- `index.html` — semantic page structure
- `style.css` — responsive dark-purple interface
- `script.js` — real measurement flow and history
- `assets/` — SVG identity assets
