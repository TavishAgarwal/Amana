// Captures every app screen for the demo video, as Mariam and Khalid on two phone-size browsers
// plus the counsellor console. Steps that fail are logged and skipped so one bad selector does not
// stop the run. Needs the app running.
// Usage: node scripts/video-capture.mjs [wallet url] [console url]
// Output: pitch/video/assets/screens/*.png, or the folder in VIDEO_OUT (use it to retake without overwriting).
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";

const WALLET = process.argv[2] ?? "http://localhost:3020";
const CONSOLE = process.argv[3] ?? "http://localhost:3021";
const OUT = process.env.VIDEO_OUT ? process.env.VIDEO_OUT.replace(/\/?$/, "/") : new URL("../pitch/video/assets/screens/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const en = JSON.parse(readFileSync(new URL("../apps/wallet/messages/en.json", import.meta.url)));
const cen = JSON.parse(readFileSync(new URL("../apps/console/messages/en.json", import.meta.url)));

const browser = await chromium.launch({ channel: "chrome", headless: true });
const log = [];
const pause = (ms = 900) => new Promise((r) => setTimeout(r, ms));

async function shot(page, name, { full = false } = {}) {
  await pause();
  await page.screenshot({ path: `${OUT}${name}.png`, fullPage: full });
  log.push(`ok   ${name}`);
}
async function step(name, fn) {
  try { await fn(); } catch (e) { log.push(`FAIL ${name}: ${String(e.message).split("\n")[0]}`); }
}
const HIDE_DEV = () => {
  const add = () => { const st = document.createElement("style"); st.textContent = "nextjs-portal{display:none!important}"; document.documentElement.appendChild(st); };
  if (document.documentElement) add(); else document.addEventListener("DOMContentLoaded", add);
};
async function phone(locale = "en") {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  await ctx.addInitScript(HIDE_DEV);
  const page = await ctx.newPage();
  await page.goto(`${WALLET}/${locale}/welcome`);
  return page;
}
async function signIn(page, persona, prefix) {
  await page.getByRole("button", { name: en.continue }).click();
  await page.selectOption("#persona", persona);
  if (prefix) await shot(page, `${prefix}-signin`);
  await page.getByRole("button", { name: en.signin }).click();
  await page.waitForURL(/\/result/, { timeout: 30_000 });
}

// --- Mariam: welcome, sign-in, result, card, teach-back, ask ---
const a = await phone();
await step("welcome", () => shot(a, "01-welcome-en"));
await step("signin", () => signIn(a, "mariam", "02"));
await step("result", () => shot(a, "03-result-en"));
await step("result-full", () => shot(a, "03-result-en-full", { full: true }));
await step("card", async () => {
  await a.goto(`${WALLET}/en/card/beta-thalassaemia`);
  await a.waitForLoadState("networkidle");
  await shot(a, "04-card");
  await shot(a, "04-card-full", { full: true });
});
await step("simpler", async () => {
  await a.getByText(en.simpler).first().click();
  await shot(a, "05-card-simpler");
  await shot(a, "05-card-simpler-full", { full: true });
});
await step("teachback", async () => {
  await a.getByText(en.teachback).first().scrollIntoViewIfNeeded();
  await shot(a, "06-teachback");
});
await step("help", async () => {
  await a.goto(`${WALLET}/en/help`);
  await a.waitForLoadState("networkidle");
  await shot(a, "07-help");
  await shot(a, "07-help-full", { full: true });
});
await step("ask", async () => {
  const box = a.locator("input[type=text], input:not([type]), textarea").first();
  // a question the on-phone word matching answers from a card (several obvious ones get "no card answers this")
  await box.fill("Will I get ill because I am a carrier?");
  await a.getByRole("button", { name: en.ask, exact: true }).first().click();
  await pause(4000);
  await shot(a, "08-ask-answer");
});
await step("arabic", async () => {
  await a.goto(`${WALLET}/ar/result`);
  await a.waitForLoadState("networkidle");
  await shot(a, "09-result-ar");
});
await step("dark", async () => {
  await a.emulateMedia({ colorScheme: "dark" });
  await a.goto(`${WALLET}/en/result`);
  await a.waitForLoadState("networkidle");
  await shot(a, "10-result-dark");
  await a.emulateMedia({ colorScheme: "light" });
});

// --- Khalid ---
const b = await phone();
await step("khalid-signin", () => signIn(b, "khalid"));
await step("khalid-result", () => shot(b, "11-khalid-result"));

// --- Check together ---
await step("pair", async () => {
  await a.goto(`${WALLET}/en/pair`);
  await b.goto(`${WALLET}/en/pair`);
  await a.waitForLoadState("networkidle");
  await shot(a, "12-pair");
  await shot(b, "12-pair-khalid");
});
let sid = "";
await step("consent", async () => {
  await a.getByRole("button", { name: en.show_code }).click();
  await shot(a, "13-consent");
  await a.getByRole("button", { name: en.agree, exact: true }).click();
  await shot(a, "14-qr");
  await a.getByText(en.manual_code).click();
  sid = (await a.locator("details p.ltr").textContent()).trim();
  await shot(a, "14-qr-code-text");
});
await step("join", async () => {
  await b.fill("#code", sid);
  await shot(b, "15-khalid-code");
  await b.getByRole("button", { name: en.join }).click();
  await shot(b, "16-khalid-consent");
  await b.getByRole("button", { name: en.agree, exact: true }).click();
});
await step("checking", async () => { await pause(200); await shot(a, "17-checking"); });
await step("shared", async () => {
  for (const p of [a, b]) await p.getByText(en.shared_yes).waitFor({ timeout: 30_000 });
  await shot(a, "18-shared-mariam");
  await shot(b, "18-shared-khalid");
});
await step("reveal", async () => {
  await a.getByRole("button", { name: en.show_cond }).click();
  await shot(a, "19-reveal-consent");
  await a.getByRole("button", { name: en.agree, exact: true }).click();
  await shot(a, "20-reveal-waiting");
  await b.getByRole("button", { name: en.show_cond }).click();
  await b.getByRole("button", { name: en.agree, exact: true }).click();
  for (const p of [a, b]) await p.getByText(en.revealed).waitFor({ timeout: 30_000 });
  await shot(a, "21-revealed-mariam");
  await shot(b, "21-revealed-khalid");
  await shot(a, "21-revealed-mariam-full", { full: true });
});
// What this means (the chance for each pregnancy) and the options, on the same screen below the gene.
const scrollTo = (page, sel, off = 64) => page.evaluate(([s, o]) => {
  const e = document.querySelector(s); scrollTo(0, e.getBoundingClientRect().top + scrollY - o);
}, [sel, off]);
await step("meaning", async () => { await scrollTo(a, "#meaning"); await shot(a, "21b-meaning"); });
await step("options", async () => { await scrollTo(a, "#options"); await shot(a, "21c-options"); await a.evaluate(() => scrollTo(0, 0)); });
await step("understood", async () => {  // the two-question check, so her next steps show "understood"
  await a.getByText(en.wm_check).click();
  await a.getByRole("button", { name: en.wm_q1_b }).click();
  await a.getByRole("button", { name: en.next }).click();
  await a.getByRole("button", { name: en.wm_q2_a }).click();
  await a.getByRole("button", { name: en.finish }).click();
  await a.getByText(en.tb_done).waitFor();
});

// --- Book a counsellor (Help page: pick a slot, then book) ---
await step("book", async () => {
  await a.goto(`${WALLET}/en/help`);
  await a.waitForLoadState("networkidle");
  const slot = a.getByRole("button", { name: /\d\d:\d\d$/ }).first();
  await slot.scrollIntoViewIfNeeded();
  await shot(a, "22-book");
  await slot.click();
  await shot(a, "22-book-slot");
  const agree = a.getByRole("button", { name: en.agree, exact: true });
  if (await agree.count()) { await shot(a, "22-book-consent"); await agree.click(); }
  else await a.getByRole("button", { name: en.book }).click();
  await pause(1500);
  if (await agree.count()) { await shot(a, "22-book-consent"); await agree.click(); await pause(1500); }
  await shot(a, "23-booked");
});

// --- Counsellor console ---
const cctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await cctx.addInitScript(HIDE_DEV);
const c = await cctx.newPage();
await step("queue", async () => {
  await c.goto(`${CONSOLE}/en/queue`);
  await c.waitForLoadState("networkidle");
  await shot(c, "30-console-queue");
});
await step("case", async () => {
  await c.locator("button.queue-row").first().click();
  await c.waitForLoadState("networkidle");
  // the film says "AI drafts the note", so wait for the AI draft badge instead of a fixed pause
  await c.getByText(cen.draft_ai).waitFor({ timeout: 120_000 }).catch(() => log.push("WARN no AI draft within 2 min: 31 shows the template draft"));
  await shot(c, "31-console-case");
  await shot(c, "31-console-case-full", { full: true });
});
// The counsellor does not send the AI draft as it is: they rewrite it, then tick "reviewed" and sign.
// The note names no gene, because the couple did not agree to share the condition with the counsellor.
const SIGNED_NOTE = `Thank you both for booking this appointment.

Your check shows that you each carry a change in the same gene. This is not a diagnosis, and neither of you is ill.

When we meet I will explain what this means for a future pregnancy and the choices open to you. There is nothing you need to decide before then.

Please bring any questions you have.`;
await step("signoff", async () => {
  await c.locator("#note").fill(SIGNED_NOTE);
  const tick = c.locator("input[type=checkbox]").first();
  if (await tick.count()) await tick.check();
  await shot(c, "32-console-reviewed");
  await c.getByRole("button", { name: cen.signoff_send }).click();
  await pause(1500);
  await shot(c, "33-console-signed");
});
await step("dashboard", async () => {
  await c.goto(`${CONSOLE}/en/dashboard`);
  await c.waitForLoadState("networkidle");
  await shot(c, "34-console-dashboard");
  await shot(c, "34-console-dashboard-full", { full: true });
});
await step("attack", async () => {
  await c.goto(`${CONSOLE}/en/attack-demo`);
  await c.waitForLoadState("networkidle");
  await shot(c, "35-attack");
  await c.getByRole("button", { name: cen.run }).click();
  await pause(6000);
  await shot(c, "36-attack-rejected");
});

// --- Mariam again: signed note, sharing, revoke, invite, settings ---
await step("note", async () => {
  await a.goto(`${WALLET}/en/help`);
  await a.waitForLoadState("networkidle");
  await pause(3000);
  await shot(a, "40-help-signed-note");
  await shot(a, "40-help-signed-note-full", { full: true });
  await scrollTo(a, "#cases"); await shot(a, "40c-help-note"); await a.evaluate(() => scrollTo(0, 0));
});
await step("sharing", async () => {
  await a.goto(`${WALLET}/en/sharing`);
  await a.waitForLoadState("networkidle");
  await shot(a, "41-sharing");
  await shot(a, "41-sharing-full", { full: true });
  const r = a.getByRole("button", { name: en.revoke }).first();
  if (await r.count()) { await r.click(); await shot(a, "42-revoked"); await shot(a, "42-revoked-full", { full: true }); }
});
await step("invite", async () => {
  await a.goto(`${WALLET}/en/help/invite`);
  await a.waitForLoadState("networkidle");
  await shot(a, "43-invite");
  await a.getByRole("button", { name: en.family_btn }).click();
  await pause(1500);
  await shot(a, "44-invite-made");
});
await step("settings", async () => {
  await a.goto(`${WALLET}/en/settings`);
  await a.waitForLoadState("networkidle");
  await shot(a, "45-settings");
  await shot(a, "45-settings-full", { full: true });
});

await browser.close();
console.log(log.join("\n"));
