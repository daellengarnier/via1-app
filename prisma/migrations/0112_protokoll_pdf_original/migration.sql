-- Sitzungsprotokolle: Original-PDF aufbewahren, wenn ein altes Protokoll
-- im neuen schlichten Design neu erzeugt wird. Nichts geht verloren.
ALTER TABLE "Sitzungsprotokoll" ADD COLUMN "pdfDataOriginal" TEXT;
