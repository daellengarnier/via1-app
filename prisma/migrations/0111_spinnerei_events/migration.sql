-- Spinnerei-Anlaesse fuer den Start (19.12.2026).
-- kulturspinnerei.ch liefert kein JSON-LD mehr, darum pflegen Admins die Anlaesse in der App.
CREATE TABLE IF NOT EXISTS "spinnerei_events" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3),
    "url" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "spinnerei_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "spinnerei_events_startAt_idx" ON "spinnerei_events"("startAt");

-- Die naechsten zwei bestaetigten Anlaesse (Zeiten in UTC, Bern = UTC+1 im Winter).
INSERT INTO "spinnerei_events" ("id", "title", "subtitle", "startAt", "endAt") VALUES
  ('seed_nemoralis_2027', 'Nemoralis', 'Fasnachtsnacht', '2027-02-13 22:00:00', '2027-02-14 05:00:00'),
  ('seed_rauschen_2027', 'Rauschen Dayrave', 'Daydance', '2027-03-20 13:00:00', '2027-03-20 23:00:00')
ON CONFLICT ("id") DO NOTHING;
