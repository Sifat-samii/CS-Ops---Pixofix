ALTER TABLE "Conversation"
  ADD COLUMN "defaultStarred" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "ConversationMember"
  ADD COLUMN "starredOverride" BOOLEAN;
