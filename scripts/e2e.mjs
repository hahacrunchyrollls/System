/**
 * CoreSync end-to-end checks for TC-001 … TC-012.
 *
 * Prerequisites:
 *   1. npm install
 *   2. npm run dev   (in another terminal)
 *   3. npm run test:e2e
 *
 * Uses an installed Chrome or Edge through playwright-core, so no browser
 * download is required. Screenshots are written to ./artifacts.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const ARTIFACTS = path.join(process.cwd(), "artifacts");
const RUN_SUFFIX = String(Date.now()).slice(-5);
const TEST_CODE = `MAT-T${RUN_SUFFIX}`;
fs.mkdirSync(ARTIFACTS, { recursive: true });

const results = [];

function record(id, name, passed, note) {
  results.push({ id, name, passed, note });
  const tag = passed ? "PASS" : "FAIL";
  console.log(`${tag}  ${id}  ${name}${note ? ` — ${note}` : ""}`);
}

async function launchBrowser() {
  const candidates = [
    { label: "chrome", options: { channel: "chrome" } },
    { label: "msedge", options: { channel: "msedge" } },
  ];
  for (const candidate of candidates) {
    try {
      const browser = await chromium.launch({
        ...candidate.options,
        headless: true,
      });
      console.log(`Browser: ${candidate.label}`);
      return browser;
    } catch {
      console.log(`Browser channel ${candidate.label} unavailable, trying next…`);
    }
  }
  console.log("Browser: bundled chromium");
  return chromium.launch({ headless: true });
}

async function nav(page, url, options = {}) {
  await page.goto(url, {
    waitUntil: "domcontentloaded",
    timeout: 90000,
    ...options,
  });
  // React overwrites inputs it hydrates, so values typed before hydration are
  // lost. Wait until React has attached to the form (it stamps its internal
  // __reactProps$ key on hydrated nodes) instead of guessing with a delay.
  await page
    .waitForFunction(
      () => {
        const form = document.querySelector("form");
        if (!form) return false;
        return Object.keys(form).some(
          (key) =>
            key.startsWith("__reactProps$") || key.startsWith("__reactFiber$"),
        );
      },
      null,
      { timeout: 20000 },
    )
    .catch(() => undefined);
  await page.waitForTimeout(250);
}

async function waitForText(page, text, timeout = 30000) {
  await page.getByText(text, { exact: false }).first().waitFor({ timeout });
}

async function login(page, username, password) {
  await nav(page, `${BASE}/login`, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  await page.fill("#username", username);
  await page.fill("#password", password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard", { timeout: 60000 });
}

async function shot(page, name) {
  await page.screenshot({
    path: path.join(ARTIFACTS, `${name}.png`),
    fullPage: true,
  });
}

async function runTest(browser, id, name, fn) {
  const context = await browser.newContext({
    viewport: { width: 1400, height: 900 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.setDefaultNavigationTimeout(60000);
  try {
    await fn(page);
    await shot(page, id.toLowerCase());
    record(id, name, true);
  } catch (error) {
    try {
      await shot(page, `${id.toLowerCase()}-failure`);
    } catch {}
    record(id, name, false, String(error.message ?? error).split("\n")[0]);
  } finally {
    await context.close();
  }
}

const browser = await launchBrowser();

// Warm up Next.js dev compilation so the first test is not penalised.
{
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultNavigationTimeout(90000);
  await nav(page, `${BASE}/login`, { waitUntil: "domcontentloaded" });
  await nav(page, `${BASE}/register`, { waitUntil: "domcontentloaded" });
  await context.close();
}

// TC-001 — registration with valid details
await runTest(
  browser,
  "TC-001",
  "Registration with valid details",
  async (page) => {
    const username = `tuser${String(Date.now()).slice(-6)}`;    await nav(page, `${BASE}/register`, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await page.fill("#fullName", "Test User");
    await page.fill("#username", username);
    await page.selectOption("#role", "sales");
    await page.fill("#password", "Test@123");
    await page.fill("#confirmPassword", "Test@123");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/dashboard", { timeout: 60000 });
    await waitForText(page, "Good day, Test");
  },
);

// TC-002 — registration with required fields blank
await runTest(
  browser,
  "TC-002",
  "Registration with blank required fields",
  async (page) => {
    await nav(page, `${BASE}/register`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Create account" }).click();
    await waitForText(page, "Please correct the highlighted fields.");
    await waitForText(page, "Full name is required.");
  },
);

// TC-003 — login with valid credentials
await runTest(browser, "TC-003", "Login with valid credentials", async (page) => {
  await login(page, "admin", "Admin@123");
  await waitForText(page, "Good day, Ana");
});

// TC-004 — login with incorrect credentials
await runTest(
  browser,
  "TC-004",
  "Login with incorrect credentials",
  async (page) => {
    await nav(page, `${BASE}/login`, { waitUntil: "domcontentloaded" });
    await page.fill("#username", "admin");
    await page.fill("#password", "WrongPass1");
    await page.getByRole("button", { name: "Sign in" }).click();
    await waitForText(page, "Invalid username or password");
  },
);

// TC-005 — login with blank fields
await runTest(browser, "TC-005", "Login with blank fields", async (page) => {
  await nav(page, `${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Sign in" }).click();
  await waitForText(page, "Please enter your username and password.");
});

// TC-006 — logout
await runTest(browser, "TC-006", "Logout ends the session", async (page) => {
  await login(page, "admin", "Admin@123");
  await page.getByRole("button", { name: "Sign out" }).first().click();
  await page.waitForURL("**/login", { timeout: 60000 });
  await waitForText(page, "Welcome back");
});

// TC-007 — inventory create
await runTest(browser, "TC-007", "Add a valid material record", async (page) => {
  await login(page, "warehouse", "Warehouse@123");
  await nav(page, `${BASE}/inventory`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Add material" }).click();
  await page.fill("#itemCode", TEST_CODE);
  await page.fill("#category", "Test");
  await page.fill("#description", "Test Bags");
  await page.fill("#unit", "piece");
  await page.fill("#quantity", "5");
  await page.fill("#reorderLevel", "1");
  await page.selectOption("#locationId", { index: 1 });
  await page.getByRole("button", { name: "Save material" }).click();
  await waitForText(page, "was saved");
  await page.locator("tr", { hasText: TEST_CODE }).first().waitFor();
});

// TC-008 — inventory update
await runTest(browser, "TC-008", "Update an existing material quantity", async (page) => {
  await login(page, "warehouse", "Warehouse@123");
  await nav(page, `${BASE}/inventory`, { waitUntil: "domcontentloaded" });
  const row = page.locator("tr", { hasText: TEST_CODE }).first();
  await row.getByRole("button", { name: "Edit" }).click();
  await page.fill("#quantity", "42");
  await page.getByRole("button", { name: "Save changes" }).click();
  await waitForText(page, "was updated");
  await page
    .locator("tr", { hasText: TEST_CODE })
    .getByText("42 piece")
    .first()
    .waitFor();
});

// TC-009 — inventory delete/deactivate
await runTest(browser, "TC-009", "Delete an eligible material record", async (page) => {
  await login(page, "warehouse", "Warehouse@123");
  await nav(page, `${BASE}/inventory`, { waitUntil: "domcontentloaded" });
  page.on("dialog", (dialog) => dialog.accept());
  const row = page.locator("tr", { hasText: TEST_CODE }).first();
  await row.getByRole("button", { name: "Delete" }).click();
  await waitForText(page, "was deleted");
  const after = await page.locator("tr", { hasText: TEST_CODE }).count();
  if (after !== 0) throw new Error("Material row still present after delete");
});

// TC-010 — inventory validation
await runTest(
  browser,
  "TC-010",
  "Reject negative quantity and missing unit",
  async (page) => {
    await login(page, "warehouse", "Warehouse@123");
    await nav(page, `${BASE}/inventory`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Add material" }).click();
    await page.fill("#itemCode", TEST_CODE);
    await page.fill("#description", "Negative test");
    await page.fill("#quantity", "-5");
    await page.selectOption("#locationId", { index: 1 });
    await page.getByRole("button", { name: "Save material" }).click();
    await waitForText(page, "Please correct the highlighted fields.");
    await waitForText(page, "Unit of measure is required.");
    await waitForText(page, "Quantity cannot be less than 0.");
  },
);

// TC-011 — module navigation
await runTest(browser, "TC-011", "Open each module from the dashboard", async (page) => {
  await login(page, "admin", "Admin@123");
  const modules = [
    ["/orders", "Customer furniture orders"],
    ["/customers", "Customer profiles"],
    ["/inventory", "Inventory & warehouse"],
    ["/procurement", "Procurement & suppliers"],
    ["/receiving", "Goods receiving & quality inspection"],
    ["/rental", "Dispatch & crew scheduling"],
    ["/maintenance", "Production equipment maintenance & condition"],
    ["/employees", "Employees & workshop assignment"],
    ["/service", "Customer service & replacements"],
    ["/finance", "Financial accounting & cost control"],
    ["/users", "User accounts & roles"],
  ];
  for (const [route, heading] of modules) {
    await nav(page, `${BASE}${route}`, { waitUntil: "domcontentloaded" });
    await page.locator("h1", { hasText: heading }).first().waitFor();
  }
});

// TC-012 — role-based access
await runTest(
  browser,
  "TC-012",
  "Restricted role is blocked from user administration",
  async (page) => {
    await login(page, "manager", "Manager@123");
    await nav(page, `${BASE}/users`, { waitUntil: "domcontentloaded" });
    await page.waitForURL("**/dashboard?denied=1", { timeout: 20000 });
    await waitForText(page, "does not have access");
  },
);

await browser.close();

fs.writeFileSync(
  path.join(ARTIFACTS, "results.json"),
  JSON.stringify(results, null, 2),
);

const failed = results.filter((result) => !result.passed);
console.log("");
console.log(`${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) {
  console.log("Failed checks:");
  for (const failure of failed) {
    console.log(`  ${failure.id}: ${failure.note}`);
  }
  process.exitCode = 1;
}
