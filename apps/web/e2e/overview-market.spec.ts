import type { Page } from "@playwright/test";
import { settled } from "./page-errors.mts";
import { expect, test } from "./session.mts";

const SWITCHER = "Market";
const ALL = "All markets";
const HOME = "US · United States (home)";
const POLAND = "PL · Poland";

const card = (page: Page, label: string) =>
  page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText(label, { exact: true }) });

const pickMarket = async (page: Page, name: string) => {
  await page.getByRole("combobox", { name: SWITCHER }).click();
  await page.getByRole("option", { name }).click();
};

test("shows the primary category rank and chart depth side by side", async ({
  page,
}) => {
  await page.goto("/apps/app-1");
  const ranks = card(page, "Category ranks by market");
  const home = ranks.getByRole("row", { name: /United States/ });
  const abroad = ranks.getByRole("row", { name: /Poland/ });
  await expect(home).toContainText("Finance");
  await expect(home.getByRole("link", { name: "#88" })).toHaveAttribute(
    "href",
    /country=us.*genre=6015.*collection=free.*date=2026-11-30/,
  );
  await expect(abroad.getByRole("link", { name: ">100" })).toHaveAttribute(
    "href",
    /country=pl/,
  );
  await expect(abroad.getByRole("link", { name: "#128" })).toHaveAttribute(
    "href",
    /country=pl.*collection=grossing/,
  );
  await expect(ranks.getByRole("row", { name: /Japan/ })).toContainText(
    "Not captured yet",
  );
});

test("shows the overview while the category ranks request is pending", async ({
  page,
}) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/backend/apps/app-1/category-ranks/markets",
    async (route) => {
      await held;
      await route.continue();
    },
  );

  const request = page.waitForRequest(
    "**/api/backend/apps/app-1/category-ranks/markets",
  );
  try {
    await page.goto("/apps/app-1");
    await request;
    await expect(page.getByRole("combobox", { name: SWITCHER })).toHaveText(
      ALL,
    );
    await expect(card(page, "Visibility · All markets")).toContainText("62");
    await expect(
      card(page, "Category ranks by market").getByRole("table"),
    ).toHaveCount(0);
  } finally {
    release();
  }
  await expect(
    card(page, "Category ranks by market").getByRole("table"),
  ).toBeVisible();
});

test("counts every market until a market is chosen", async ({ page }) => {
  await page.goto("/apps/app-1");

  const switcher = page.getByRole("combobox", { name: SWITCHER });
  await expect(switcher).toHaveText(ALL);
  await expect(card(page, "Visibility · All markets")).toContainText("62");
  await expect(card(page, "Tracked keywords · All markets")).toContainText("5");
  await switcher.click();
  await expect(page.getByRole("option")).toHaveText([ALL, HOME, POLAND]);
});

test("narrows the numbers to the selected market", async ({ page }) => {
  await page.goto("/apps/app-1");
  const history = page.waitForRequest(
    /\/apps\/app-1\/visibility-history\?.*country=pl/,
  );
  const distribution = page.waitForRequest(
    /\/apps\/app-1\/rank-distribution-history\?.*country=pl/,
  );

  await pickMarket(page, POLAND);

  await expect(page).toHaveURL(/market=pl/);
  await expect(card(page, "Visibility · PL")).toContainText("19");
  await expect(card(page, "Tracked keywords · PL")).toContainText("2");
  await history;
  await distribution;
});

test("offers the home market as a choice of its own", async ({ page }) => {
  await page.goto("/apps/app-1");

  await pickMarket(page, HOME);

  await expect(page).toHaveURL(/market=us/);
  await expect(card(page, "Visibility · US")).toContainText("71");
  await expect(card(page, "Tracked keywords · US")).toContainText("3");
});

test("returns to every market", async ({ page }) => {
  await page.goto("/apps/app-1?market=pl");

  await pickMarket(page, ALL);

  await expect(page).not.toHaveURL(/market=/);
  await expect(card(page, "Visibility · All markets")).toContainText("62");
});

for (const [market, label, scope, visibility] of [
  ["pl", POLAND, "PL", "19"],
  ["us", HOME, "US", "71"],
]) {
  test(`renders ${market} in the server response and hydrates it`, async ({
    page,
  }) => {
    const refetched: string[] = [];
    page.on("request", (request) => {
      if (/\/apps\/app-1\/summary/.test(request.url())) {
        refetched.push(request.url());
      }
    });

    const errors = await settled(page, `/apps/app-1?market=${market}`);

    await expect(page.getByRole("combobox", { name: SWITCHER })).toHaveText(
      label,
    );
    await expect(card(page, `Visibility · ${scope}`)).toContainText(visibility);
    expect(refetched).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("keeps the numbers on screen while the next market loads", async ({
  page,
}) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/apps\/app-1\/summary\?country=pl$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/apps/app-1");

  await pickMarket(page, POLAND);

  await expect(page.getByRole("combobox", { name: SWITCHER })).toHaveText(
    POLAND,
  );
  const previous = card(page, "Visibility · All markets");
  await expect(previous).toBeVisible();
  await expect(previous).toContainText("62");
  release();
  await expect(card(page, "Visibility · PL")).toBeVisible();
});

test("names no market on the cards of an app with one listing", async ({
  page,
}) => {
  await page.goto("/apps/app-2");

  await expect(card(page, "Visibility").first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: SWITCHER })).toHaveCount(0);
});

test("shows the selected market chart and lets the trend switch markets", async ({
  page,
}) => {
  await page.goto("/apps/app-1?market=pl");

  await expect(
    card(page, "Metadata coverage").getByText(
      "All markets, judged against the home listing",
    ),
  ).toBeVisible();
  const trend = card(page, "Top charts position");
  await expect(trend.getByText("Category ranks · Poland")).toBeVisible();
  const rank = trend.getByRole("link", { name: /#128/ });
  await expect(rank).toHaveAttribute("href", /country=pl.*collection=grossing/);
  const markets = trend.getByRole("group", { name: "Category chart market" });
  await markets.getByRole("button", { name: "JP" }).click();
  await expect(page).toHaveURL(/categoryMarket=jp/);
  await expect(trend.getByText("No category captures yet")).toBeVisible();
  await expect(rank).toHaveCount(0);
  await markets.getByRole("button", { name: "US" }).click();
  await expect(trend.getByText("Category ranks · United States")).toBeVisible();
  await expect(trend.getByRole("link").first()).toHaveAttribute(
    "href",
    /country=us/,
  );
});

test("compares category chart lines across tracked regions", async ({
  page,
}) => {
  await page.route(/\/api\/backend\/apps\/app-1\/category-ranks\?/, (route) => {
    const country = new URL(route.request().url()).searchParams.get("country");
    const position = country === "pl" ? 70 : 88;
    const series = (collection: "free" | "grossing", current: number) => ({
      collection,
      genre: "6015",
      genreName: "Finance",
      current,
      depth: 200,
      points: [
        { date: "2026-11-29", position: current + 5 },
        { date: "2026-11-30", position: current },
      ],
    });

    return route.fulfill({
      json: {
        series:
          country === "jp"
            ? []
            : [series("free", position), series("grossing", position + 40)],
      },
    });
  });

  await page.goto("/apps/app-1?market=pl&categoryMarket=jp");
  const trend = card(page, "Top charts position");
  const markets = trend.getByRole("group", { name: "Category chart market" });
  const compare = markets.getByRole("button", { name: "All regions" });
  await compare.click();
  await expect(compare).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/market=pl&categoryMarket=all/);

  const chart = trend.getByRole("region", {
    name: "Category chart position over time",
  });
  const legend = chart.getByRole("list", { name: "Charted series" });
  await expect(legend.getByText("United States")).toBeVisible();
  await expect(legend.getByText("Poland")).toBeVisible();
  await expect(legend.getByRole("listitem")).toHaveCount(2);
  await expect(chart.locator(".recharts-line-curve")).toHaveCount(2);

  const grossing = trend.getByRole("tab", { name: "Grossing chart" });
  await grossing.click();
  await expect(grossing).toHaveAttribute("aria-selected", "true");
  await expect(chart.locator(".recharts-line-curve")).toHaveCount(2);

  await page.reload();
  await expect(compare).toHaveAttribute("aria-pressed", "true");
  await expect(legend.getByRole("listitem")).toHaveCount(2);

  await markets.getByRole("button", { name: "JP" }).click();
  await expect(trend.getByText("Category ranks · Japan")).toBeVisible();
  await expect(trend.getByText("No category captures yet")).toBeVisible();
});

test("links the keyword discoveries of the scoped market", async ({ page }) => {
  await page.goto("/apps/app-1");

  const tracked = card(page, "Tracked keywords · All markets");
  await expect(
    tracked.getByRole("link", {
      name: "11 keyword discoveries, 4 where you already rank",
    }),
  ).toHaveAttribute("href", "/apps/app-1/keywords?tab=discovered");

  await pickMarket(page, POLAND);

  await expect(
    card(page, "Tracked keywords · PL").getByRole("link", {
      name: "2 keyword discoveries, 1 where you already rank",
    }),
  ).toHaveAttribute("href", "/apps/app-1/keywords?tab=discovered&country=pl");
});
