UPDATE "Conversation"
SET "autoAddMembers" = true
WHERE "type" = 'CHANNEL';

INSERT INTO "ConversationMember" ("id", "conversationId", "userId")
SELECT
  'cm_' || md5(c."id" || ':' || u."id"),
  c."id",
  u."id"
FROM "Conversation" c
CROSS JOIN "User" u
WHERE c."type" = 'CHANNEL'
  AND u."accountStatus" = 'ACTIVE'
ON CONFLICT ("conversationId", "userId") DO NOTHING;
