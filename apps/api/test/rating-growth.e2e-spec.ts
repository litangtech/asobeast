import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { PrismaClient } from '@prisma/client';
import type {
  CompetitorItem,
  KeywordComparison,
  RatingGrowthEvent,
  RatingGrowthReport,
} from '@asobeast/shared';
import { DEFAULT_WORKSPACE_ID } from '../src/common/tenancy/default-workspace';
import { SecretBox } from '../src/common/crypto/secret-box';
import { SECRET_BOX } from '../src/store-connect/secret-box.provider';
import { AppModule } from '../src/app.module';
import { OWNER, ownerAgent, useCookies } from './helpers/session';
import { testDb } from './helpers/test-db';
import { obliterateQueues, settleBootRegistration } from './obliterate-queues';
import type { App } from 'supertest/types';

const calendar = (day: string) => new Date(day + 'T00:00:00.000Z');

describe('Rating growth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;
  let api: Awaited<ReturnType<typeof ownerAgent>>;
  let ownId: string;
  let rivalId: string;
  let otherId: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SECRET_BOX)
      .useValue(new SecretBox(Buffer.alloc(32, 42)))
      .compile();
    app = module.createNestApplication();
    useCookies(app);
    await app.init();
    await settleBootRegistration(app);
    prisma = testDb();
    await prisma.workspace.upsert({
      where: { id: DEFAULT_WORKSPACE_ID },
      update: {},
      create: { id: DEFAULT_WORKSPACE_ID },
    });
    api = await ownerAgent(app);
    const own = await prisma.app.create({
      data: {
        workspaceId: DEFAULT_WORKSPACE_ID,
        store: 'APP_STORE',
        storeAppId: '9012',
        name: 'Our app',
        country: 'us',
      },
    });
    ownId = own.id;
    const rival = await prisma.app.create({
      data: {
        workspaceId: DEFAULT_WORKSPACE_ID,
        store: 'APP_STORE',
        storeAppId: '9013',
        country: 'us',
        primaryAppId: ownId,
        isCompetitor: true,
      },
    });
    rivalId = rival.id;
    const other = await prisma.workspace.create({});
    otherId = (
      await prisma.app.create({
        data: {
          workspaceId: other.id,
          store: 'APP_STORE',
          storeAppId: '9012',
          country: 'us',
        },
      })
    ).id;
    await prisma.storeConnection.create({
      data: {
        workspaceId: DEFAULT_WORKSPACE_ID,
        store: 'APP_STORE',
        issuerId: 'ratings-fixture',
        keyId: 'test',
        keyFingerprint: 'test',
        credentialCiphertext: 'fixture-only',
      },
    });
    await prisma.appSnapshot.createMany({
      data: [
        { day: '2026-06-01', count: 10000, country: null },
        { day: '2026-06-02', count: 10500, country: null },
        { day: '2026-06-03', count: 10600, country: null },
        { day: '2026-06-01', count: 2000, country: 'cn' },
        { day: '2026-06-02', count: 2010, country: 'cn' },
      ].map(({ day, count, country }) => ({
        appId: ownId,
        country,
        title: 'Fixture',
        description: '',
        ratingAvg: 4.7,
        ratingCount: count,
        capturedAt: calendar(day),
        raw: { reviews: count, score: 4.7 },
      })),
    });
    await prisma.appSnapshot.create({
      data: {
        appId: ownId,
        title: 'Wrong source',
        description: '',
        ratingAvg: 4.7,
        ratingCount: 2,
        capturedAt: new Date('2026-06-02T23:00:00Z'),
        raw: { currentVersionReviews: 2 },
      },
    });
    await prisma.storeDownloadDay.create({
      data: {
        appId: ownId,
        workspaceId: DEFAULT_WORKSPACE_ID,
        date: calendar('2026-06-02'),
        processingDate: calendar('2026-06-04'),
        countries: { us: '50000', cn: '200' },
      },
    });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    if (app) {
      await obliterateQueues(app);
      await app.close();
    }
  });

  const period = 'from=2026-06-02&to=2026-06-02';

  it('reads competitor snapshots from the requested market without a home fallback', async () => {
    await prisma.appSnapshot.createMany({
      data: [
        {
          country: null,
          localization: null,
          ratingAvg: 4.8,
          ratingCount: 8000,
        },
        { country: 'kr', localization: null, ratingAvg: 4.1, ratingCount: 320 },
        {
          country: 'kr',
          localization: 'en-US',
          ratingAvg: 3.5,
          ratingCount: 10,
        },
      ].map((snapshot) => ({
        appId: rivalId,
        title: 'Rival',
        description: '',
        capturedAt: calendar('2026-06-03'),
        raw: {},
        ...snapshot,
      })),
    });
    const lookup = async (query = '') => {
      const response = await api
        .get(`/apps/${ownId}/competitors${query}`)
        .expect(200);
      return (response.body as CompetitorItem[]).find(
        (item) => item.id === rivalId,
      );
    };

    expect((await lookup())?.latestSnapshot).toMatchObject({
      country: 'us',
      ratingAvg: 4.8,
      ratingCount: 8000,
    });
    expect((await lookup('?country=us'))?.latestSnapshot).toMatchObject({
      country: 'us',
      ratingAvg: 4.8,
      ratingCount: 8000,
    });
    expect((await lookup('?country=kr'))?.latestSnapshot).toMatchObject({
      country: 'kr',
      ratingAvg: 4.1,
      ratingCount: 320,
    });
    expect((await lookup('?country=jp'))?.latestSnapshot).toBeNull();
  });

  it('shows assigned markets in the competitor library and preserves the legacy home market', async () => {
    const library = `/apps/${ownId}/competitors`;
    const binding = `/apps/${ownId}/rating-growth/competitors/${rivalId}`;
    const markets = async () => {
      const response = await api.get(library).expect(200);
      return (response.body as CompetitorItem[]).find(
        (item) => item.id === rivalId,
      )?.markets;
    };

    expect(await markets()).toEqual(['us']);
    await api.post(`${binding}?country=cn`).expect(204);
    expect(await markets()).toEqual(['cn', 'us']);
    await api.post(`${binding}?country=us`).expect(204);
    await api
      .patch(`${binding}?country=us`)
      .send({ active: false })
      .expect(204);
    expect(await markets()).toEqual(['cn', 'us']);
    await api.delete(`${binding}?country=us`).expect(204);
    expect(await markets()).toEqual(['cn']);
    await api.delete(`${binding}?country=cn`).expect(204);
    expect(await markets()).toEqual([]);
  });

  it('shares market changes between both pages and restricts keyword comparisons', async () => {
    const library = `/apps/${ownId}/competitors`;
    const market = (country: string) =>
      `${library}/${rivalId}/markets?country=${country}`;
    const report = (country: string) =>
      api
        .get(`/apps/${ownId}/rating-growth?${period}&country=${country}`)
        .expect(200);
    for (const country of ['us', 'kr']) {
      const keyword = await prisma.keyword.create({
        data: { text: 'timer', store: 'APP_STORE', country },
      });
      await prisma.trackedKeyword.create({
        data: { appId: ownId, keywordId: keyword.id, source: 'MANUAL' },
      });
      await prisma.keywordRanking.create({
        data: {
          workspaceId: DEFAULT_WORKSPACE_ID,
          appId: rivalId,
          keywordId: keyword.id,
          date: calendar('2026-06-02'),
          position: 2,
          depth: 100,
        },
      });
    }
    await api.post(market('kr')).expect(204);
    await api.post(market('us')).expect(204);
    expect((await report('kr')).body).toMatchObject({
      competitors: [{ id: rivalId }],
    });

    await api
      .delete(`/apps/${ownId}/rating-growth/competitors/${rivalId}?country=us`)
      .expect(204);
    expect((await api.get(library).expect(200)).body).toMatchObject([
      { id: rivalId, markets: ['kr'] },
    ]);
    expect((await report('us')).body).toMatchObject({ competitors: [] });

    const comparison = await api
      .get(`/apps/${ownId}/keywords/compare`)
      .expect(200);
    const { rows } = comparison.body as KeywordComparison;
    expect(rows.find(({ country }) => country === 'us')).toMatchObject({
      positions: { [rivalId]: null },
      gap: false,
      outOfMarket: [rivalId],
    });
    expect(rows.find(({ country }) => country === 'kr')).toMatchObject({
      positions: { [rivalId]: 2 },
      gap: true,
    });
    expect(
      await prisma.keywordRanking.count({ where: { appId: rivalId } }),
    ).toBe(2);
  });

  it('uses lifetime ratings and sums downloads only in the selected market', async () => {
    const us = await api
      .get(`/apps/${ownId}/rating-growth?${period}&country=us`)
      .expect(200);
    expect((us.body as RatingGrowthReport).own.current).toMatchObject({
      dpr: 100,
      netRatings: 500,
      downloads: 50000,
    });
    expect((us.body as RatingGrowthReport).own).toMatchObject({
      ratingAsOf: '2026-06-03',
      latestRatingCount: 10600,
    });
    const cn = await api
      .get(`/apps/${ownId}/rating-growth?${period}&country=cn`)
      .expect(200);
    expect((cn.body as RatingGrowthReport).own.current).toMatchObject({
      dpr: 20,
      netRatings: 10,
      downloads: 200,
    });
    await api
      .get(`/apps/${otherId}/rating-growth?${period}&country=us`)
      .expect(404);
  });

  it('binds competitors per market and keeps their history on removal', async () => {
    const binding = `/apps/${ownId}/rating-growth/competitors/${rivalId}?country=us`;
    await api.post(binding).expect(204);
    await api.patch(binding).send({ active: false }).expect(204);
    const own = await api
      .get(`/apps/${ownId}/rating-growth?${period}&country=us`)
      .expect(200);
    expect((own.body as RatingGrowthReport).competitors).toEqual([
      expect.objectContaining({ id: rivalId, active: false }),
    ]);
    const unfinished = await api
      .get(
        `/apps/${ownId}/rating-growth?from=2026-06-02&to=2026-06-03&country=us`,
      )
      .expect(200);
    const report = unfinished.body as RatingGrowthReport;
    expect(report.own.current.dpr).toBeNull();
    expect(report.own.rolling[7].range.to).toBe('2026-06-02');
    expect(report.competitors[0]?.rolling[7].range).toEqual(
      report.own.rolling[7].range,
    );
    const cn = await api
      .get(`/apps/${ownId}/rating-growth?${period}&country=cn`)
      .expect(200);
    expect((cn.body as RatingGrowthReport).competitors).toEqual([]);
    await api.delete(binding).expect(204);
    await api.post(binding).expect(204);
    expect(
      await prisma.app.findUnique({ where: { id: rivalId } }),
    ).not.toBeNull();
  });

  it('lets a member read without allowing market, event or collection changes', async () => {
    await prisma.user.updateMany({
      where: { email: OWNER.email },
      data: { role: 'member' },
    });
    try {
      await api
        .get(`/apps/${ownId}/rating-growth?${period}&country=us`)
        .expect(200);
      await api
        .post(`/apps/${ownId}/competitors/${rivalId}/markets?country=kr`)
        .expect(403);
      await api
        .post(`/apps/${ownId}/competitors`)
        .send({ url: '9013', country: 'kr' })
        .expect(403);
      await api
        .post(`/apps/${ownId}/rating-growth/events`)
        .send({ title: 'Blocked', type: 'release', start: '2026-06-02' })
        .expect(403);
      await api
        .post(`/apps/${ownId}/rating-growth/refresh`)
        .send({ country: 'us' })
        .expect(403);
    } finally {
      await prisma.user.updateMany({
        where: { email: OWNER.email },
        data: { role: 'owner' },
      });
    }
  });

  it('edits, applies and soft deletes a market event', async () => {
    const route = `/apps/${ownId}/rating-growth/events`;
    const response = await api
      .post(route)
      .send({
        title: 'Rating reset',
        type: 'ratingReset',
        start: '2026-06-02',
        country: 'us',
      })
      .expect(201);
    const { id } = response.body as RatingGrowthEvent;
    const event = `${route}/${id}`;
    await api
      .patch(event)
      .send({
        title: 'Confirmed reset',
        type: 'ratingReset',
        start: '2026-06-02',
        country: 'us',
      })
      .expect(200);
    const current = await api
      .get(`/apps/${ownId}/rating-growth?${period}&country=us`)
      .expect(200);
    const report = current.body as RatingGrowthReport;
    expect(report.own.current).toMatchObject({
      dpr: null,
      status: 'reset',
    });
    expect(report.events).toEqual([
      expect.objectContaining({ title: 'Confirmed reset' }),
    ]);
    await api.delete(event).expect(204);
    expect(
      (
        await prisma.ratingGrowthEvent.findUnique({
          where: { id },
        })
      )?.deletedAt,
    ).not.toBeNull();
  });
});
