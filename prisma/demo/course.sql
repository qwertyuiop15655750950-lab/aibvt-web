-- Synthetic fixture for an isolated development database.
BEGIN;
INSERT INTO "Category" ("id", "name", "scope", "sort")
VALUES ('dbkit-demo-category', '示例课程分类', 'course', 0)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "Course" ("id", "categoryId", "title", "summary", "status", "isSample", "updatedAt")
VALUES ('dbkit-demo-course', 'dbkit-demo-category', '示例课：校园内容创作入门',
        '仅用于检查数据库导入和课程列表。', 'published', true, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
COMMIT;
