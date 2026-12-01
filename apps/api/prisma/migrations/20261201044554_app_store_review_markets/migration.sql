BEGIN;

SET LOCAL row_security = off;

ALTER TABLE "Review" ADD COLUMN "country" TEXT;

UPDATE "Review" AS review
SET "country" = app."country"
FROM "App" AS app
WHERE review."appId" = app."id" AND app."store" = 'APP_STORE';

CREATE INDEX "Review_appId_country_reviewedAt_idx" ON "Review"("appId", "country", "reviewedAt");

COMMIT;
