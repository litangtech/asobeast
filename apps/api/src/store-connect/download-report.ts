import { Prisma } from '@prisma/client';
import { reportLines } from './discovery-report';
import { dateOf } from './report-cells';
import { countryOfTerritory } from './territory-codes';

const COLUMNS = [
  'Date',
  'Download Type',
  'Device',
  'Territory',
  'Counts',
] as const;

const DOWNLOAD_TYPES = new Set(['first-time download', 'redownload']);
const IOS_DEVICE = /^(?:iphone|ipad|ipod)/i;
const DIGITS = /^\d{1,19}$/;

export class DownloadReportError extends Error {}

export interface DownloadReportDay {
  date: string;
  countries: Record<string, string>;
}

export async function pivotDownloadReport(
  raw: Buffer,
): Promise<DownloadReportDay[]> {
  const days = new Map<string, Map<string, bigint>>();
  let header: string[] | null = null;
  for await (const line of reportLines(raw)) {
    if (!line.trim()) continue;
    const cells = line.replace(/^\uFEFF/, '').split('\t');
    if (!header || cells.includes('Download Type')) {
      if (!COLUMNS.every((column) => cells.includes(column))) {
        throw new DownloadReportError(
          'The Apple downloads report is missing required columns',
        );
      }
      header = cells;
      continue;
    }
    const columns = header;
    const cell = (column: (typeof COLUMNS)[number]) =>
      cells[columns.indexOf(column)]?.trim() ?? '';
    const date = dateOf(cell('Date'));
    if (!date)
      throw new DownloadReportError(
        'The Apple downloads report contains an invalid date',
      );
    const totals = days.get(date) ?? new Map<string, bigint>();
    days.set(date, totals);
    if (
      !IOS_DEVICE.test(cell('Device')) ||
      !DOWNLOAD_TYPES.has(cell('Download Type').toLowerCase())
    )
      continue;

    const country = countryOfTerritory(cell('Territory'));
    if (!country) continue;
    const count = cell('Counts');
    if (!DIGITS.test(count)) {
      throw new DownloadReportError(
        'The Apple downloads report contains an invalid count',
      );
    }
    totals.set(country, (totals.get(country) ?? 0n) + BigInt(count));
  }

  if (!header)
    throw new DownloadReportError('The Apple downloads report is empty');
  return [...days].map(([date, totals]) => ({
    date,
    countries: Object.fromEntries(
      [...totals].map(([country, total]) => [country, String(total)]),
    ),
  }));
}

export function downloadUpserts(
  workspaceId: string,
  appId: string,
  processingDate: string,
  rows: DownloadReportDay[],
): Prisma.Sql[] {
  return rows.map(
    ({ date, countries }) => Prisma.sql`
    INSERT INTO "StoreDownloadDay" ("workspaceId", "appId", "date", "processingDate", "countries")
    VALUES (${workspaceId}, ${appId}, ${date}::date, ${processingDate}::date, ${JSON.stringify(countries)}::jsonb)
    ON CONFLICT ("appId", "date") DO UPDATE SET
      "processingDate" = EXCLUDED."processingDate",
      "countries" = EXCLUDED."countries"
    WHERE "StoreDownloadDay"."processingDate" <= EXCLUDED."processingDate"
  `,
  );
}
