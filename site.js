// Mount the browser agent runtime into #agent-app.
import { App } from "./script.js";
import { ChatFollow } from "./chat-follow.js";

export class AssistantMount {
  static GREETING = "I'm AgentBeacon's multi-agent concierge. I can search the Open Agentic Web directory, run a 14-rule MVP Profile 0.3 trust audit on any site, compare two sites side by side, generate links.json snippets, or register a new site with your approval.";

  static DIALOGS = {
    register_site: {
      title: "Register this agentic website?",
      sentence: "This will add the site below to your AgentBeacon directory so visitors and peer agents can discover and inspect it.",
      confirm: "Register site",
      decline: "Don't register",
    },
    remove_site: {
      title: "Remove this site from the directory?",
      sentence: "This will remove the entry below from your local AgentBeacon directory.",
      confirm: "Remove site",
      decline: "Keep site",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Agent runtime is ready. Add a Mozilla Otari or BYOK key in Settings below to chat; the directory, inspector, and comparison tools above work without a key."
        : "Multi-agent runtime connected to AgentBeacon.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      ChatFollow.start(document.querySelector("#agent-app"));
      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still use the directory and live inspector above.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    const pending = AssistantMount.defaultConsent(info);
    const card = document.querySelector("#ns-msgs .ns-consent");
    if (card) {
      card.tabIndex = -1;
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: "nearest" });
    }
    const answer = await pending;
    AssistantMount.keepFocusInChat();
    return answer;
  }

  static keepFocusInChat() {
    const input = document.querySelector("#ns-input");
    if (input) {
      input.focus({ preventScroll: true });
    }
  }

  static dialogContent(item) {
    const words = AssistantMount.DIALOGS[item.action];
    const details = AssistantMount.reviewDetails(item);
    return {
      title: words.title,
      sentence: words.sentence,
      confirm: words.confirm,
      decline: words.decline,
      rows: details.rows || [],
      refusal: details.refusal || null,
    };
  }

  static reviewDetails(item) {
    const args = item.arguments || {};
    if (item.action === "register_site") {
      const check = App.page.checkRegisterSite(args);
      if (!check.ok) {
        return { refusal: check.reason };
      }
      return {
        rows: [
          ["Site name", check.clean.name],
          ["HTTPS URL", check.clean.url],
          ["Category", check.clean.category],
          ["Summary", check.clean.summary],
        ],
      };
    }
    if (item.action === "remove_site") {
      const check = App.page.checkRemoveSite(args);
      if (!check.ok) {
        return { refusal: check.reason };
      }
      return {
        rows: [
          ["Site name", check.site.name],
          ["Site ID", check.site.id],
          ["URL", check.site.displayUrl || check.site.url],
        ],
      };
    }
    return { rows: [] };
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "beacon-confirm-dialog";
    const heading = document.createElement("h3");
    heading.textContent = content.title;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    const list = document.createElement("dl");
    for (const [label, value] of content.rows) {
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = String(value);
      list.append(dt, dd);
    }
    const actions = document.createElement("div");
    actions.className = "beacon-confirm-actions";
    const decline = document.createElement("button");
    decline.type = "button";
    decline.className = "btn btn-ghost";
    decline.textContent = content.decline;
    const confirm = document.createElement("button");
    confirm.type = "button";
    confirm.className = "btn btn-primary";
    confirm.textContent = content.confirm;

    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      dialog.close();
      dialog.remove();
      resolve(value);
    };

    decline.addEventListener("click", () => finish(false));
    confirm.addEventListener("click", () => finish(true));
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish(false);
    });

    actions.append(decline, confirm);
    dialog.append(heading, sentence, list, actions);
    document.body.append(dialog);
    dialog.showModal();
    confirm.focus();
  }
}

AssistantMount.start();
