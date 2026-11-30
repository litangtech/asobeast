import { gzipSync } from 'node:zlib';
import { downloadUpserts, pivotDownloadReport } from './download-report';

const header = 'Date\tApp Name\tDownload Type\tDevice\tTerritory\tCounts\n';

describe('App Store download reports', () => {
  it('sums only first time downloads and redownloads on iOS, by day and market', async () => {
    const gzip = gzipSync(
      header +
        [
          '2026-08-10\tApp\tFirst-time Download\tiPhone\tUSA\t13000',
          '2026-08-10\tApp\tRedownload\tiPad\tUS\t7000',
          '2026-08-10\tApp\tManual update\tiPhone\tUS\t90000',
          '2026-08-10\tApp\tFirst-time Download\tMac\tUS\t1000',
          '2026-08-10\tApp\tRedownload\tiPhone\tCN\t0',
          '2026-08-11\tApp\tAuto-update\tiPhone\tUS\t1200',
        ].join('\n') +
        '\n',
    );
    await expect(pivotDownloadReport(gzip)).resolves.toEqual([
      { date: '2026-08-10', countries: { us: '20000', cn: '0' } },
      { date: '2026-08-11', countries: {} },
    ]);
  });

  it('replaces rather than adds a corrected market partition and checks processing order', () => {
    const [statement] = downloadUpserts('workspace', 'app', '2026-08-13', [
      { date: '2026-08-10', countries: { us: '1' } },
    ]);
    expect(statement.sql).toContain('"countries" = EXCLUDED."countries"');
    expect(statement.sql).toContain(
      '"StoreDownloadDay"."processingDate" <= EXCLUDED."processingDate"',
    );
  });

  it('refuses incomplete report headers instead of inventing download counts', async () => {
    await expect(
      pivotDownloadReport(gzipSync('Date\tTerritory\n2026-08-10\tUS')),
    ).rejects.toThrow('missing required columns');
  });
});
