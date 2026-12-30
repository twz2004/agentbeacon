import { DIRECTORY_SEED } from "./data/directory-seed.js";
import {
  inspectBundle,
  inspectLiveUrl,
  generateLinkSnippet as buildLinkSnippet,
} from "./lib/oaw-inspector.js";

const STORAGE_KEY = "agentbeacon_directory_v1";

function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "site-" + Date.now();
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export class AgentBeaconPage {
  constructor() {
    this.version = 1;
    this.sites = [];
    this.reports = new Map();
    this.selectedSiteId = "agentbeacon-self";
    this.compareLeftId = "little-oven-pizza";
    this.compareRightId = "tidewhistle-guesthouse";
    this.snippetSiteIds = ["little-oven-pizza", "tidewhistle-guesthouse"];
    this.filters = {
      query: "",
      category: "All",
      minTrustScore: 0,
      peerPolicy: "all",
    };
    this.liveInspection = null;
  }

  async init() {
    this.loadSites();
    await this.hydrateSelfSite();
    this.computeAllReports();
    this.bindEvents();
    this.renderAll();
  }

  loadSites() {
    let saved = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.sites) && parsed.sites.length > 0) {
          saved = parsed;
        }
      }
    } catch {
      saved = null;
    }

    if (saved) {
      this.sites = saved.sites;
      this.version = Number.isInteger(saved.version) ? saved.version : 1;
    } else {
      this.sites = structuredClone(DIRECTORY_SEED);
      this.version = 1;
    }
  }

  persistSites() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ version: this.version, sites: this.sites })
      );
    } catch {
      // Ignore storage quota errors in restricted browsers
    }
  }

  async hydrateSelfSite() {
    const selfEntry = this.sites.find((s) => s.id === "agentbeacon-self");
    if (!selfEntry) return;
    try {
      const base = new URL("./", document.URL).href;
      const live = await inspectLiveUrl(base);
      if (live.ok) {
        selfEntry.manifest = live.manifest;
        selfEntry.network = live.network;
        selfEntry.url = base;
        selfEntry.displayUrl = base;
        this.reports.set(selfEntry.id, live.report);
      }
    } catch (err) {
      console.warn("Self-inspection fallback:", err);
    }
  }

  computeAllReports() {
    for (const site of this.sites) {
      if (site.id === "agentbeacon-self" && this.reports.has(site.id)) {
        continue;
      }
      if (site.manifest && site.network) {
        const report = inspectBundle(site.manifest, site.network, {
          siteUrl: site.displayUrl || site.url,
        });
        this.reports.set(site.id, report);
      } else {
        const report = inspectBundle(site.manifest || null, site.network || null, {
          siteUrl: site.displayUrl || site.url,
        });
        this.reports.set(site.id, report);
      }
    }
  }

  findSite(idOrName) {
    if (!idOrName) return null;
    const needle = String(idOrName).trim().toLowerCase();
    return (
      this.sites.find((s) => s.id.toLowerCase() === needle) ||
      this.sites.find((s) => s.name.toLowerCase() === needle) ||
      this.sites.find((s) => s.name.toLowerCase().includes(needle)) ||
      null
    );
  }

  summarizeSite(site) {
    const report = this.reports.get(site.id);
    return {
      id: site.id,
      name: site.name,
      url: site.displayUrl || site.url,
      category: site.category,
      summary: site.summary,
      maintainer: site.maintainer || "Community",
      tags: site.tags || [],
      trustScore: report ? report.score : 0,
      grade: report ? report.grade : "F",
      conforms: report ? report.conforms : false,
      peerPolicyMode: report ? report.securityPosture.peerPolicyMode : "missing",
      agentCount: report ? report.metrics.agentCount : 0,
      actionCount: report ? report.metrics.actionCount : 0,
      networkName: report ? report.metrics.networkName : "unknown",
      routerUrl: report ? report.metrics.routerUrl : "none",
    };
  }

  // Grounded page methods shared by UI handlers and agent actions

  getDirectoryState() {
    const categories = Array.from(new Set(this.sites.map((s) => s.category))).sort();
    const summaries = this.sites.map((s) => this.summarizeSite(s));
    const conformingCount = summaries.filter((s) => s.conforms).length;
    const avgTrustScore = summaries.length
      ? Math.round(summaries.reduce((acc, s) => acc + s.trustScore, 0) / summaries.length)
      : 0;
    return {
      ok: true,
      version: this.version,
      totalSites: this.sites.length,
      conformingCount,
      avgTrustScore,
      categories,
      selectedSiteId: this.selectedSiteId,
      comparePair: { leftId: this.compareLeftId, rightId: this.compareRightId },
      sites: summaries,
    };
  }

  searchDirectory({ query = "", category = "All", minTrustScore = 0, peerPolicy = "all" } = {}) {
    this.filters = {
      query: String(query || "").trim(),
      category: String(category || "All"),
      minTrustScore: Number.isFinite(Number(minTrustScore)) ? Number(minTrustScore) : 0,
      peerPolicy: String(peerPolicy || "all"),
    };

    const q = this.filters.query.toLowerCase();
    const matches = this.sites
      .map((s) => this.summarizeSite(s))
      .filter((item) => {
        if (this.filters.category !== "All" && item.category.toLowerCase() !== this.filters.category.toLowerCase()) {
          return false;
        }
        if (item.trustScore < this.filters.minTrustScore) {
          return false;
        }
        if (this.filters.peerPolicy !== "all" && item.peerPolicyMode !== this.filters.peerPolicy) {
          return false;
        }
        if (q) {
          const hay = [item.name, item.id, item.category, item.summary, ...(item.tags || [])].join(" ").toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.trustScore - a.trustScore);

    this.syncFilterControls();
    this.renderDirectory();

    return {
      ok: true,
      version: this.version,
      filters: this.filters,
      matchCount: matches.length,
      matches,
    };
  }

  async inspectSite({ siteId, liveUrl } = {}) {
    if (liveUrl && String(liveUrl).trim()) {
      const target = String(liveUrl).trim();
      const result = await inspectLiveUrl(target);
      if (!result.ok) {
        this.liveInspection = { ok: false, url: target, error: result.error };
        this.renderInspector();
        return { ok: false, reason: result.error };
      }
      this.liveInspection = {
        ok: true,
        name: result.manifest?.brand || target,
        url: target,
        manifestUrl: result.manifestUrl,
        networkUrl: result.networkUrl,
        report: result.report,
      };
      this.renderInspector();
      return {
        ok: true,
        mode: "live",
        url: target,
        manifestUrl: result.manifestUrl,
        score: result.report.score,
        grade: result.report.grade,
        conforms: result.report.conforms,
        passedCount: result.report.passedCount,
        totalChecks: result.report.totalChecks,
        securityPosture: result.report.securityPosture,
        metrics: result.report.metrics,
        checks: result.report.checks.map((c) => ({
          code: c.code,
          title: c.title,
          passed: c.passed,
          detail: c.detail,
        })),
      };
    }

    const site = this.findSite(siteId || this.selectedSiteId);
    if (!site) {
      return { ok: false, reason: `No directory site found matching "${siteId}".` };
    }
    this.liveInspection = null;
    this.selectedSiteId = site.id;
    const report = this.reports.get(site.id);
    this.renderDirectory();
    this.renderInspector();

    return {
      ok: true,
      mode: site.isSelf ? "self-live" : "directory-snapshot",
      siteId: site.id,
      name: site.name,
      url: site.displayUrl || site.url,
      score: report.score,
      grade: report.grade,
      conforms: report.conforms,
      passedCount: report.passedCount,
      totalChecks: report.totalChecks,
      securityPosture: report.securityPosture,
      metrics: report.metrics,
      checks: report.checks.map((c) => ({
        code: c.code,
        title: c.title,
        passed: c.passed,
        detail: c.detail,
      })),
    };
  }

  compareSites({ leftId, rightId } = {}) {
    const left = this.findSite(leftId);
    const right = this.findSite(rightId);
    if (!left) return { ok: false, reason: `Could not find first site "${leftId}".` };
    if (!right) return { ok: false, reason: `Could not find second site "${rightId}".` };

    this.compareLeftId = left.id;
    this.compareRightId = right.id;
    this.renderCompare();

    return {
      ok: true,
      left: this.summarizeSite(left),
      right: this.summarizeSite(right),
    };
  }

  generateLinkSnippet({ siteIds, callerNetworkName = "my_agent_network" } = {}) {
    const ids = Array.isArray(siteIds) && siteIds.length ? siteIds : this.snippetSiteIds;
    const resolved = [];
    for (const id of ids) {
      const site = this.findSite(id);
      if (site) {
        const rep = this.reports.get(site.id);
        resolved.push({
          id: site.id,
          name: site.name,
          url: site.displayUrl || site.url,
          networkName: rep?.metrics?.networkName || slugify(site.name).replace(/-/g, "_"),
        });
      }
    }
    if (resolved.length === 0) {
      return { ok: false, reason: "Select at least one valid directory site to generate a link snippet." };
    }
    this.snippetSiteIds = resolved.map((r) => r.id);
    const snippet = buildLinkSnippet(resolved, callerNetworkName || "my_agent_network");
    this.renderSnippet(snippet);
    this.renderDirectory();
    return {
      ok: true,
      includedSites: resolved.map((r) => r.name),
      snippet,
    };
  }

  checkRegisterSite(args = {}) {
    const name = String(args.name || "").trim();
    const url = String(args.url || "").trim();
    const category = String(args.category || "").trim();
    const summary = String(args.summary || "").trim();
    const expectedVersion = Number(args.expectedVersion);

    if (Number.isInteger(expectedVersion) && expectedVersion !== this.version) {
      return {
        ok: false,
        reason: `Directory version changed (expected ${expectedVersion}, current is ${this.version}). Refresh directory state and try again.`,
      };
    }
    if (name.length < 2 || name.length > 80) {
      return { ok: false, reason: "Site name must be between 2 and 80 characters." };
    }
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return { ok: false, reason: "URL must be a valid https:// address." };
    }
    if (parsed.protocol !== "https:") {
      return { ok: false, reason: "Registered Open Agentic Web sites must use https://." };
    }
    if (category.length < 2) {
      return { ok: false, reason: "Please provide a category for the site." };
    }
    if (summary.length < 8) {
      return { ok: false, reason: "Please provide a short summary (at least 8 characters)." };
    }
    const id = slugify(name);
    if (this.sites.some((s) => s.id === id || (s.displayUrl || s.url).toLowerCase() === url.toLowerCase())) {
      return { ok: false, reason: `A site with name "${name}" or URL "${url}" is already registered.` };
    }

    return {
      ok: true,
      clean: { id, name, url, category, summary },
    };
  }

  registerSite(args = {}) {
    const check = this.checkRegisterSite(args);
    if (!check.ok) return { ok: false, reason: check.reason };

    const { id, name, url, category, summary } = check.clean;
    const netName = id.replace(/-/g, "_");
    const newSite = {
      id,
      name,
      url,
      displayUrl: url,
      category,
      summary,
      maintainer: "Community Submission",
      verified: true,
      tags: ["community", slugify(category)],
      manifest: {
        brand: `${name} Assistant`,
        networks: [
          {
            name: netName,
            front_man: `${netName}_assistant`,
            hocon: `./${netName}.network.json`,
            description: summary,
          },
        ],
        llm_router: {
          base_url: "https://api.otari.ai/api/v1",
          mock: false,
          byok_router: "https://api.otari.ai/api/v1",
        },
        allowed_peers: [],
        peer_policy: {
          mode: "closed",
          deny_origins: [],
          note: "Community-registered Open Agentic Website.",
        },
        deployment: {
          mode: "static",
          self_contained_runtime: true,
          direct_byok: true,
          direct_mcp_requires_cors: true,
        },
        actions: {
          version: 1,
          module: "./site-actions.js",
          bridge: "./bridge/action-bridge.html",
          agentTools: ["get_site_state"],
        },
      },
      network: {
        llm_config: { model_name: "alibaba/qwen3.8-flash" },
        tools: [
          {
            name: `${netName}_assistant`,
            function: { description: summary },
            instructions: "Answer strictly from grounded website_get_site_state tool results.",
            tools: ["website_get_site_state"],
          },
        ],
      },
    };

    this.sites.unshift(newSite);
    this.version += 1;
    this.computeAllReports();
    this.persistSites();
    this.selectedSiteId = newSite.id;
    this.liveInspection = null;
    this.renderAll();

    return {
      ok: true,
      version: this.version,
      registered: this.summarizeSite(newSite),
    };
  }

  checkRemoveSite(args = {}) {
    const siteId = String(args.siteId || "").trim();
    const expectedVersion = Number(args.expectedVersion);

    if (Number.isInteger(expectedVersion) && expectedVersion !== this.version) {
      return {
        ok: false,
        reason: `Directory version changed (expected ${expectedVersion}, current is ${this.version}). Refresh directory state first.`,
      };
    }
    const site = this.findSite(siteId);
    if (!site) {
      return { ok: false, reason: `No site found with ID "${siteId}".` };
    }
    if (site.id === "agentbeacon-self") {
      return { ok: false, reason: "AgentBeacon's own self-audit entry cannot be removed." };
    }
    return { ok: true, site };
  }

  removeSite(args = {}) {
    const check = this.checkRemoveSite(args);
    if (!check.ok) return { ok: false, reason: check.reason };

    this.sites = this.sites.filter((s) => s.id !== check.site.id);
    this.reports.delete(check.site.id);
    this.version += 1;
    this.persistSites();
    if (this.selectedSiteId === check.site.id) {
      this.selectedSiteId = "agentbeacon-self";
    }
    this.renderAll();

    return {
      ok: true,
      version: this.version,
      removedId: check.site.id,
      removedName: check.site.name,
    };
  }

  // UI rendering and event handlers

  bindEvents() {
    const searchEl = document.querySelector("#filter-search");
    const catEl = document.querySelector("#filter-category");
    const policyEl = document.querySelector("#filter-policy");
    const scoreEl = document.querySelector("#filter-score");

    const triggerSearch = () => {
      this.searchDirectory({
        query: searchEl?.value || "",
        category: catEl?.value || "All",
        peerPolicy: policyEl?.value || "all",
        minTrustScore: Number(scoreEl?.value || 0),
      });
    };

    searchEl?.addEventListener("input", triggerSearch);
    catEl?.addEventListener("change", triggerSearch);
    policyEl?.addEventListener("change", triggerSearch);
    scoreEl?.addEventListener("input", () => {
      const lbl = document.querySelector("#filter-score-val");
      if (lbl) lbl.textContent = `${scoreEl.value}+`;
      triggerSearch();
    });

    document.querySelector("#btn-self-inspect")?.addEventListener("click", () => {
      this.inspectSite({ siteId: "agentbeacon-self" });
      document.querySelector("#inspector-section")?.scrollIntoView({ behavior: "smooth" });
    });

    document.querySelector("#btn-jump-assistant")?.addEventListener("click", () => {
      document.querySelector("#assistant")?.scrollIntoView({ behavior: "smooth" });
    });

    document.querySelector("#live-inspect-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.querySelector("#live-url-input");
      const btn = document.querySelector("#btn-run-live-inspect");
      if (!input?.value.trim()) return;
      if (btn) btn.textContent = "Inspecting...";
      await this.inspectSite({ liveUrl: input.value.trim() });
      if (btn) btn.textContent = "Inspect Live URL";
    });

    document.querySelector("#btn-inspect-this-origin")?.addEventListener("click", async () => {
      const input = document.querySelector("#live-url-input");
      const originUrl = new URL("./", document.URL).href;
      if (input) input.value = originUrl;
      await this.inspectSite({ liveUrl: originUrl });
    });

    document.querySelector("#compare-left")?.addEventListener("change", (e) => {
      this.compareSites({ leftId: e.target.value, rightId: this.compareRightId });
    });
    document.querySelector("#compare-right")?.addEventListener("change", (e) => {
      this.compareSites({ leftId: this.compareLeftId, rightId: e.target.value });
    });

    document.querySelector("#btn-copy-snippet")?.addEventListener("click", async () => {
      const pre = document.querySelector("#snippet-output");
      const btn = document.querySelector("#btn-copy-snippet");
      if (!pre) return;
      try {
        await navigator.clipboard.writeText(pre.textContent || "");
        if (btn) {
          btn.textContent = "Copied!";
          setTimeout(() => { btn.textContent = "Copy JSON"; }, 1600);
        }
      } catch {
        // Fallback ignored
      }
    });

    document.querySelector("#register-site-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const feedback = document.querySelector("#register-feedback");
      const res = this.registerSite({
        name: form.siteName.value,
        url: form.siteUrl.value,
        category: form.siteCategory.value,
        summary: form.siteSummary.value,
        expectedVersion: this.version,
      });
      if (feedback) {
        feedback.hidden = false;
        if (res.ok) {
          feedback.className = "form-feedback ok";
          feedback.textContent = `Registered "${res.registered.name}" (Trust Score ${res.registered.trustScore}/100 · ${res.registered.grade}).`;
          form.reset();
        } else {
          feedback.className = "form-feedback err";
          feedback.textContent = res.reason;
        }
      }
    });

    document.querySelector("#btn-reset-directory")?.addEventListener("click", async () => {
      localStorage.removeItem(STORAGE_KEY);
      this.sites = structuredClone(DIRECTORY_SEED);
      this.version = 1;
      this.reports.clear();
      await this.hydrateSelfSite();
      this.computeAllReports();
      this.selectedSiteId = "agentbeacon-self";
      this.liveInspection = null;
      this.renderAll();
    });
  }

  syncFilterControls() {
    const searchEl = document.querySelector("#filter-search");
    const catEl = document.querySelector("#filter-category");
    const policyEl = document.querySelector("#filter-policy");
    const scoreEl = document.querySelector("#filter-score");
    const scoreVal = document.querySelector("#filter-score-val");
    if (searchEl && searchEl.value !== this.filters.query) searchEl.value = this.filters.query;
    if (catEl && catEl.value !== this.filters.category) catEl.value = this.filters.category;
    if (policyEl && policyEl.value !== this.filters.peerPolicy) policyEl.value = this.filters.peerPolicy;
    if (scoreEl) scoreEl.value = String(this.filters.minTrustScore);
    if (scoreVal) scoreVal.textContent = `${this.filters.minTrustScore}+`;
  }

  renderAll() {
    this.renderKpis();
    this.renderDirectory();
    this.renderInspector();
    this.renderCompare();
    this.generateLinkSnippet({ siteIds: this.snippetSiteIds });
  }

  renderKpis() {
    const state = this.getDirectoryState();
    const selfReport = this.reports.get("agentbeacon-self");
    const totalActions = state.sites.reduce((sum, s) => sum + s.actionCount, 0);

    const set = (id, val) => {
      const el = document.querySelector(id);
      if (el) el.textContent = String(val);
    };

    set("#kpi-verified", `${state.conformingCount} / ${state.totalSites}`);
    set("#kpi-avg-score", `${state.avgTrustScore}/100`);
    set("#kpi-actions", totalActions);
    set("#kpi-version", `v${state.version}`);

    const badge = document.querySelector("#self-audit-pill");
    if (badge && selfReport) {
      badge.textContent = `MVP Profile 0.3 · Self-Audit: ${selfReport.score}/100 (${selfReport.grade})`;
    }
  }

  renderDirectory() {
    const grid = document.querySelector("#directory-grid");
    const countEl = document.querySelector("#directory-count");
    if (!grid) return;

    const q = this.filters.query.toLowerCase();
    const items = this.sites
      .map((s) => this.summarizeSite(s))
      .filter((item) => {
        if (this.filters.category !== "All" && item.category.toLowerCase() !== this.filters.category.toLowerCase()) return false;
        if (item.trustScore < this.filters.minTrustScore) return false;
        if (this.filters.peerPolicy !== "all" && item.peerPolicyMode !== this.filters.peerPolicy) return false;
        if (q) {
          const hay = [item.name, item.id, item.category, item.summary, ...(item.tags || [])].join(" ").toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.trustScore - a.trustScore);

    if (countEl) {
      countEl.textContent = `Showing ${items.length} of ${this.sites.length} agentic websites`;
    }

    if (items.length === 0) {
      grid.innerHTML = '<div class="empty-state">No agentic websites match your current filters. Try lowering the minimum trust score or clearing the search box.</div>';
      return;
    }

    grid.innerHTML = items.map((item) => {
      const isSelected = !this.liveInspection && this.selectedSiteId === item.id;
      const inSnippet = this.snippetSiteIds.includes(item.id);
      const gradeClass = item.grade.startsWith("A") ? "grade-a" : item.grade === "B" ? "grade-b" : "grade-f";
      return `
        <article class="site-card ${isSelected ? "selected" : ""}" data-site-id="${escapeHtml(item.id)}">
          <div class="site-card-top">
            <div>
              <span class="cat-pill">${escapeHtml(item.category)}</span>
              <h3>${escapeHtml(item.name)}</h3>
            </div>
            <div class="grade-badge ${gradeClass}" title="MVP Profile 0.3 Trust Score">
              <span class="grade-letter">${escapeHtml(item.grade)}</span>
              <span class="grade-num">${item.trustScore}</span>
            </div>
          </div>
          <p class="site-summary">${escapeHtml(item.summary)}</p>
          <div class="site-meta-row">
            <span class="meta-chip">${item.agentCount} agent${item.agentCount === 1 ? "" : "s"}</span>
            <span class="meta-chip">${item.actionCount} grounded action${item.actionCount === 1 ? "" : "s"}</span>
            <span class="meta-chip">policy: ${escapeHtml(item.peerPolicyMode)}</span>
          </div>
          <div class="site-card-actions">
            <button type="button" class="btn btn-sm btn-primary" data-action="inspect" data-id="${escapeHtml(item.id)}">Inspect</button>
            <button type="button" class="btn btn-sm btn-ghost" data-action="compare" data-id="${escapeHtml(item.id)}">Compare</button>
            <button type="button" class="btn btn-sm ${inSnippet ? "btn-teal" : "btn-ghost"}" data-action="toggle-link" data-id="${escapeHtml(item.id)}">${inSnippet ? "Linked ✓" : "+ Link"}</button>
          </div>
        </article>
      `;
    }).join("");

    grid.querySelectorAll("button[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.action;
        const id = btn.dataset.id;
        if (action === "inspect") {
          this.inspectSite({ siteId: id });
          document.querySelector("#inspector-section")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        } else if (action === "compare") {
          this.compareSites({ leftId: id, rightId: this.compareRightId === id ? this.compareLeftId : this.compareRightId });
          document.querySelector("#compare-section")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        } else if (action === "toggle-link") {
          const exists = this.snippetSiteIds.includes(id);
          const next = exists
            ? this.snippetSiteIds.filter((x) => x !== id)
            : [...this.snippetSiteIds, id];
          if (next.length > 0) {
            this.generateLinkSnippet({ siteIds: next });
          }
        }
      });
    });
  }

  renderInspector() {
    const host = document.querySelector("#inspector-body");
    if (!host) return;

    let title = "";
    let url = "";
    let report = null;
    let error = null;

    if (this.liveInspection) {
      if (!this.liveInspection.ok) {
        error = this.liveInspection.error;
        url = this.liveInspection.url;
      } else {
        title = this.liveInspection.name;
        url = this.liveInspection.url;
        report = this.liveInspection.report;
      }
    } else {
      const site = this.findSite(this.selectedSiteId) || this.sites[0];
      if (site) {
        title = site.name;
        url = site.displayUrl || site.url;
        report = this.reports.get(site.id);
      }
    }

    if (error) {
      host.innerHTML = `
        <div class="inspector-error">
          <strong>Live fetch failed for ${escapeHtml(url)}</strong>
          <p>${escapeHtml(error)}</p>
          <p class="muted">Tip: To allow browser-based inspection and cross-site agent linking, the target host must serve <code>Access-Control-Allow-Origin: *</code> on <code>agent-manifest.json</code> and its <code>.network.json</code> file.</p>
        </div>
      `;
      return;
    }

    if (!report) return;

    const circumference = 2 * Math.PI * 44;
    const offset = circumference * (1 - report.score / 100);
    const strokeColor = report.score >= 90 ? "#14b8a6" : report.score >= 70 ? "#f59e0b" : "#ef4444";

    const graphSvg = this.renderGraphSvg(report.graph);

    host.innerHTML = `
      <div class="inspector-header">
        <div class="score-ring-wrap">
          <svg class="score-ring" viewBox="0 0 104 104" aria-label="Trust score ${report.score} out of 100">
            <circle cx="52" cy="52" r="44" fill="none" stroke="rgba(148,163,184,0.18)" stroke-width="9"></circle>
            <circle cx="52" cy="52" r="44" fill="none" stroke="${strokeColor}" stroke-width="9"
              stroke-dasharray="${circumference.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
              stroke-linecap="round" transform="rotate(-90 52 52)"></circle>
            <text x="52" y="49" text-anchor="middle" fill="#f8fafc" font-size="22" font-weight="700">${report.score}</text>
            <text x="52" y="67" text-anchor="middle" fill="${strokeColor}" font-size="12" font-weight="700">Grade ${escapeHtml(report.grade)}</text>
          </svg>
        </div>
        <div class="inspector-meta">
          <div class="inspector-title-row">
            <h3>${escapeHtml(title)}</h3>
            <span class="status-pill ${report.conforms ? "pill-pass" : "pill-fail"}">
              ${report.conforms ? "Conforms to MVP Profile 0.3" : "Conformance Issues Found"}
            </span>
          </div>
          <p class="inspector-url">${escapeHtml(url)}</p>
          <div class="posture-grid">
            <div class="posture-item"><span>Front Agent</span><strong>${escapeHtml(report.metrics.frontMan)}</strong></div>
            <div class="posture-item"><span>Peer Policy</span><strong>${escapeHtml(report.securityPosture.peerPolicyMode)}</strong></div>
            <div class="posture-item"><span>BYOK Router</span><strong>${report.securityPosture.directByok ? "Enabled" : "Not declared"}</strong></div>
            <div class="posture-item"><span>Secret Scan</span><strong>${report.securityPosture.secretsClean ? "Clean ✓" : "Key Detected!"}</strong></div>
          </div>
        </div>
      </div>

      <div class="inspector-split">
        <div class="graph-box">
          <h4>Multi-Agent Topology Graph</h4>
          <p class="muted">Resolved delegation and grounded website-action graph parsed from <code>${escapeHtml(report.metrics.networkName)}.network.json</code>.</p>
          ${graphSvg}
        </div>
        <div class="checks-box">
          <h4>Conformance Checklist (${report.passedCount}/${report.totalChecks} Passed)</h4>
          <ul class="check-list">
            ${report.checks.map((c) => `
              <li class="check-row ${c.passed ? "pass" : "fail"}">
                <span class="check-code">${escapeHtml(c.code)}</span>
                <div class="check-text">
                  <strong>${escapeHtml(c.title)}</strong>
                  <span>${escapeHtml(c.detail)}</span>
                </div>
                <span class="check-icon">${c.passed ? "✓" : "✕"}</span>
              </li>
            `).join("")}
          </ul>
        </div>
      </div>
    `;
  }

  renderGraphSvg(graph) {
    const nodes = graph?.nodes || [];
    const edges = graph?.edges || [];
    if (nodes.length === 0) {
      return '<div class="empty-state">No agents found in network definition.</div>';
    }

    const frontNodes = nodes.filter((n) => n.kind === "front");
    const agentNodes = nodes.filter((n) => n.kind === "agent");
    const leafNodes = nodes.filter((n) => n.kind === "action" || n.kind === "peer");

    const cols = [];
    if (frontNodes.length) cols.push(frontNodes);
    if (agentNodes.length) cols.push(agentNodes);
    if (leafNodes.length) cols.push(leafNodes);

    const width = 520;
    const maxRows = Math.max(...cols.map((c) => c.length), 1);
    const height = Math.max(220, maxRows * 46 + 44);
    const colStep = cols.length > 1 ? (width - 170) / (cols.length - 1) : 0;

    const pos = new Map();
    cols.forEach((col, ci) => {
      const x = cols.length === 1 ? width / 2 : 85 + ci * colStep;
      const rowStep = height / (col.length + 1);
      col.forEach((node, ri) => {
        pos.set(node.id, { x, y: rowStep * (ri + 1), node });
      });
    });

    const colorFor = (kind) => {
      if (kind === "front") return { fill: "#0f766e", stroke: "#2dd4bf" };
      if (kind === "agent") return { fill: "#1e3a5f", stroke: "#38bdf8" };
      if (kind === "peer") return { fill: "#78350f", stroke: "#fbbf24" };
      return { fill: "#1e293b", stroke: "#64748b" };
    };

    const edgeSvg = edges.map((e) => {
      const a = pos.get(e.from);
      const b = pos.get(e.to);
      if (!a || !b) return "";
      const mx = (a.x + b.x) / 2;
      const stroke = e.kind === "delegate" ? "#38bdf8" : e.kind === "peer" ? "#fbbf24" : "#475569";
      return `<path d="M ${a.x + 62} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x - 62} ${b.y}" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-opacity="0.75" />`;
    }).join("");

    const nodeSvg = Array.from(pos.values()).map(({ x, y, node }) => {
      const c = colorFor(node.kind);
      const label = node.label.length > 19 ? node.label.slice(0, 17) + "…" : node.label;
      return `
        <g transform="translate(${x - 64}, ${y - 16})">
          <rect width="128" height="32" rx="8" fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.4" />
          <text x="64" y="20" text-anchor="middle" fill="#f8fafc" font-size="10.5" font-family="ui-monospace, monospace">${escapeHtml(label)}</text>
        </g>
      `;
    }).join("");

    return `
      <svg class="topology-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Multi-agent capability graph">
        ${edgeSvg}
        ${nodeSvg}
      </svg>
      <div class="graph-legend">
        <span><i class="dot dot-front"></i>Front Agent</span>
        <span><i class="dot dot-agent"></i>Specialist Agent</span>
        <span><i class="dot dot-action"></i>Grounded Action</span>
        <span><i class="dot dot-peer"></i>Linked Peer</span>
      </div>
    `;
  }

  renderCompare() {
    const leftSel = document.querySelector("#compare-left");
    const rightSel = document.querySelector("#compare-right");
    const table = document.querySelector("#compare-table-body");
    if (!leftSel || !rightSel || !table) return;

    const options = this.sites
      .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`)
      .join("");
    leftSel.innerHTML = options;
    rightSel.innerHTML = options;
    leftSel.value = this.compareLeftId;
    rightSel.value = this.compareRightId;

    const leftSite = this.findSite(this.compareLeftId) || this.sites[0];
    const rightSite = this.findSite(this.compareRightId) || this.sites[1] || this.sites[0];
    if (!leftSite || !rightSite) return;

    const L = this.summarizeSite(leftSite);
    const R = this.summarizeSite(rightSite);

    const rows = [
      ["MVP Profile 0.3 Score", `${L.trustScore}/100 (${L.grade})`, `${R.trustScore}/100 (${R.grade})`],
      ["Conforms", L.conforms ? "Pass ✓" : "Fail ✕", R.conforms ? "Pass ✓" : "Fail ✕"],
      ["Category", L.category, R.category],
      ["Agents in Graph", L.agentCount, R.agentCount],
      ["Grounded Actions", L.actionCount, R.actionCount],
      ["Peer Policy", L.peerPolicyMode, R.peerPolicyMode],
      ["LLM Router", L.routerUrl, R.routerUrl],
    ];

    table.innerHTML = rows.map(([metric, lv, rv]) => `
      <tr>
        <th>${escapeHtml(metric)}</th>
        <td>${escapeHtml(lv)}</td>
        <td>${escapeHtml(rv)}</td>
      </tr>
    `).join("");
  }

  renderSnippet(snippet) {
    const pre = document.querySelector("#snippet-output");
    if (!pre) return;
    pre.textContent = JSON.stringify(snippet, null, 2);
  }
}

export class App {
  static page = new AgentBeaconPage();
}

App.page.init();
