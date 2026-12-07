import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import {
  addUtcDays,
  type RatingGrowthEvent,
  type RatingGrowthMeasurement,
  type RatingGrowthReport,
} from "@asobeast/shared";
import { expect, test } from "./session.mts";

const route = "**/api/backend/apps/app-1/rating-growth**";
const to = "2026-06-08";
const from = "2026-06-01";

test("adds an existing competitor through the shared market picker", async ({
  page,
}) => {
  await interceptGrowth(page);
  await page.route(
    "**/api/backend/apps/app-1/competitors/comp-1/markets?*",
    (route) => route.fulfill({ status: 204 }),
  );
  await page.goto(
    `/apps/app-1/rating-growth?range=custom&from=${from}&to=${to}&country=kr`,
  );
  await page
    .getByRole("button", { name: "Add competitor", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Add competitor" });
  const market = dialog.getByRole("combobox", { name: "Competitor market" });
  await expect(market).toHaveText("South Korea");
  await market.click();
  const search = page.getByRole("combobox", {
    name: "Search by market name or code",
  });
  await search.fill("no-match-market");
  await expect(page.getByText("No matching markets")).toBeVisible();
  await search.fill("韩国");
  await page.getByRole("option", { name: "KR South Korea" }).click();
  await dialog.getByRole("combobox", { name: "Competitor library" }).click();
  await page.getByRole("option", { name: "Rival Focus" }).click();
  const added = page.waitForRequest(
    (request) =>
      request.method() === "POST" &&
      request.url().endsWith("/competitors/comp-1/markets?country=kr"),
  );
  await dialog.getByRole("button", { name: "Track in this market" }).click();
  await added;
  await expect(page.getByText("Competitor added to market")).toBeVisible();
});

function measurement(date: string, index: number): RatingGrowthMeasurement {
  return {
    range: { from: date, to: date },
    dpr: 32.5 + index,
    downloads: 5000,
    netRatings: 154 - index,
    ratingsPerThousand: 30,
    averageRating: 4.8,
    ratingCount: 26000 + index,
    downloadDays: 1,
    ratingDays: 1,
    ratingBoundaryComplete: true,
    status: "valid",
    lowSample: false,
    zeroDownloads: false,
  };
}

async function interceptGrowth(page: Page, compare = false) {
  const events: RatingGrowthEvent[] = compare
    ? [
        {
          id: "example-event",
          type: "ratingPrompt",
          title: "Updated the rating prompt",
          start: "2026-06-04",
          end: null,
          country: "cn",
          notes: null,
          version: null,
          createdBy: "owner",
          updatedAt: "2026-06-04T01:00:00Z",
        },
      ]
    : [];
  await page.route(route, async (intercept) => {
    const request = intercept.request();
    const url = new URL(request.url());
    if (request.method() === "POST" && url.pathname.endsWith("/events")) {
      const event = {
        ...request.postDataJSON(),
        id: "test-event",
        createdBy: "owner",
        updatedAt: "2026-06-08T01:00:00Z",
      };
      events.push(event);
      return intercept.fulfill({ status: 201, json: event });
    }
    const points = Array.from({ length: 8 }, (_, index) => {
      const date = addUtcDays(from, index);
      const daily = measurement(date, index);
      return {
        date,
        week: { from, to },
        daily,
        weekly: null,
        rolling: daily,
        observedAt: null,
        ratingChange: null,
      } as const;
    });
    const current = {
      ...measurement(to, 0),
      range: { from, to },
      downloadDays: 8,
      ratingDays: 8,
    };
    const own = {
      id: "app-1",
      name: "Focus Timer",
      storeAppId: "123",
      iconUrl: null,
      active: true,
      isOwn: true,
      unavailable: false,
      trackedSince: null,
      ratingAsOf: to,
      downloadAsOf: to,
      latestRatingCount: 26809,
      current,
      previous: measurement(from, 4),
      points,
      rolling: { 7: current, 30: current, 90: current },
    };
    const report: RatingGrowthReport = {
      country: url.searchParams.get("country") ?? "cn",
      requestedRange: { from, to },
      snapshots: "appStore",
      downloads: "appStoreConnect",
      own,
      enrolled: false,
      competitors: compare
        ? [
            {
              ...own,
              id: "rival-1",
              name: "Study Timer",
              storeAppId: "456",
              isOwn: false,
              trackedSince: from,
              downloadAsOf: null,
              latestRatingCount: 42000,
              current: rivalMeasurement(current),
              previous: rivalMeasurement(own.previous),
              points: points.map((point) => ({
                ...point,
                daily: rivalMeasurement(point.daily),
                rolling: rivalMeasurement(point.rolling),
              })),
              rolling: {
                7: rivalMeasurement(current),
                30: rivalMeasurement(current),
                90: rivalMeasurement(current),
              },
            },
          ]
        : [],
      availableCompetitors: [],
      events,
    };
    return intercept.fulfill({ status: 200, json: report });
  });
}

function rivalMeasurement(
  source: RatingGrowthMeasurement,
): RatingGrowthMeasurement {
  return {
    ...source,
    downloads: null,
    downloadDays: 0,
    netRatings: (source.netRatings ?? 0) * 2,
    ratingCount: (source.ratingCount ?? 0) + 16000,
    dpr: null,
    ratingsPerThousand: null,
    status: "noCompetitorDownloads",
  };
}

test("rating growth uses one metric chart, keeps the date range and exports it", async ({
  page,
}) => {
  await interceptGrowth(page);
  await page.goto(
    `/apps/app-1/rating-growth?range=custom&from=${from}&to=${to}&country=cn`,
  );
  await expect(
    page.getByRole("heading", { name: "Rating growth", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "DPR", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "7 days", exact: true }).click();
  await expect(page).toHaveURL(/growthWindow=7/);
  await expect(page).toHaveURL(/from=2026-06-01/);
  await page
    .getByRole("group", { name: "Rating growth metrics" })
    .getByRole("button", { name: /Net new ratings/ })
    .click();
  await expect(
    page.getByRole("region", { name: "Net new ratings", exact: true }).first(),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toContain("rating-growth");
  const csv = await readFile(await file.path(), "utf8");
  expect(csv).toContain("2026-06-01");
  expect(csv).toContain("Focus Timer");
});

test("an owner can record an event on the narrow growth page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  await interceptGrowth(page);
  await page.goto(
    `/apps/app-1/rating-growth?range=custom&from=${from}&to=${to}&country=cn`,
  );
  const record = page.getByRole("button", { name: "Record event" });
  await record.click();
  const editor = page.getByRole("dialog", { name: "Record event" });
  await editor.getByLabel("Title", { exact: true }).fill("Asked for ratings");
  await editor.getByLabel("Start date").fill(to);
  await editor.getByRole("button", { name: "Save event" }).click();
  await expect(
    page.getByRole("button", { name: "Asked for ratings", exact: true }),
  ).toBeVisible();
  await expect(record).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  if (process.env.DPR_SCREENSHOT_DIR)
    await page.screenshot({
      path: `${process.env.DPR_SCREENSHOT_DIR}/rating-growth-mobile.png`,
      fullPage: true,
    });
});

test("renders the desktop rating growth report", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 950 });
  await interceptGrowth(page, true);
  await page.goto(
    `/apps/app-1/rating-growth?range=custom&from=${from}&to=${to}&country=cn`,
  );
  await expect(
    page.getByRole("region", { name: "DPR", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Catch-up calculator" }),
  ).toBeVisible();
  await expect(page.getByRole("row", { name: /Study Timer/ })).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Updated the rating prompt",
      exact: true,
    }),
  ).toBeVisible();
  if (process.env.DPR_SCREENSHOT_DIR)
    await page.screenshot({
      path: `${process.env.DPR_SCREENSHOT_DIR}/rating-growth-desktop.png`,
      fullPage: true,
    });
});
