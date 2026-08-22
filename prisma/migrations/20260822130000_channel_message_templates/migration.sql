-- CreateTable
CREATE TABLE "ConversationTemplate" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConversationTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConversationTemplate_conversationId_idx" ON "ConversationTemplate"("conversationId");

-- CreateIndex
CREATE UNIQUE INDEX "ConversationTemplate_conversationId_title_key" ON "ConversationTemplate"("conversationId", "title");

-- AddForeignKey
ALTER TABLE "ConversationTemplate" ADD CONSTRAINT "ConversationTemplate_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConversationTemplate" ADD CONSTRAINT "ConversationTemplate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
