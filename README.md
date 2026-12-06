# ZENYA SPEEDTEST

A responsive internet performance test frontend hosted entirely on GitHub Pages.

## Deploy on GitHub Pages

1. Upload the contents of this folder to the root of the public repository.
2. Open **Settings → Pages**.
3. Choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
4. Save and wait for the deployment to finish.

The existing project URL remains:

`https://xdisr6819-code.github.io/zenya-speedtest/`

## Measurements

- HTTP latency: 10 sequential requests to Cloudflare, reporting average and minimum successful response time
- Jitter estimate: mean absolute difference between adjacent successful latency samples
- Download throughput: 10-second timed test using 4 parallel streams
- Upload throughput: 10-second timed test using 4 parallel requests
- Failed probe rate: percentage of failed HTTP latency probes; this is not ICMP packet loss
- Public IP, ISP and approximate location lookup
- Local test history, copy result and native share support where available

A complete run normally takes around 22–30 seconds, depending on latency and browser/network scheduling. The progress indicator follows the test phases; a completed test is required before final values are shown.

## Providers and limitations

- The site is static and hosted by GitHub Pages. It does not require a VPS or project-owned backend.
- Speed measurements use Cloudflare's public endpoints at `https://speed.cloudflare.com`.
- IP/ISP/location lookup uses `https://ipwho.is`.
- Results represent throughput and HTTP latency from the visitor's device to these providers. They are not a guarantee of the ISP plan's maximum speed.
- Results vary with Wi-Fi/mobile signal, device performance, background traffic, routing, provider capacity and browser limits.
- Multiple parallel streams help use available bandwidth, but cannot guarantee line-rate results.
- HTTP latency is not ICMP ping. The failed-probe rate is not network-layer packet loss.
- History is stored in the current browser using local storage and is not synced across devices.
- External providers receive requests from the visitor's device and may process its IP/network information under their own privacy policies.

## Files

- `index.html` — page structure and asset references
- `style.css` — responsive dark-purple interface
- `script.js` — test execution, metrics, connection lookup and history
- `assets/favicon.svg` — browser tab icon
- `assets/logo.svg` — site logo
