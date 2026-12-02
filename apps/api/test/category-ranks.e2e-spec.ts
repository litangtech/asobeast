import { execSync } from 'child_process';
import { join } from 'path';
import { INestApplication, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient, Store } from '@prisma/client';
import {
  ApiErrorEnvelope,
  CategoryRankSeries,
  MarketCategoryRanks,
} from '@asobeast/shared';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { addDays, utcToday } from '../src/analytics/analytics.support';
import { testDb } from './helpers/test-db';
import { ownerAgent, useCookies } from './helpers/session';
import { obliterateQueues, settleBootRegistration } from './obliterate-queues';
import { DEFAULT_WORKSPACE_ID } from '../src/common/tenancy/default-workspace';
import { MarketCategoryRanksService } from '../src/category-ranks/market-category-ranks.service';
import { CategoryRanksService } from '../src/category-ranks/category-ranks.service';
import { StoreProviderRegistry } from '../src/store-providers/store-provider.registry';
import { StoreProvider } from '../src/store-providers/types';
import { asWorkspace } from './helpers/tenancy';

const OTHER_WORKSPACE = 'ws_category_other';

describe('CategoryRanksController (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;
  let api: Awaited<ReturnType<typeof ownerAgent>>;
  const topCharts = jest.fn();
  const registry = {
    get: () => ({ topCharts }) as unknown as StoreProvider,
  };

  beforeAll(async () => {
    execSync('pnpm prisma migrate deploy', {
      cwd: join(__dirname, '..'),
      env: process.env,
      stdio: 'ignore',
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(StoreProviderRegistry)
      .useValue(registry)
      .compile();

    app = moduleFixture.createNestApplication();
    useCookies(app);
    await app.init();
    await settleBootRegistration(app);

    prisma = testDb();
    await prisma.workspace.upsert({
      where: { id: DEFAULT_WORKSPACE_ID },
      update: {},
      create: { id: DEFAULT_WORKSPACE_ID, name: 'Default' },
    });
    await prisma.workspace.upsert({
      where: { id: OTHER_WORKSPACE },
      update: {},
      create: { id: OTHER_WORKSPACE, name: 'Other' },
    });
    api = await ownerAgent(app);
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "App", "Keyword" RESTART IDENTITY CASCADE',
    );
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { id: OTHER_WORKSPACE } });
    await prisma.$disconnect();
    await obliterateQueues(app);
    await app.close();
  });

  it('returns a 404 envelope for an unknown app id', async () => {
    const response = await api.get('/apps/missing/category-ranks').expect(404);

    const body = response.body as ApiErrorEnvelope;
    expect(body.statusCode).toBe(404);
    expect(body.path).toBe('/apps/missing/category-ranks');
    expect(typeof body.message).toBe('string');
  });

  it('reads each tracked market from its own shared chart capture', async () => {
    const id = 'market-category-app';
    const storeAppId = 'market-category-store';
    const store = Store.APP_STORE;
    const date = utcToday();
    const yesterday = addDays(date, -1);
    await prisma.app.create({
      data: {
        id,
        storeAppId,
        store,
        workspaceId: DEFAULT_WORKSPACE_ID,
        country: 'cn',
        snapshots: {
          create: [
            {
              title: 'Home',
              description: '',
              raw: { primaryGenreId: '6015', price: 0 },
            },
            {
              country: 'jp',
              title: 'Japan',
              description: '',
              capturedAt: date,
              raw: { primaryGenreId: '6015', price: 0 },
            },
            {
              country: 'jp',
              title: 'Old category in Japan',
              description: '',
              capturedAt: yesterday,
              raw: { primaryGenreId: '6007', price: 0 },
            },
            {
              country: 'au',
              title: 'Australia',
              description: '',
              raw: { primaryGenreId: '6007', price: 3 },
            },
          ],
        },
      },
    });
    await prisma.ratingGrowthMarket.createMany({
      data: ['jp', 'au', 'tw'].map((country) => ({
        appId: id,
        workspaceId: DEFAULT_WORKSPACE_ID,
        country,
      })),
    });
    await prisma.chartCapture.deleteMany({
      where: {
        date: { in: [date, yesterday] },
        store,
        device: 'iphone',
        OR: [
          { country: { in: ['cn', 'jp'] }, genre: '6015', collection: 'free' },
          { country: 'au', genre: '6007', collection: 'paid' },
        ],
      },
    });
    const key = {
      store,
      device: 'iphone',
      collection: 'free',
      genre: '6015',
      date,
    };
    await prisma.chartCapture.create({
      data: {
        ...key,
        country: 'cn',
        date: yesterday,
        depth: 100,
        entries: {
          create: { position: 72, storeAppId, title: 'Home yesterday' },
        },
      },
    });
    await prisma.chartCapture.create({
      data: {
        ...key,
        country: 'cn',
        depth: 100,
        entries: { create: { position: 88, storeAppId, title: 'Home' } },
      },
    });
    await prisma.chartCapture.create({
      data: {
        ...key,
        country: 'jp',
        depth: 100,
        entries: {
          create: { position: 100, storeAppId: 'other-app', title: 'Other' },
        },
      },
    });
    await prisma.chartCapture.create({
      data: {
        ...key,
        country: 'au',
        genre: '6007',
        collection: 'paid',
        depth: 100,
      },
    });

    await prisma.chartCapture.upsert({
      where: {
        store_country_collection_genre_device_date: {
          ...key,
          country: 'jp',
          collection: 'grossing',
        },
      },
      create: {
        ...key,
        collection: 'grossing',
        country: 'jp',
        depth: 200,
        entries: { create: { position: 128, storeAppId, title: 'Japan' } },
      },
      update: {},
    });

    const response = await api
      .get(`/apps/${id}/category-ranks/markets`)
      .expect(200);
    const body = response.body as MarketCategoryRanks;
    expect(body.markets).toMatchObject([
      {
        country: 'cn',
        chart: { collection: 'free', genre: '6015' },
        capture: { position: 88, depth: 100, listsNoApps: false },
      },
      {
        country: 'au',
        chart: { collection: 'paid', genre: '6007' },
        capture: { position: null, listsNoApps: true },
      },
      {
        country: 'jp',
        chart: { collection: 'free', genre: '6015' },
        capture: { position: null, depth: 100, listsNoApps: false },
        grossing: { position: 128, depth: 200 },
      },
      { country: 'tw', chart: null, capture: null },
    ]);
    const service = app.get(MarketCategoryRanksService);
    const scheduled = await asWorkspace(app, () =>
      service.buckets(
        ['cn', 'jp', 'au', 'tw'].map((country) => ({ id, country, store })),
      ),
    );
    expect(scheduled).toEqual([
      { store, country: 'jp', collection: 'free', genre: '6015' },
      { store, country: 'jp', collection: 'grossing', genre: '6015' },
      { store, country: 'au', collection: 'paid', genre: '6007' },
      { store, country: 'au', collection: 'grossing', genre: '6007' },
    ]);
  });

  it('groups category rank history by collection and genre', async () => {
    const you = await prisma.app.create({
      data: {
        workspaceId: DEFAULT_WORKSPACE_ID,
        store: Store.APP_STORE,
        storeAppId: 'self-store',
        country: 'us',
        name: 'You',
        snapshots: {
          create: {
            title: 'You',
            description: 'desc',
            raw: {
              primaryGenreId: '6007',
              primaryGenre: 'Productivity',
              price: 0,
            },
          },
        },
      },
    });
    await prisma.categoryRank.createMany({
      data: [
        {
          appId: you.id,
          date: addDays(utcToday(), -2),
          collection: 'free',
          genre: '6007',
          position: 12,
          depth: 100,
        },
        {
          appId: you.id,
          date: addDays(utcToday(), -1),
          collection: 'free',
          genre: '6007',
          position: 8,
          depth: 100,
        },
        {
          appId: you.id,
          date: addDays(utcToday(), -1),
          collection: 'free',
          genre: 'overall',
          position: null,
          depth: 100,
        },
      ],
    });

    const response = await api
      .get(`/apps/${you.id}/category-ranks`)
      .expect(200);

    const body = response.body as CategoryRankSeries;
    expect(body.series).toHaveLength(2);
    const category = body.series.find((item) => item.genre === '6007');
    expect(category).toMatchObject({
      collection: 'free',
      genreName: 'Productivity',
      current: 8,
      depth: 100,
    });
    expect(category?.points).toHaveLength(2);
    const overall = body.series.find((item) => item.genre === 'overall');
    expect(overall).toMatchObject({ genreName: 'Overall', current: null });
  });

  it.each([
    ['a start that is not on the calendar', { from: '2026-09-31' }],
    ['an end before the start', { from: '2026-09-15', to: '2026-09-01' }],
  ])('refuses a history window with %s', async (_case, query) => {
    const app = await prisma.app.create({
      data: {
        workspaceId: DEFAULT_WORKSPACE_ID,
        store: Store.APP_STORE,
        storeAppId: 'window-store',
        country: 'us',
        name: 'Window',
      },
    });

    await api.get(`/apps/${app.id}/category-ranks`).query(query).expect(400);
  });

  it("records the second workspace's positions without a store call", async () => {
    await prisma.$executeRawUnsafe('TRUNCATE TABLE "ChartCapture" CASCADE');
    topCharts.mockReset().mockResolvedValue([
      { storeAppId: 'other-1', title: 'Other' },
      { storeAppId: 'other-2', title: 'Other' },
      { storeAppId: 'first-store', title: 'First' },
    ]);
    const seed = (workspaceId: string, storeAppId: string) =>
      prisma.app.create({
        data: {
          workspaceId,
          store: Store.APP_STORE,
          storeAppId,
          country: 'us',
          name: storeAppId,
          snapshots: {
            create: {
              title: storeAppId,
              description: 'desc',
              raw: { primaryGenreId: '6007', price: 0 },
            },
          },
        },
      });
    const first = await seed(DEFAULT_WORKSPACE_ID, 'first-store');
    const second = await seed(OTHER_WORKSPACE, 'second-store');
    const ranks = app.get(CategoryRanksService);
    const check = (workspaceId: string) =>
      asWorkspace(
        app,
        () =>
          ranks.checkCategory(
            {
              collection: 'free',
              genre: '6007',
              country: 'us',
              store: 'APP_STORE',
              workspaceId,
            },
            true,
          ),
        workspaceId,
      );

    await check(DEFAULT_WORKSPACE_ID);
    await check(OTHER_WORKSPACE);

    expect(topCharts).toHaveBeenCalledTimes(1);
    const positions = await prisma.categoryRank.findMany({
      select: { appId: true, position: true, depth: true },
      orderBy: { appId: 'asc' },
    });
    expect(positions).toEqual(
      [
        { appId: first.id, position: 3, depth: 100 },
        { appId: second.id, position: null, depth: 100 },
      ].sort((a, b) => a.appId.localeCompare(b.appId)),
    );
    await expect(
      asWorkspace(app, () => ranks.history(second.id, {})),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
