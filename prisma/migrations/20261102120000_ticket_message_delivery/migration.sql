-- Outbound replies saved while OUTBOUND_EMAIL_ENABLED is off are HELD: kept in
-- the ticket thread, never handed to Gmail.
CREATE TYPE "TicketMessageDelivery" AS ENUM ('SENT', 'HELD');

ALTER TABLE "TicketMessage" ADD COLUMN "delivery" "TicketMessageDelivery" NOT NULL DEFAULT 'SENT';
