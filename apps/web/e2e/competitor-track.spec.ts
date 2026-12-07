import { expect, test } from "./session.mts";
import type { Page } from "@playwright/test";
import {
  APP_1_DE_DETAIL,
  APP_1_DE_DISCOVERY,
  APP_1_COMPETITORS,
  APP_GP_DETAIL,
  APP_GP_DISCOVERY,
  APP_GP_SERP_MOVERS,
} from "./fixtures.mts";

const [PLAY_DISCOVERED] = APP_GP_DISCOVERY.items;
const [, PLAY_MOVER] = APP_GP_SERP_MOVERS.items;
const [APPLE_DISCOVERED] = APP_1_DE_DISCOVERY.items;

async function openAddCompetitor(page: Page) {
  await page
    .getByRole("button", { name: "Add competitor", exact: true })
    .click();
  return page.getByRole("dialog", { name: "Add competitor" });
}

test("shows tracked markets and lets an existing competitor join another market", async ({
  page,
}) => {
  const rival = APP_1_COMPETITORS[0];
  const markets = new Set(["us"]);
  await page.route(
    /\/api\/backend\/apps\/app-1\/competitors(?:\?.*)?$/,
    (request) =>
      request.fulfill({ json: [{ ...rival, markets: [...markets] }] }),
  );
  await page.route(
    `**/api/backend/apps/app-1/competitors/${rival.id}/markets?*`,
    (request) => {
      const country =
        new URL(request.request().url()).searchParams.get("country") ?? "";
      if (request.request().method() === "DELETE") markets.delete(country);
      else markets.add(country);
      return request.fulfill({ status: 204 });
    },
  );
  await page.goto("/apps/app-1/competitors");
  const card = page
    .locator('[data-slot="card"]')
    .filter({
      has: page.getByRole("button", { name: "Manage markets" }),
    })
    .filter({ hasText: rival.name ?? "" })
    .last();
  await expect(card.getByText("US", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Manage markets" }).click();
  const dialog = page.getByRole("dialog", { name: "Manage markets" });
  await dialog.getByRole("combobox", { name: "Competitor market" }).click();
  const search = page.getByRole("combobox", {
    name: "Search by market name or code",
  });
  await expect(search).toBeFocused();
  await search.fill("Mexico");
  await expect(page.getByRole("option", { name: "MX Mexico" })).toBeVisible();
  await expect(
    page.getByRole("option", { name: "KR South Korea" }),
  ).toHaveCount(0);
  await search.fill("KR");
  await page.getByRole("option", { name: "KR South Korea" }).click();
  await dialog.getByRole("button", { name: "Track in this market" }).click();
  await expect(
    dialog.getByRole("button", { name: "Remove from this market" }),
  ).toHaveCount(2);
  await dialog
    .getByText("United States", { exact: true })
    .locator("..")
    .getByRole("button", { name: "Remove from this market" })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Remove from this market" }),
  ).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(card.getByText("KR", { exact: true })).toBeVisible();
  await expect(card.getByText("US", { exact: true })).toHaveCount(0);
});

test("tracking a google play discovery row adds the competitor", async ({
  page,
}) => {
  await page.goto(`/apps/${APP_GP_DETAIL.id}/competitors`);
  await page.waitForLoadState("networkidle");

  const row = page
    .getByRole("table", { name: /appearing in your keyword search results/ })
    .getByRole("row")
    .filter({ hasText: PLAY_DISCOVERED.title });

  await row.getByRole("button", { name: "Track" }).click();

  await expect(
    page.getByText(`Now tracking ${PLAY_DISCOVERED.title}`),
  ).toBeVisible();
});

test("a double click on Track sends one competitor add", async ({ page }) => {
  const adds: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request
        .url()
        .endsWith(`/api/backend/apps/${APP_GP_DETAIL.id}/competitors`)
    ) {
      adds.push(request.url());
    }
  });
  await page.goto(`/apps/${APP_GP_DETAIL.id}/competitors`);
  await page.waitForLoadState("networkidle");

  const row = page
    .getByRole("table", { name: /appearing in your keyword search results/ })
    .getByRole("row")
    .filter({ hasText: PLAY_DISCOVERED.title });

  await row.getByRole("button", { name: "Track" }).dblclick();

  await expect(
    page.getByText(`Now tracking ${PLAY_DISCOVERED.title}`).first(),
  ).toBeVisible();
  expect(adds).toHaveLength(1);
});

test("tracking a google play serp movers row adds the competitor", async ({
  page,
}) => {
  await page.goto(`/apps/${APP_GP_DETAIL.id}/rankings`);
  await page.waitForLoadState("networkidle");

  const row = page.getByRole("listitem").filter({ hasText: PLAY_MOVER.title });

  await row.getByRole("button", { name: "Track" }).click();

  await expect(
    page.getByText(`Now tracking ${PLAY_MOVER.title}`),
  ).toBeVisible();
});

test("tracking an app store discovery row keeps working outside the us", async ({
  page,
}) => {
  await page.goto(`/apps/${APP_1_DE_DETAIL.id}/competitors`);
  await page.waitForLoadState("networkidle");

  const row = page
    .getByRole("table", { name: /appearing in your keyword search results/ })
    .getByRole("row")
    .filter({ hasText: APPLE_DISCOVERED.title });

  await row.getByRole("button", { name: "Track" }).click();

  await expect(
    page.getByText(`Now tracking ${APPLE_DISCOVERED.title}`),
  ).toBeVisible();
});

test("the add competitor example names the store of the app in view", async ({
  page,
}) => {
  await page.goto(`/apps/${APP_GP_DETAIL.id}/competitors`);

  await openAddCompetitor(page);
  await expect(
    page.getByRole("textbox", { name: "Competitor name or Google Play URL" }),
  ).toHaveAttribute(
    "placeholder",
    "Focus Timer or https://play.google.com/store/apps/details?id=com.example.app",
  );

  await page.goto(`/apps/${APP_1_DE_DETAIL.id}/competitors`);

  await openAddCompetitor(page);
  await expect(
    page.getByRole("textbox", { name: "Competitor name or App Store URL" }),
  ).toHaveAttribute(
    "placeholder",
    "Focus Timer or https://apps.apple.com/us/app/name/id123456789",
  );
});

test("a competitor is found by name in the storefront of the app and added", async ({
  page,
}) => {
  const adds: unknown[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request
        .url()
        .endsWith(`/api/backend/apps/${APP_1_DE_DETAIL.id}/competitors`)
    ) {
      adds.push(request.postDataJSON());
    }
  });
  await page.goto(`/apps/${APP_1_DE_DETAIL.id}/competitors`);

  await openAddCompetitor(page);
  await page
    .getByRole("textbox", { name: "Competitor name or App Store URL" })
    .fill("focus");
  const results = page.getByRole("list", {
    name: "Results from App Store in Germany",
  });
  await results.getByRole("button", { name: /Focus Keeper/ }).click();

  await expect(page.getByText("Added Focus Keeper")).toBeVisible();
  expect(adds).toEqual([{ url: "987654321", country: "de" }]);
});

test("a competitor url still adds without a search", async ({ page }) => {
  const searches: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/backend/store/search")) {
      searches.push(request.url());
    }
  });
  await page.goto(`/apps/${APP_1_DE_DETAIL.id}/competitors`);

  const dialog = await openAddCompetitor(page);
  await page
    .getByRole("textbox", { name: "Competitor name or App Store URL" })
    .fill("https://apps.apple.com/de/app/rival/id555000997");
  await dialog.getByRole("button", { name: "Add competitor" }).click();

  await expect(page.getByText("Added 555000997")).toBeVisible();
  expect(searches).toEqual([]);
});

test("a competitor refusal goes away as soon as the value changes", async ({
  page,
}) => {
  const developerPage = "https://apps.apple.com/de/developer/rival/id555000997";
  await page.goto(`/apps/${APP_1_DE_DETAIL.id}/competitors`);
  const dialog = await openAddCompetitor(page);
  const field = page.getByRole("textbox", {
    name: "Competitor name or App Store URL",
  });

  await field.fill(developerPage);
  await dialog.getByRole("button", { name: "Add competitor" }).click();
  await expect(
    page.getByText(`Unrecognized store URL or id: ${developerPage}`),
  ).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");

  await field.fill("https://apps.apple.com/de/app/rival/id555000997");

  await expect(page.getByText(/^Unrecognized store URL or id/)).toHaveCount(0);
  await expect(field).toHaveAttribute("aria-invalid", "false");
  await expect(field).toBeFocused();
});

test("the discovery panel names the store its rows come from", async ({
  page,
}) => {
  await page.goto(`/apps/${APP_GP_DETAIL.id}/competitors`);

  await expect(
    page.getByRole("table", { name: /Untracked Google Play apps/ }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Apps you don’t track yet" })
      .getByText("Google Play", { exact: true }),
  ).toBeVisible();

  await page.goto(`/apps/${APP_1_DE_DETAIL.id}/competitors`);

  await expect(
    page.getByRole("table", { name: /Untracked App Store apps/ }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Apps you don’t track yet" })
      .getByText("App Store", { exact: true }),
  ).toBeVisible();
});

test("the discovery panel has a natural Chinese heading", async ({
  context,
  page,
}) => {
  await context.addCookies([
    { name: "asobeast_language", value: "zh-CN", url: "http://localhost:3000" },
  ]);
  await page.goto(`/apps/${APP_1_DE_DETAIL.id}/competitors`);
  await expect(
    page.getByRole("region", { name: "尚未跟踪的应用" }),
  ).toBeVisible();
});

test("the discovery table sorts by rating both ways and searches by name", async ({
  page,
}) => {
  await page.goto("/apps/app-1/competitors");
  await page.waitForLoadState("networkidle");
  const table = page.getByRole("table", {
    name: /appearing in your keyword search results/,
  });
  const rows = table.getByRole("row");
  await expect(rows.nth(1)).toContainText("Deep Work Sessions");

  const rating = table.getByRole("button", { name: "Rating", exact: true });
  await rating.click();
  await expect(page).toHaveURL(/appSort=rating/);
  await expect(rows.nth(1)).toContainText("Deep Work Sessions");
  await expect(
    rows.nth(1).locator("[data-grade]", { hasText: "Rating 4.7, strong" }),
  ).toHaveAttribute("data-grade", "strong");

  await rating.click();
  await expect(page).toHaveURL(/appDir=asc/);
  await expect(rows.nth(1)).toContainText("Tomato Clock");
  await expect(page).not.toHaveURL(/[?&]sort=/);

  await page.getByRole("textbox", { name: "Search apps" }).fill("deep");
  await expect(page).toHaveURL(/appQ=deep/);
  await expect(rows).toHaveCount(2);
  await expect(
    rows.nth(1).getByRole("button", { name: "Track" }),
  ).toBeVisible();
  await expect(page.getByText("1 of 2 apps")).toBeVisible();
});

test("a competitor name over the limit is explained and never searched", async ({
  page,
}) => {
  const searches: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/backend/store/search")) {
      searches.push(request.url());
    }
  });
  await page.goto(`/apps/${APP_1_DE_DETAIL.id}/competitors`);
  await openAddCompetitor(page);
  const field = page.getByRole("textbox", {
    name: "Competitor name or App Store URL",
  });

  await field.fill("a".repeat(81));

  await expect(
    page.getByText("Search with up to 80 characters. This name has 81."),
  ).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await page.waitForTimeout(700);
  expect(searches).toEqual([]);
});
