-- CreateTable
CREATE TABLE "LessonState" (
    "userId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "note" TEXT,
    "completed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "LessonState_pkey" PRIMARY KEY ("userId","lessonId")
);

-- CreateTable
CREATE TABLE "MessageRead" (
    "userId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "version" TEXT NOT NULL,

    CONSTRAINT "MessageRead_pkey" PRIMARY KEY ("userId","messageId","version")
);

-- CreateIndex
CREATE INDEX "LessonState_lessonId_idx" ON "LessonState"("lessonId");

-- AddForeignKey
ALTER TABLE "LessonState" ADD CONSTRAINT "LessonState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonState" ADD CONSTRAINT "LessonState_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageRead" ADD CONSTRAINT "MessageRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
