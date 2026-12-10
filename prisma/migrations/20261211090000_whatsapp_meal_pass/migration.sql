-- A meal pass statement sent on WhatsApp by hand (meals used and left, with a PDF)
ALTER TYPE "WaKind" ADD VALUE 'MEAL_PASS';

ALTER TABLE "WhatsAppMessage" ADD COLUMN "mealPassId" TEXT;

CREATE INDEX "WhatsAppMessage_mealPassId_idx" ON "WhatsAppMessage"("mealPassId");

ALTER TABLE "WhatsAppMessage" ADD CONSTRAINT "WhatsAppMessage_mealPassId_fkey" FOREIGN KEY ("mealPassId") REFERENCES "MealPass"("id") ON DELETE SET NULL ON UPDATE CASCADE;
