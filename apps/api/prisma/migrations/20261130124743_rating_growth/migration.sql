BEGIN;

-- AlterTable
ALTER TABLE "StoreReportRequest" ADD COLUMN     "downloadLastProcessingDate" DATE,
ADD COLUMN     "downloadReportId" TEXT;

-- CreateTable
CREATE TABLE "StoreDownloadDay" (
    "appId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "processingDate" DATE NOT NULL,
    "countries" JSONB NOT NULL,

    CONSTRAINT "StoreDownloadDay_pkey" PRIMARY KEY ("appId","date")
);

-- CreateTable
CREATE TABLE "RatingGrowthMarket" (
    "appId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RatingGrowthMarket_pkey" PRIMARY KEY ("appId","country")
);

-- CreateTable
CREATE TABLE "RatingGrowthCompetitor" (
    "appId" TEXT NOT NULL,
    "competitorId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "trackedSince" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "RatingGrowthCompetitor_pkey" PRIMARY KEY ("appId","country","competitorId")
);

-- CreateTable
CREATE TABLE "RatingGrowthEvent" (
    "id" TEXT NOT NULL,
    "appId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "country" TEXT,
    "title" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "start" DATE NOT NULL,
    "end" DATE,
    "version" TEXT,
    "notes" TEXT,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "RatingGrowthEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StoreDownloadDay_workspaceId_idx" ON "StoreDownloadDay"("workspaceId");

-- CreateIndex
CREATE INDEX "RatingGrowthMarket_workspaceId_idx" ON "RatingGrowthMarket"("workspaceId");

-- CreateIndex
CREATE INDEX "RatingGrowthCompetitor_competitorId_workspaceId_idx" ON "RatingGrowthCompetitor"("competitorId", "workspaceId");

-- CreateIndex
CREATE INDEX "RatingGrowthCompetitor_workspaceId_idx" ON "RatingGrowthCompetitor"("workspaceId");

-- CreateIndex
CREATE INDEX "RatingGrowthEvent_appId_start_idx" ON "RatingGrowthEvent"("appId", "start");

-- CreateIndex
CREATE INDEX "RatingGrowthEvent_workspaceId_idx" ON "RatingGrowthEvent"("workspaceId");

-- AddForeignKey
ALTER TABLE "StoreDownloadDay" ADD CONSTRAINT "StoreDownloadDay_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreDownloadDay" ADD CONSTRAINT "StoreDownloadDay_appId_workspaceId_fkey" FOREIGN KEY ("appId", "workspaceId") REFERENCES "App"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingGrowthMarket" ADD CONSTRAINT "RatingGrowthMarket_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingGrowthMarket" ADD CONSTRAINT "RatingGrowthMarket_appId_workspaceId_fkey" FOREIGN KEY ("appId", "workspaceId") REFERENCES "App"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingGrowthCompetitor" ADD CONSTRAINT "RatingGrowthCompetitor_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingGrowthCompetitor" ADD CONSTRAINT "RatingGrowthCompetitor_appId_workspaceId_fkey" FOREIGN KEY ("appId", "workspaceId") REFERENCES "App"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingGrowthCompetitor" ADD CONSTRAINT "RatingGrowthCompetitor_competitorId_workspaceId_fkey" FOREIGN KEY ("competitorId", "workspaceId") REFERENCES "App"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingGrowthEvent" ADD CONSTRAINT "RatingGrowthEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingGrowthEvent" ADD CONSTRAINT "RatingGrowthEvent_appId_workspaceId_fkey" FOREIGN KEY ("appId", "workspaceId") REFERENCES "App"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;

GRANT SELECT, INSERT, UPDATE, DELETE ON "StoreDownloadDay" TO asobeast_app;

ALTER TABLE "StoreDownloadDay" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StoreDownloadDay" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "StoreDownloadDay"
  USING (app_tenancy_bypassed() OR "workspaceId" = app_current_workspace());

GRANT SELECT, INSERT, UPDATE, DELETE ON "RatingGrowthMarket" TO asobeast_app;

ALTER TABLE "RatingGrowthMarket" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RatingGrowthMarket" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "RatingGrowthMarket"
  USING (app_tenancy_bypassed() OR "workspaceId" = app_current_workspace());

GRANT SELECT, INSERT, UPDATE, DELETE ON "RatingGrowthCompetitor" TO asobeast_app;

ALTER TABLE "RatingGrowthCompetitor" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RatingGrowthCompetitor" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "RatingGrowthCompetitor"
  USING (app_tenancy_bypassed() OR "workspaceId" = app_current_workspace());

GRANT SELECT, INSERT, UPDATE, DELETE ON "RatingGrowthEvent" TO asobeast_app;

ALTER TABLE "RatingGrowthEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RatingGrowthEvent" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "RatingGrowthEvent"
  USING (app_tenancy_bypassed() OR "workspaceId" = app_current_workspace());

COMMIT;
