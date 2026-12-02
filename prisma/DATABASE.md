# 校园达人平台开发数据库

这个包可在空 PostgreSQL 数据库中重建此版本的完整表结构、约束、索引和迁移记录。附带一条虚构课程及其分类，可选导入。包内没有线上数据、账号、验证码或数据库凭据。

## 从空库开始

1. 准备一个专用的空 PostgreSQL 数据库，以及可在该库建表的账号。安装 Node.js 22。
2. 在终端设置环境变量 `DATABASE_URL`，指向自己的开发库。在仓库根目录或数据库包解压后的根目录运行以下命令。

```sh
npx --yes prisma@6.19.3 migrate deploy --schema prisma/schema.prisma
npx --yes prisma@6.19.3 migrate status --schema prisma/schema.prisma
```

3. 如需验证课程列表，运行以下命令。重复运行不会新增相同的记录。

```sh
npx --yes prisma@6.19.3 db execute --schema prisma/schema.prisma --file prisma/demo/course.sql
```

4. 在数据库客户端执行以下查询，预期查到一条课程且 `isSample` 为真。

```sql
SELECT "title", "isSample" FROM "Course" WHERE "id" = 'dbkit-demo-course';
```

在线上数据库执行迁移前，请单独备份并核对目标。这个开发包不能恢复线上用户、订单、课程文件或电子协议。
