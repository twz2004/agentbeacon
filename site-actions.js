// Wire up grounded page actions so the browser agents call the same App.page methods as the UI.
import { App } from "./script.js";

export class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getDirectoryStateAction());
    actions.register(SiteActions.searchDirectoryAction());
    actions.register(SiteActions.inspectSiteAction());
    actions.register(SiteActions.compareSitesAction());
    actions.register(SiteActions.generateLinkSnippetAction());
    actions.register(SiteActions.registerSiteAction());
    actions.register(SiteActions.removeSiteAction());
  }

  static getDirectoryStateAction() {
    return {
      name: "get_directory_state",
      description: "Read the current AgentBeacon directory summary, categories, active inspected site, and directory version number.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {},
      },
      execute: () => App.page.getDirectoryState(),
    };
  }

  static searchDirectoryAction() {
    return {
      name: "search_directory",
      description: "Search and filter Open Agentic Web sites in the directory by keyword, category, minimum trust score, or peer policy mode.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: {
            type: "string",
            maxLength: 100,
            description: "Optional search keyword matching name, summary, or tags.",
          },
          category: {
            type: "string",
            maxLength: 60,
            description: "Optional category filter (e.g. All, Trust & Discovery, Local Commerce, Travel & Hospitality, Civic & Public Data, Healthcare, Developer Tooling).",
          },
          minTrustScore: {
            type: "integer",
            minimum: 0,
            maximum: 100,
            description: "Optional minimum MVP Profile 0.3 trust score (0-100).",
          },
          peerPolicy: {
            type: "string",
            enum: ["all", "closed", "open", "allowlist", "missing"],
            description: "Optional peer_policy.mode filter.",
          },
        },
      },
      execute: (args) => App.page.searchDirectory(args || {}),
    };
  }

  static inspectSiteAction() {
    return {
      name: "inspect_site",
      description: "Run the 14-rule Open Agentic Web MVP Profile 0.3 conformance audit, secret scan, and multi-agent topology analysis on a directory site (by siteId) or any live public HTTPS URL (by liveUrl).",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          siteId: {
            type: "string",
            maxLength: 80,
            description: "Directory site ID (e.g. agentbeacon-self, little-oven-pizza, tidewhistle-guesthouse, civic-permit-desk, open-clinic-intake, flaky-demo-site).",
          },
          liveUrl: {
            type: "string",
            maxLength: 240,
            description: "Optional live public HTTPS site URL hosting agent-manifest.json.",
          },
        },
      },
      execute: (args) => App.page.inspectSite(args || {}),
    };
  }

  static compareSitesAction() {
    return {
      name: "compare_sites",
      description: "Compare two directory agentic websites side by side across Trust Score, grade, agent count, grounded actions, peer policy, and BYOK router.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["leftId", "rightId"],
        properties: {
          leftId: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "First site ID or name.",
          },
          rightId: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "Second site ID or name.",
          },
        },
      },
      execute: (args) => App.page.compareSites(args),
    };
  }

  static generateLinkSnippetAction() {
    return {
      name: "generate_link_snippet",
      description: "Generate ready-to-paste links.json, allowed_peers, and HOCON link_labels configuration snippets for one or more directory sites.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["siteIds"],
        properties: {
          siteIds: {
            type: "array",
            minItems: 1,
            maxItems: 6,
            items: { type: "string", minLength: 1, maxLength: 80 },
            description: "Array of directory site IDs to include in the peer link bundle.",
          },
          callerNetworkName: {
            type: "string",
            maxLength: 60,
            description: "Optional network name for the caller's links.json block.",
          },
        },
      },
      execute: (args) => App.page.generateLinkSnippet(args),
    };
  }

  static registerSiteAction() {
    return {
      name: "register_site",
      description: "Register and pin a new Open Agentic Web site to the AgentBeacon directory. Irreversible: requires visitor confirmation and the latest expectedVersion from get_directory_state.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["name", "url", "category", "summary", "expectedVersion"],
        properties: {
          name: {
            type: "string",
            minLength: 2,
            maxLength: 80,
            description: "Human-readable name of the agentic website.",
          },
          url: {
            type: "string",
            minLength: 10,
            maxLength: 240,
            description: "Public HTTPS URL of the agentic website.",
          },
          category: {
            type: "string",
            minLength: 2,
            maxLength: 60,
            description: "Directory category (e.g. Trust & Discovery, Local Commerce, Travel & Hospitality, Civic & Public Data, Healthcare, Developer Tooling).",
          },
          summary: {
            type: "string",
            minLength: 8,
            maxLength: 240,
            description: "Short description of what the agentic website does.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "The latest directory version returned by get_directory_state.",
          },
        },
      },
      execute: (args) => App.page.registerSite(args),
    };
  }

  static removeSiteAction() {
    return {
      name: "remove_site",
      description: "Remove a site from the local AgentBeacon directory. Irreversible: requires visitor confirmation and the latest expectedVersion.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["siteId", "expectedVersion"],
        properties: {
          siteId: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "ID of the site to remove from the directory.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "The latest directory version returned by get_directory_state.",
          },
        },
      },
      execute: (args) => App.page.removeSite(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
