// Seed directory entries with embedded manifest + network snapshots so offline inspection works out of the box.

export const DIRECTORY_SEED = [
  {
    id: "agentbeacon-self",
    name: "AgentBeacon (This Site)",
    url: "./",
    displayUrl: "https://agentbeacon.openagenticweb.dev",
    category: "Trust & Discovery",
    summary: "Open Agentic Web trust inspector, discovery directory, and portable link-snippet generator. Runs live self-verification against its own published manifest and network.",
    maintainer: "Jeremy Wheeler · Open Source (MIT)",
    isSelf: true,
    verified: true,
    tags: ["discovery", "trust", "conformance", "mit-open-source", "otari"],
    manifest: null,
    network: null,
  },
  {
    id: "little-oven-pizza",
    name: "Little Oven Pizza",
    url: "https://marrow-point.openagenticweb.dev/pizza",
    displayUrl: "https://marrow-point.openagenticweb.dev/pizza",
    category: "Local Commerce",
    summary: "Reference agentified neighborhood pizzeria with dietary/allergen Q&A, live cart management, and visitor-confirmed pickup or delivery demo checkout.",
    maintainer: "Cognizant AI Lab Reference",
    verified: true,
    tags: ["commerce", "allergens", "cart", "reference-app"],
    manifest: {
      brand: "Little Oven Pizza Assistant",
      networks: [
        {
          name: "little_oven_pizza",
          front_man: "little_oven_assistant",
          hocon: "./little_oven_pizza.network.json",
          description: "Ask about pizzas, allergens, hours, fill your cart, and place a demo order.",
          tags: ["agentified-website"],
        },
      ],
      llm_router: {
        base_url: "https://api.otari.ai/api/v1",
        mock: false,
        byok_router: "https://api.otari.ai/api/v1",
      },
      allowed_peers: [
        "https://marrow-point.openagenticweb.dev",
      ],
      peer_policy: {
        mode: "closed",
        deny_origins: [],
        note: "Calls only listed Marrow Point partner sites after visitor consent.",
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
        agentTools: ["get_restaurant_state", "add_to_cart", "set_cart_quantities", "place_demo_order"],
      },
    },
    network: {
      llm_config: { model_name: "alibaba/qwen3.8-flash" },
      link_labels: {
        "https://marrow-point.openagenticweb.dev/guesthouse/tidewhistle_guesthouse": "Tidewhistle Guesthouse",
      },
      tools: [
        {
          name: "little_oven_assistant",
          function: { description: "Front concierge for menu, cart, checkout, and local partner referrals." },
          instructions: "Answer only from grounded website_* tool results. Confirm before placing any order.",
          tools: [
            "website_get_restaurant_state",
            "website_add_to_cart",
            "website_set_cart_quantities",
            "website_place_demo_order",
            "https://marrow-point.openagenticweb.dev/guesthouse/tidewhistle_guesthouse",
          ],
        },
      ],
    },
  },
  {
    id: "tidewhistle-guesthouse",
    name: "Tidewhistle Guesthouse",
    url: "https://marrow-point.openagenticweb.dev/guesthouse",
    displayUrl: "https://marrow-point.openagenticweb.dev/guesthouse",
    category: "Travel & Hospitality",
    summary: "Coastal boutique inn publishing real-time room availability, dynamic stay-rule pricing, and consent-gated reservation booking for humans and peer travel agents.",
    maintainer: "Marrow Point Collective",
    verified: true,
    tags: ["hospitality", "booking", "calendar", "peer-callable"],
    manifest: {
      brand: "Tidewhistle Guesthouse Assistant",
      networks: [
        {
          name: "tidewhistle_guesthouse",
          front_man: "guesthouse_concierge",
          hocon: "./tidewhistle_guesthouse.network.json",
          description: "Check room dates, calculate stay totals, and book a coastal room.",
          tags: ["agentified-website", "travel"],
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
        note: "Local agents and page-local reservation actions only.",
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
        agentTools: ["get_rooms_and_rules", "check_availability", "quote_stay", "reserve_room"],
      },
    },
    network: {
      llm_config: { model_name: "alibaba/qwen3.8-flash" },
      tools: [
        {
          name: "guesthouse_concierge",
          function: { description: "Greets guests and delegates availability checks and bookings." },
          instructions: "Coordinate room inquiries and delegate pricing and booking to specialists.",
          tools: ["availability_planner", "booking_clerk"],
        },
        {
          name: "availability_planner",
          function: { description: "Checks room calendar dates and computes exact stay quotes." },
          instructions: "Call website_get_rooms_and_rules, website_check_availability, and website_quote_stay.",
          tools: ["website_get_rooms_and_rules", "website_check_availability", "website_quote_stay"],
        },
        {
          name: "booking_clerk",
          function: { description: "Executes visitor-confirmed room reservations." },
          instructions: "Call website_reserve_room only after verifying guest name, dates, and quoted total.",
          tools: ["website_reserve_room"],
        },
      ],
    },
  },
  {
    id: "civic-permit-desk",
    name: "Cascadia Civic Permit Desk",
    url: "https://permits.cascadia-open.gov.example",
    displayUrl: "https://permits.cascadia-open.gov.example",
    category: "Civic & Public Data",
    summary: "Municipal residential permit guide that checks zoning setbacks, estimates permit fees, and drafts pre-validated application packets without server-side AI lock-in.",
    maintainer: "Cascadia Open Civic Lab",
    verified: true,
    tags: ["civic", "zoning", "fee-calculator", "zero-backend"],
    manifest: {
      brand: "Cascadia Permit Assistant",
      networks: [
        {
          name: "cascadia_permits",
          front_man: "permit_navigator",
          hocon: "./cascadia_permits.network.json",
          description: "Check residential zoning rules, estimate fees, and draft a permit packet.",
          tags: ["civic", "public-service"],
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
        note: "Strict closed policy for civic compliance.",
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
        agentTools: ["lookup_zone_rules", "estimate_permit_fee", "submit_draft_packet"],
      },
    },
    network: {
      llm_config: { model_name: "alibaba/qwen3.8-flash" },
      tools: [
        {
          name: "permit_navigator",
          function: { description: "Helps homeowners navigate zoning rules and fee estimates." },
          instructions: "Use grounded zoning and fee tools; never invent municipal code citations.",
          tools: ["zoning_analyst", "website_submit_draft_packet"],
        },
        {
          name: "zoning_analyst",
          function: { description: "Reads setback rules and computes official fee schedules." },
          instructions: "Return exact setback distances and itemized fee schedules from tools.",
          tools: ["website_lookup_zone_rules", "website_estimate_permit_fee"],
        },
      ],
    },
  },
  {
    id: "open-clinic-intake",
    name: "Harborview Clinic Scheduler",
    url: "https://intake.harborview-clinic.example",
    displayUrl: "https://intake.harborview-clinic.example",
    category: "Healthcare",
    summary: "Privacy-first browser clinic scheduler where patient keys and intake notes stay client-side; agents check provider slots, insurance networks, and confirm appointments.",
    maintainer: "Open Health Web Group",
    verified: true,
    tags: ["healthcare", "privacy-first", "byok", "scheduling"],
    manifest: {
      brand: "Harborview Intake Assistant",
      networks: [
        {
          name: "harborview_intake",
          front_man: "intake_coordinator",
          hocon: "./harborview_intake.network.json",
          description: "Find clinic slots, check accepted insurance plans, and request an appointment.",
          tags: ["healthcare", "scheduling"],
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
        note: "No external peer calls permitted for patient privacy.",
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
        agentTools: ["list_provider_slots", "check_insurance_plan", "book_clinic_visit"],
      },
    },
    network: {
      llm_config: { model_name: "alibaba/qwen3.8-flash" },
      tools: [
        {
          name: "intake_coordinator",
          function: { description: "Matches patients with open clinic slots and accepted plans." },
          instructions: "Never offer medical diagnosis. Use grounded slot and insurance tools only.",
          tools: ["website_list_provider_slots", "website_check_insurance_plan", "website_book_clinic_visit"],
        },
      ],
    },
  },
  {
    id: "flaky-demo-site",
    name: "Unverified Sandbox Demo (Audit Example)",
    url: "http://legacy-agent-demo.example",
    displayUrl: "http://legacy-agent-demo.example",
    category: "Developer Tooling",
    summary: "Intentionally non-conforming example included so visitors can see AgentBeacon catch missing peer_policy, HTTP transport, and unresolved tool references in real time.",
    maintainer: "Conformance Test Fixture",
    verified: false,
    tags: ["audit-example", "non-conforming", "testing"],
    manifest: {
      brand: "Legacy Unverified Bot",
      networks: [
        {
          name: "legacy_demo",
          front_man: "missing_front_agent",
          hocon: "./legacy.network.json",
          description: "Incomplete manifest missing peer policy and HTTPS.",
        },
      ],
      llm_router: {
        base_url: "https://api.otari.ai/api/v1",
      },
      deployment: {
        mode: "static",
        self_contained_runtime: false,
        direct_byok: false,
      },
      actions: {
        version: 1,
        agentTools: [],
      },
    },
    network: {
      llm_config: { model_name: "alibaba/qwen3.8-flash" },
      tools: [
        {
          name: "orphan_bot",
          instructions: "Calls a tool that is not declared anywhere.",
          tools: ["website_nonexistent_tool"],
        },
      ],
    },
  },
];
