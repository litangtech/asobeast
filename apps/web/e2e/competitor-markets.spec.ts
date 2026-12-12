import { expect, test } from "./session.mts";

test("filters tracked competitors with visible market pills", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.context().addCookies([
    { name: "asobeast_language", value: "zh-CN", url: "http://localhost:3000" },
    {
      name: "e2e-competitor-markets",
      value: "1",
      url: "http://localhost:3000",
    },
  ]);
  await page.goto("/apps/app-1/competitors?gapCountry=kr");

  const tracked = page.getByRole("region", { name: "跟踪的竞品" });
  const markets = tracked.getByRole("group", { name: "竞品市场筛选" });
  const all = markets.getByRole("button", { name: "全部 3" });
  const korea = markets.getByRole("button", { name: "KR 2" });
  const us = markets.getByRole("button", { name: "US 2" });
  await expect(markets.getByRole("button").first()).toHaveAccessibleName(
    "全部 3",
  );
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(korea).toBeVisible();
  await expect(us).toBeVisible();

  await korea.click();
  await expect(korea).toHaveAttribute("aria-pressed", "true");
  await expect(tracked.getByText("Rival Focus", { exact: true })).toBeVisible();
  await expect(
    tracked.getByText("Korean Focus", { exact: true }),
  ).toBeVisible();
  await expect(tracked.getByText("Legacy Focus", { exact: true })).toHaveCount(
    0,
  );
  await expect(page).toHaveURL(/competitorMarket=kr/);
  await expect(page).toHaveURL(/gapCountry=kr/);

  await page.reload();
  await expect(korea).toHaveAttribute("aria-pressed", "true");
  await us.click();
  await expect(
    tracked.getByText("Legacy Focus", { exact: true }),
  ).toBeVisible();
  await expect(tracked.getByText("Korean Focus", { exact: true })).toHaveCount(
    0,
  );

  await all.click();
  await expect(
    tracked.getByText("Korean Focus", { exact: true }),
  ).toBeVisible();
  await expect(page).not.toHaveURL(/competitorMarket=/);
});

test("shows ratings only from the selected competitor market", async ({
  page,
}) => {
  await page.context().addCookies([
    { name: "asobeast_language", value: "zh-CN", url: "http://localhost:3000" },
    {
      name: "e2e-competitor-markets",
      value: "1",
      url: "http://localhost:3000",
    },
  ]);
  await page.goto("/apps/app-1/competitors?competitorMarket=kr");
  const tracked = page.getByRole("region", { name: "跟踪的竞品" });
  const own = tracked.getByRole("group", { name: "自家 App" });
  await expect(own.getByText("Focus Timer", { exact: true })).toBeVisible();
  await expect(own.getByText("★ 4.7 (860)", { exact: true })).toBeVisible();
  await expect(tracked.getByText("★ 4.1 (320)", { exact: true })).toBeVisible();
  expect(
    await tracked.getByText(/^(Focus Timer|Rival Focus)$/).allTextContents(),
  ).toEqual(["Focus Timer", "Rival Focus"]);
  await expect(
    tracked.getByText("暂无该市场评分", { exact: true }),
  ).toBeVisible();
  await expect(tracked.getByText(/12,000/)).toHaveCount(0);
  await tracked.getByRole("button", { name: "US 2" }).click();
  await expect(own.getByText("★ 4.8 (24,000)", { exact: true })).toBeVisible();
  await expect(own.getByText("★ 4.7 (860)", { exact: true })).toHaveCount(0);
  await expect(
    tracked.getByText("★ 4.5 (12,000)", { exact: true }),
  ).toHaveCount(2);
  await expect(tracked.getByText("★ 4.1 (320)", { exact: true })).toHaveCount(
    0,
  );
});

test("opens competitor details from the card in the appropriate market", async ({
  page,
}) => {
  await page.context().addCookies([
    {
      name: "e2e-competitor-markets",
      value: "1",
      url: "http://localhost:3000",
    },
  ]);
  await page.route("**/api/backend/store/product-listing?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    const country = query.get("country");
    return route.fulfill({
      json: {
        title: "Competitor listing",
        subtitle: null,
        shortDescription: null,
        description: `Listing ${query.get("storeAppId")} in ${country}`,
        releaseNotes: null,
        iconUrl: null,
        version: null,
        country,
        localization: null,
        capturedAt: new Date().toISOString(),
        source: "store",
      },
    });
  });

  await page.goto("/apps/app-1/competitors?competitorMarket=kr");
  const tracked = page.getByRole("region", {
    name: "Track the apps you rank against",
  });
  const name = tracked.getByRole("button", {
    name: "Rival Focus",
    exact: true,
  });
  await name.click();
  const dialog = page.getByRole("dialog", { name: "Product perspective" });
  await expect(dialog.getByText("Listing 777000020 in kr")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(name).toBeFocused();

  await tracked.getByRole("button", { name: "All competitors 3" }).click();
  const card = tracked.locator('[data-slot="card"]').filter({
    has: page.getByRole("button", { name: "Korean Focus", exact: true }),
  });
  await card.click({ position: { x: 30, y: 30 } });
  await expect(dialog.getByText("Listing 777000021 in kr")).toBeVisible();
  await expect(page).toHaveURL(/\/apps\/app-1\/competitors$/);

  await page.keyboard.press("Escape");
  await card.getByRole("button", { name: "Manage markets" }).click();
  await expect(
    page.getByRole("dialog", { name: "Manage markets" }),
  ).toBeVisible();
  await expect(dialog).toBeHidden();
});
