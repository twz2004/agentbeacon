/*
 * oaw-inspector.js
 * Standalone MVP Profile 0.3 validator, secret scanner, graph builder, and links.json generator.
 * Zero dependencies, works in browser and Node. MIT licensed.
 */

export const SPEC_VERSION = "MVP Profile 0.3";

const SECRET_PATTERNS = [
  { name: "OpenAI / Stripe-style sk- key", re: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}\b/g },
  { name: "Anthropic sk-ant- key", re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g },
  { name: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { name: "GitHub token", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/g },
  { name: "AWS Access Key ID", re: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: "xAI API key", re: /\bxai-[A-Za-z0-9_-]{24,}\b/g },
  { name: "Bearer token literal", re: /Bearer\s+[A-Za-z0-9._-]{28,}/g },
];

/**
 * Scan raw text (manifest or network JSON/HOCON) for accidental API keys.
 * @param {string} text
 * @returns {{ clean: boolean, findings: Array<{ name: string, sample: string }> }}
 */
export function scanForSecrets(text) {
  const findings = [];
  const source = typeof text === "string" ? text : JSON.stringify(text ?? "");
  for (const rule of SECRET_PATTERNS) {
    rule.re.lastIndex = 0;
    const match = rule.re.exec(source);
    if (match) {
      const raw = match[0];
      const redacted = raw.length > 10 ? raw.slice(0, 6) + "..." + raw.slice(-4) : "***";
      findings.push({ name: rule.name, sample: redacted });
    }
  }
  return { clean: findings.length === 0, findings };
}

/**
 * Extract the agent array from a resolved Neuro SAN network JSON object.
 * @param {object} network
 * @returns {Array<object>}
 */
export function extractAgents(network) {
  if (!network || typeof network !== "object") return [];
  const raw = Array.isArray(network.tools)
    ? network.tools
    : Array.isArray(network.agents)
      ? network.agents
      : [];
  // Filter out compiled toolbox stubs for website_* actions so only real agents are counted
  return raw.filter((item) => item && !item.toolbox && !String(item.name || "").startsWith("website_"));
}

/**
 * Build a visual topology graph (nodes & edges) from a resolved network object.
 * @param {object} manifest
 * @param {object} network
 * @returns {{ nodes: Array<object>, edges: Array<object> }}
 */
export function buildAgentGraph(manifest, network) {
  const primaryNet = Array.isArray(manifest?.networks) ? manifest.networks[0] : null;
  const frontMan = primaryNet?.front_man || null;
  const agents = extractAgents(network);
  const agentNames = new Set(agents.map((a) => a?.name).filter(Boolean));
  const nodes = [];
  const edges = [];
  const seenToolNodes = new Set();

  for (const agent of agents) {
    if (!agent?.name) continue;
    nodes.push({
      id: agent.name,
      label: agent.name,
      kind: agent.name === frontMan ? "front" : "agent",
      description: agent.function?.description || "",
      toolCount: Array.isArray(agent.tools) ? agent.tools.length : 0,
    });
  }

  for (const agent of agents) {
    if (!agent?.name || !Array.isArray(agent.tools)) continue;
    for (const toolRef of agent.tools) {
      if (typeof toolRef !== "string") continue;
      if (agentNames.has(toolRef)) {
        edges.push({ from: agent.name, to: toolRef, kind: "delegate" });
      } else if (toolRef.startsWith("website_")) {
        if (!seenToolNodes.has(toolRef)) {
          seenToolNodes.add(toolRef);
          nodes.push({
            id: toolRef,
            label: toolRef.replace(/^website_/, ""),
            kind: "action",
            description: "Grounded website action",
          });
        }
        edges.push({ from: agent.name, to: toolRef, kind: "action" });
      } else if (/^https?:\/\//i.test(toolRef)) {
        const peerId = "peer:" + toolRef;
        if (!seenToolNodes.has(peerId)) {
          seenToolNodes.add(peerId);
          const label = network?.link_labels?.[toolRef] || toolRef.split("/").pop() || toolRef;
          nodes.push({
            id: peerId,
            label,
            kind: "peer",
            description: toolRef,
          });
        }
        edges.push({ from: agent.name, to: peerId, kind: "peer" });
      }
    }
  }

  return { nodes, edges };
}

/**
 * Inspect an agent-manifest.json + resolved network JSON bundle against MVP Profile 0.3.
 * @param {object} manifest
 * @param {object} network
 * @param {{ siteUrl?: string, corsManifest?: boolean | null, corsNetwork?: boolean | null }} [options]
 */
export function inspectBundle(manifest, network, options = {}) {
  const checks = [];
  const add = (code, id, title, passed, detail, weight = 8, severity = "required") => {
    checks.push({ code, id, title, passed: Boolean(passed), detail, weight, severity });
  };

  // S2: HTTPS
  const siteUrl = options.siteUrl || "";
  const isHttps = !siteUrl || /^https:\/\//i.test(siteUrl) || /^http:\/\/(127\.0\.0\.1|localhost)/i.test(siteUrl);
  add(
    "S2",
    "site.https",
    "HTTPS transport",
    isHttps,
    siteUrl ? (isHttps ? "Valid HTTPS (or local dev) origin." : "Public agentic sites must use HTTPS.") : "Checked from offline snapshot.",
    6
  );

  // M1: Manifest object
  const validManifest = Boolean(manifest && typeof manifest === "object" && !Array.isArray(manifest));
  add("M1", "manifest.read", "Valid agent-manifest.json object", validManifest, validManifest ? "Parsed JSON object." : "Manifest is missing or not a JSON object.", 8);

  // M2: CORS (if live-checked)
  if (options.corsManifest !== undefined && options.corsManifest !== null) {
    add(
      "M2",
      "manifest.cors",
      "Cross-origin readable (CORS)",
      options.corsManifest,
      options.corsManifest ? "Manifest reachable cross-origin." : "Missing Access-Control-Allow-Origin header.",
      8
    );
  } else {
    const staticCors = manifest?.deployment?.direct_mcp_requires_cors !== false;
    add("M2", "manifest.cors", "CORS-ready static publication", staticCors, "Static deployment declares cross-origin access (verify live headers on host).", 6, "advisory");
  }

  // M3: Networks array with name, front_man, hocon
  const nets = Array.isArray(manifest?.networks) ? manifest.networks : [];
  const primaryNet = nets[0] || null;
  const m3Pass = nets.length > 0 && nets.every((n) => n && typeof n.name === "string" && typeof n.front_man === "string" && typeof n.hocon === "string");
  add(
    "M3",
    "manifest.networks",
    "Networks list name, front_man, and hocon",
    m3Pass,
    m3Pass ? `${nets.length} network(s) declared (front_man: ${primaryNet.front_man}).` : "Manifest must declare networks[] with name, front_man, and hocon.",
    10
  );

  // M4: LLM router / BYOK
  const router = manifest?.llm_router;
  const m4Pass = Boolean(router && (typeof router.base_url === "string" || typeof router.byok_router === "string"));
  add(
    "M4",
    "manifest.router",
    "Default or BYOK LLM router declared",
    m4Pass,
    m4Pass ? `Router: ${router.byok_router || router.base_url}` : "Manifest should declare llm_router.base_url or byok_router.",
    8
  );

  // M5: Peer policy
  const peerPolicy = manifest?.peer_policy;
  const validModes = new Set(["closed", "open", "allowlist", "deny_all", "allow_listed"]);
  const m5Pass = Boolean(peerPolicy && typeof peerPolicy === "object" && typeof peerPolicy.mode === "string" && validModes.has(peerPolicy.mode));
  add(
    "M5",
    "manifest.peer_policy",
    "Explicit peer policy",
    m5Pass,
    m5Pass ? `mode="${peerPolicy.mode}" (${Array.isArray(manifest?.allowed_peers) ? manifest.allowed_peers.length : 0} allowed peer(s)).` : "Manifest must declare a valid peer_policy object.",
    8
  );

  // N3: Network object
  const validNet = Boolean(network && typeof network === "object" && !Array.isArray(network));
  add("N3", "network.parse", "Valid resolved network JSON", validNet, validNet ? "Parsed resolved network artifact." : "Network artifact missing or invalid.", 8);

  // N4: Data-only resolved (no raw include/substitution markers)
  const netStr = validNet ? JSON.stringify(network) : "";
  const hasUnresolved = /\$\{[^}]+\}|\binclude\s+"/.test(netStr);
  add(
    "N4",
    "network.data_only",
    "Resolved data-only network",
    validNet && !hasUnresolved,
    validNet && !hasUnresolved ? "No unresolved substitutions or includes." : "Found unresolved substitutions or include directives.",
    8
  );

  // N5: Unique agents
  const agents = extractAgents(network);
  const names = agents.map((a) => a?.name).filter(Boolean);
  const uniqueNames = new Set(names);
  const n5Pass = agents.length > 0 && uniqueNames.size === names.length;
  add(
    "N5",
    "network.agents",
    "One or more uniquely named agents",
    n5Pass,
    n5Pass ? `${agents.length} agent(s): ${names.join(", ")}` : "Network must define at least one agent with unique names.",
    8
  );

  // N6: front_man exists in network
  const n6Pass = Boolean(primaryNet?.front_man && uniqueNames.has(primaryNet.front_man));
  add(
    "N6",
    "network.front_agent",
    "Manifest front_man matches network agent",
    n6Pass,
    n6Pass ? `front_man "${primaryNet.front_man}" found in network.` : "Manifest front_man is not present in network tools.",
    8
  );

  // N7: Instructions present
  const withInstructions = agents.filter((a) => typeof a?.instructions === "string" && a.instructions.trim().length > 10);
  const n7Pass = withInstructions.length > 0;
  add(
    "N7",
    "network.model",
    "Agents define instructions",
    n7Pass,
    n7Pass ? `${withInstructions.length}/${agents.length} agent(s) have grounded instructions.` : "At least one agent must define instructions.",
    6
  );

  // N8: Tool references resolve
  const declaredSiteTools = new Set((manifest?.actions?.agentTools || []).map((t) => `website_${t}`));
  const unresolvedRefs = [];
  for (const agent of agents) {
    for (const ref of agent?.tools || []) {
      if (typeof ref !== "string") continue;
      const isAgent = uniqueNames.has(ref);
      const isSiteTool = declaredSiteTools.has(ref);
      const isUrl = /^https?:\/\//i.test(ref);
      const isBuiltIn = ref === "render_cruse";
      if (!isAgent && !isSiteTool && !isUrl && !isBuiltIn) {
        unresolvedRefs.push(`${agent.name} -> ${ref}`);
      }
    }
  }
  add(
    "N8",
    "network.references",
    "All agent tool references resolve",
    unresolvedRefs.length === 0,
    unresolvedRefs.length === 0 ? "Every listed tool maps to an agent, declared website action, or peer URL." : `Unresolved: ${unresolvedRefs.join(", ")}`,
    8
  );

  // N10: Grounded capability
  const groundedCount = (manifest?.actions?.agentTools || []).length + (manifest?.agent_mcp?.available ? 1 : 0);
  const n10Pass = groundedCount > 0;
  add(
    "N10",
    "network.grounded",
    "Grounded website or MCP capability",
    n10Pass,
    n10Pass ? `${manifest?.actions?.agentTools?.length || 0} grounded site action(s) declared.` : "Site declares no grounded actions or MCP tools.",
    8
  );

  // F1: Secret hygiene
  const secretScan = scanForSecrets(JSON.stringify(manifest || {}) + "\n" + netStr);
  add(
    "F1",
    "files.secrets",
    "Zero API keys leaked in public files",
    secretScan.clean,
    secretScan.clean ? "No API keys or bearer tokens detected." : `Leaked pattern(s): ${secretScan.findings.map((f) => f.name).join(", ")}`,
    10
  );

  const totalWeight = checks.reduce((sum, c) => sum + c.weight, 0);
  const earnedWeight = checks.reduce((sum, c) => sum + (c.passed ? c.weight : 0), 0);
  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;
  const passedCount = checks.filter((c) => c.passed).length;

  let grade = "F";
  if (score >= 97 && secretScan.clean) grade = "A+";
  else if (score >= 90 && secretScan.clean) grade = "A";
  else if (score >= 80) grade = "B";
  else if (score >= 65) grade = "C";

  const graph = buildAgentGraph(manifest, network);

  return {
    specVersion: SPEC_VERSION,
    score,
    grade,
    passedCount,
    totalChecks: checks.length,
    conforms: score >= 90 && secretScan.clean && m1Safe(checks),
    checks,
    graph,
    securityPosture: {
      peerPolicyMode: peerPolicy?.mode || "missing",
      allowedPeersCount: Array.isArray(manifest?.allowed_peers) ? manifest.allowed_peers.length : 0,
      directByok: Boolean(manifest?.deployment?.direct_byok),
      selfContainedRuntime: Boolean(manifest?.deployment?.self_contained_runtime),
      secretsClean: secretScan.clean,
    },
    metrics: {
      agentCount: agents.length,
      actionCount: manifest?.actions?.agentTools?.length || 0,
      networkName: primaryNet?.name || "unknown",
      frontMan: primaryNet?.front_man || "unknown",
      routerUrl: router?.byok_router || router?.base_url || "none",
      modelName: network?.llm_config?.model_name || "default",
    },
  };
}

function m1Safe(checks) {
  const critical = new Set(["M1", "M3", "N3", "N5", "N6", "F1"]);
  return checks.every((c) => !critical.has(c.code) || c.passed);
}

/**
 * Fetch and inspect a live Open Agentic Website URL in the browser.
 * @param {string} siteUrl
 * @param {typeof fetch} [fetchImpl]
 */
export async function inspectLiveUrl(siteUrl, fetchImpl = globalThis.fetch) {
  const normalized = siteUrl.trim().replace(/\/+$/, "") + "/";
  const manifestUrl = new URL("agent-manifest.json", normalized).href;

  let manifestRes;
  try {
    manifestRes = await fetchImpl(manifestUrl, { mode: "cors" });
  } catch (err) {
    return {
      ok: false,
      error: `Could not fetch ${manifestUrl} (CORS blocked or unreachable): ${err.message}`,
      manifestUrl,
    };
  }

  if (!manifestRes.ok) {
    return {
      ok: false,
      error: `Manifest request returned HTTP ${manifestRes.status} at ${manifestUrl}`,
      manifestUrl,
    };
  }

  let manifest;
  try {
    manifest = await manifestRes.json();
  } catch {
    return { ok: false, error: `${manifestUrl} is not valid JSON.`, manifestUrl };
  }

  const primaryNet = Array.isArray(manifest.networks) ? manifest.networks[0] : null;
  const hoconPath = primaryNet?.hocon || "";
  let network = null;
  let networkUrl = null;
  let corsNetwork = null;

  if (hoconPath) {
    networkUrl = new URL(hoconPath, manifestUrl).href;
    try {
      const netRes = await fetchImpl(networkUrl, { mode: "cors" });
      if (netRes.ok) {
        corsNetwork = true;
        network = await netRes.json();
      } else {
        corsNetwork = false;
      }
    } catch {
      corsNetwork = false;
    }
  }

  const report = inspectBundle(manifest, network, {
    siteUrl: normalized,
    corsManifest: true,
    corsNetwork,
  });

  return {
    ok: true,
    manifestUrl,
    networkUrl,
    manifest,
    network,
    report,
  };
}

/**
 * Generate portable links.json, allowed_peers, and HOCON link_labels snippets
 * for one or more verified agentic websites.
 * @param {Array<{ name: string, url: string, networkName: string }>} sites
 * @param {string} [callerNetworkName]
 */
export function generateLinkSnippet(sites, callerNetworkName = "my_agent_network") {
  const allowedPeers = [];
  const linkLabels = {};
  const networkLinks = {};

  for (const site of sites) {
    if (!site?.url || !site?.networkName) continue;
    try {
      const parsed = new URL(site.url);
      if (!allowedPeers.includes(parsed.origin)) {
        allowedPeers.push(parsed.origin);
      }
      const base = site.url.replace(/\/+$/, "");
      const peerUrl = `${base}/${site.networkName}`;
      linkLabels[peerUrl] = site.name;
      networkLinks[site.networkName] = peerUrl;
    } catch {
      // Skip malformed URLs
    }
  }

  return {
    allowed_peers: allowedPeers,
    links_json: {
      version: 1,
      networks: {
        [callerNetworkName]: networkLinks,
      },
    },
    hocon_link_labels: linkLabels,
  };
}
