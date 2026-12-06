# ZENYA SPEEDTEST

A static internet speed test website designed for GitHub Pages.

## Features
- Download speed test (about 5 seconds, 4 parallel connections)
- Upload speed test (about 5 seconds, 4 parallel connections)
- Ping and jitter estimate
- Public IP, ISP and country lookup
- Connection type (when supported by the browser)
- Local test history using browser localStorage
- Responsive dark purple interface

## Deploy to GitHub Pages
1. Create a **public** repository named `zenya-speedtest`.
2. Upload all files and folders from this project to the repository root.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select branch `main` and folder `/ (root)`, then save.
6. Wait for GitHub Pages to publish the site.

Your site URL will normally be:
`https://YOUR-USERNAME.github.io/zenya-speedtest/`

## Important notes
- GitHub Pages hosts the frontend only; it does not run a backend.
- Speed measurements use Cloudflare's public speed-test endpoints at `speed.cloudflare.com`.
- Public IP and ISP information are requested from `ipwho.is`.
- These third-party services receive requests from the visitor's browser. Their availability, network route, browser restrictions, and distance can affect results.
- The speed phases run for about 5 seconds each using four parallel connections, so a full test usually takes around 12–18 seconds depending on latency and server response. Measurements are estimates, not guaranteed ISP line speeds. For better consistency, close downloads and other bandwidth-heavy apps before testing.
- Test history is stored only in the visitor's browser and is not synced across devices.
