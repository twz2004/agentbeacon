# AgentBeacon

AgentBeacon is a static Open Agentic Web (MVP Profile 0.3) app for finding agentic websites and checking whether their published manifests actually follow the spec.

Because the Open Agentic Web does not have a central registry, you end up needing two things pretty quickly: a way to browse sites by what they do, and a way to check a site's `agent-manifest.json` and `.network.json` before linking to it or handing it a BYOK key. AgentBeacon handles both in the browser, and it is also a conforming Open Agentic Website itself with a 4-agent Neuro SAN network running locally via the reference runtime.

## What's in here

- **Directory**: Filter agentic sites by keyword, category, `peer_policy.mode` (`closed`, `open`, `allowlist`), and minimum score.
- **Trust Inspector**: Paste any public HTTPS site URL (or click **Self-Inspect This Site**) to run 14 MVP Profile 0.3 and secret-leak checks (`S2`, `M1`-`M5`, `N3`-`N10`, `F1`) directly in the browser.
- **Agent Graph**: Parses the resolved `.network.json` into an SVG graph showing the front agent, specialist agents, grounded site actions, and linked peers.
- **Compare & Link Export**: Compare two sites side by side, then click **+ Link** on verified entries to generate `links.json`, `allowed_peers`, and HOCON `link_labels` blocks you can paste into your own site.
- **4-Agent Browser Assistant**:
  - `beacon_concierge` (`front_man`): routes requests to the right specialist
  - `directory_scout`: grounded `search_directory` and `compare_sites`
  - `trust_auditor`: grounded `inspect_site` and `generate_link_snippet`
  - `registry_curator`: grounded `register_site` and `remove_site` (both marked `irreversible` and gated behind a confirmation dialog)

Everything in the directory, inspector, graph, comparison view, and link generator works right away with no API key. If you want to chat with the 4-agent network at the bottom of the page, add a Mozilla Otari or BYOK key in Settings.

## Using `lib/oaw-inspector.js` on its own

I split the validator, secret scanner, graph builder, and link snippet generator into a standalone ES module (`./lib/oaw-inspector.js`) with no external dependencies. It works in both the browser and Node.js:

```js
import { inspectBundle, inspectLiveUrl, scanForSecrets, generateLinkSnippet } from "./lib/oaw-inspector.js";

const live = await inspectLiveUrl("https://twz2004.github.io/agentbeacon/");
console.log(live.report.score, live.report.grade, live.report.checks);

const scan = scanForSecrets(JSON.stringify(manifest));
```

## Project layout

- `index.html`, `styles.css`, `script.js`: UI, `App.page` state, and grounded operations
- `site-actions.js`, `site.js`, `chat-follow.js`: browser runtime mount, 7 grounded actions (5 read, 2 irreversible), and confirmation dialogs
- `agent-manifest.json`, `links.json`, `agentbeacon.hocon`, `agentbeacon.network.json`: MVP Profile 0.3 manifest and compiled 4-agent network
- `lib/oaw-inspector.js`: standalone validator, secret scanner, graph builder, and link generator
- `data/directory-seed.js`: seed directory entries with embedded manifest/network snapshots for offline testing
- `runtime/`: official Open Agentic Web browser runtime (unmodified)
- `bridge/`, `.well-known/`: generated action bridge and discovery files
- `_headers`, `vercel.json`: CORS headers for Cloudflare Pages, Netlify, and Vercel

## Running locally

It's plain static files and ES modules, so any local HTTP server works:

```bash
python3 -m http.server 8080
# open http://127.0.0.1:8080/
```

## Deploying

- **GitHub Pages**: Push to a public repo and turn on Pages for `main` (root). GitHub Pages sends `Access-Control-Allow-Origin: *` on static assets out of the box.
- **Cloudflare Pages / Netlify**: Deploy the repo root; `_headers` sets the CORS headers.
- **Vercel**: Run `npx vercel --prod`; `vercel.json` sets the CORS headers.

## License

MIT (see `LICENSE`).
