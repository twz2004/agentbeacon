# Devpost Submission - AgentBeacon

## Project Name
AgentBeacon

## Tagline
Find Open Agentic Web sites, check MVP Profile 0.3 conformance and leaked keys in your browser, view multi-agent graphs, and export `links.json` configs.

---

## Why I built it
I like that Open Agentic Web MVP Profile 0.3 skips the central registry and server-side agent host. You drop `agent-manifest.json` and a compiled `.network.json` onto static HTTPS hosting and the visitor's browser runs the agents.

Once you actually try to use that setup, though, two practical problems show up fast:
1. **Finding sites**: Without a registry, how do people or other agents find open agentic sites by category, capability, or peer policy?
2. **Checking trust before linking**: Before I paste a BYOK key into a page or add another site to `allowed_peers`, I want to know if it actually follows MVP Profile 0.3, sets a sane `peer_policy`, wires up grounded actions, and didn't accidentally commit an API key into its public JSON.

I built AgentBeacon to solve both, and made sure the app itself passes the same checks it runs on everyone else.

---

## What it does
AgentBeacon is a static client-side Open Agentic Website with four main parts:

1. **Discovery Directory**: Search and filter sites by keyword, category, `peer_policy.mode`, and minimum score. It ships with a live self-inspecting entry for AgentBeacon, several realistic domain examples (local food, hospitality, municipal permits, clinic scheduling), and one intentionally broken fixture so you can see failing spec codes caught right away.
2. **Live MVP Profile 0.3 Inspector**: Paste any public HTTPS agentic site URL (or hit **Self-Inspect This Site**) to fetch `agent-manifest.json` and its `.network.json` in the browser, run 14 spec and secret-leak checks (`S2`, `M1`-`M5`, `N3`-`N10`, `F1`), score it out of 100, and draw an SVG topology graph of its agents and grounded actions.
3. **Side-by-Side Comparison & `links.json` Export**: Pick any two sites to compare trust score, agent count, grounded actions, peer policy, and router config. Click **+ Link** on verified sites to build ready-to-paste `links.json`, `allowed_peers`, and HOCON `link_labels` snippets.
4. **4-Agent Browser Assistant**: Runs inside the page using the official browser runtime (`runtime/`) and a compiled `agentbeacon.network.json` from `agentbeacon.hocon`:
   - `beacon_concierge` (`front_man`) routes user requests to the right specialist
   - `directory_scout` runs grounded `website_search_directory` and `website_compare_sites`
   - `trust_auditor` runs grounded `website_inspect_site` and `website_generate_link_snippet`
   - `registry_curator` runs grounded `website_register_site` and `website_remove_site` (both marked `irreversible`, with read-only pre-checks, directory version checks via `expectedVersion`, and a confirmation dialog before any change happens)

---

## Reusable library (`lib/oaw-inspector.js`)
I pulled all the validation, secret scanning, graph extraction, and link-snippet code out into `lib/oaw-inspector.js`. It's a zero-dependency MIT ES module that works in both browsers and Node.js. Anyone building an Open Agentic Website, a browser extension, or a CI check can import `inspectBundle`, `inspectLiveUrl`, `scanForSecrets`, `buildAgentGraph`, and `generateLinkSnippet` directly.

---

## How I built it
- **Plain static web stack**: HTML5, CSS, and native ES modules with no build step or backend. Deploys straight to GitHub Pages, Cloudflare Pages, Netlify, or Vercel (`_headers` and `vercel.json` included).
- **Official runtime and compiler**: Uses `cognizant-ai-labs/agentic-web`'s reference browser runtime (`runtime/`) and compiled `agentbeacon.hocon` with `build_network.mjs` (zero warnings) to produce `agentbeacon.network.json`, `.well-known/nsdeploy*.json`, and `bridge/action-bridge.html`.
- **Mozilla Otari + BYOK**: Defaults to `https://api.otari.ai/api/v1` (`alibaba/qwen3.8-flash`) with standard BYOK support and no keys in the repo.
- **Single code path for UI and agents**: Every button and form calls the same `App.page` methods that `site-actions.js` exposes to the agents, so there's no drift between clicking the UI and asking the assistant.
- **Tested with the official checker**: Ran `conformance/check_site.mjs` in headless Chrome against the site and verified all Stage 1 MVP Profile 0.3 checks pass.

---

## Things that tripped me up
- **Browser CORS during live inspection**: Browsers block cross-origin `fetch()` calls if the remote site forgot CORS headers, and the browser hides the HTTP status when that happens. I had to write `lib/oaw-inspector.js` to separate likely CORS blocks from malformed JSON, while also keeping embedded snapshots in the seed directory so you can still test the full 14-rule audit offline.
- **Avoiding stale writes from agents**: Because both the user and `registry_curator` can register or remove sites, I added a `version` counter (`expectedVersion`) to the directory state, read-only pre-check functions (`checkRegisterSite`, `checkRemoveSite`), and a custom `<dialog>` confirmation prompt in `site.js` so an agent can't quietly overwrite something out from under you.

---

## What worked well
- **Live self-check on load**: When you open the page, AgentBeacon fetches its own `agent-manifest.json` and `agentbeacon.network.json` via `inspectLiveUrl("./")` and shows the live 100/100 score in the header.
- **Works before you enter a key**: You can browse, inspect, view graphs, compare sites, and copy `links.json` right away with no API key, then add an Otari or BYOK key when you want to test the 4-agent chat.
- **Standalone validator**: Keeping `lib/oaw-inspector.js` dependency-free makes it easy to drop into other projects or CI scripts.

---

## What I'd add next
- **Federated directory sync**: Let two AgentBeacon instances share verified entries over `nsdeploy-link/v1`.
- **Signed manifests**: Optional Web Crypto / DID signature checks on `agent-manifest.json` to verify publisher identity.
- **GitHub Action**: Wrap `lib/oaw-inspector.js` in a small Action so PRs on an Open Agentic Website get automatic spec and secret-leak checks.

---

## Built with
- Open Agentic Web (MVP Profile 0.3)
- Neuro SAN HOCON & official browser reference runtime
- Mozilla Otari LLM Router (BYOK)
- HTML5, CSS3, ES2022 Modules, SVG

---

## Mozilla Otari form fields (Devpost)
- **Otari Account Email**: *(fill in your Mozilla Otari email if you tested with an Otari key)*
- **Otari Feedback**: *Having one OpenAI-compatible endpoint for browser BYOK routing made hooking up the 4-agent network straightforward. A lightweight read-only CORS health/models endpoint and clearer browser-facing errors when a model ID isn't enabled would make debugging static sites faster.*

---

## Demo Video Script (under 2 minutes, target ~1:40)

> Reminder for Devpost: keep it under 2 minutes, show the live app in a browser, use your own voice (no AI voiceover), upload publicly to YouTube, and skip copyrighted music.

- **[0:00 - 0:18] Intro (Hero + Self-Audit Pill)**
  "Hey, I'm Jeremy Wheeler, and this is AgentBeacon for the Open Agentic Web Challenge. The Open Agentic Web lets any static site publish a multi-agent network with no central registry, which is great, except you still need a way to find sites and check if you can actually trust their manifest before linking to them or giving them an API key."

- **[0:18 - 0:45] Directory & Live Self-Check (Scroll Directory -> click 'Self-Inspect This Site')**
  "AgentBeacon handles both, and it's a conforming site itself. When the page loads, it fetches its own `agent-manifest.json` and `agentbeacon.network.json` and runs a live check, hitting 100 out of 100 on MVP Profile 0.3. You can filter the directory by category, peer policy, or score. Clicking inspect shows all 14 spec and secret-leak checks plus an SVG graph of the 4-agent network."

- **[0:45 - 1:10] Broken Site Check + Compare + `links.json` (Click 'Unverified Sandbox Demo', then Compare & Copy JSON)**
  "If I click the intentionally broken sandbox entry, it calls out the exact failing rules right away: HTTP instead of HTTPS, missing peer policy, and unresolved tool references. Below that, you can compare two sites side by side and click '+ Link' to generate `links.json` and `allowed_peers` snippets. The validator itself lives in `lib/oaw-inspector.js` as a zero-dependency MIT ES module anyone can reuse."

- **[1:10 - 1:35] 4-Agent Assistant & Confirmation Gate (Scroll to #assistant, run a query + register test)**
  "At the bottom is the 4-agent browser runtime using Mozilla Otari BYOK. `beacon_concierge` hands work off to `directory_scout`, `trust_auditor`, and `registry_curator`. If I ask it to register a new site, it checks the directory version and pops up a confirmation dialog before making any change."

- **[1:35 - 1:42] Wrap-up**
  "Everything is static, MIT-licensed, and live on GitHub Pages. Thanks for watching."
