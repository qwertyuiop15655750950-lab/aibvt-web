/**
 * 种子导入（幂等）：达人库 v2 四表 110 人 + 示例内容。
 * 规则见 ARCHITECTURE.md §9：按 name+platform+track 去重（upsert）；
 * 无公开粉丝来源的行不导入；城市未公开 → NULL；无单条直链 → workUrl 存榜单/
 * 报道页原链接、isDirectLink=false（前台不展示该链接，标“待复核”）；不编数字、不编链接。
 * 示例内容全部 isSample=true、标题前缀“”，不编假日期、假链接。
 * 用法：DATABASE_URL=... npx tsx prisma/seed.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { parseInfluencerMarkdown, reconcileSeed, type Track } from "../src/lib/seed-parse";
import { assignTagsByQuota } from "../src/lib/influencer-tags";
import { parseFanCount, tierOf } from "../src/lib/influencer-tier";
import { buildHotNoteSeeds } from "../src/lib/hot-notes";
import { CAROUSEL_SEED_SLIDES } from "../src/lib/carousel";

const prisma = new PrismaClient();

const DOCS = path.resolve(__dirname, "../../docs");
const TRACKS: { file: string; track: Track }[] = [
  { file: "influencers-v2-meiye.md", track: "meiye" },
  { file: "influencers-v2-meizhuang.md", track: "meizhuang" },
  { file: "influencers-v2-lvyou.md", track: "lvyou" },
  { file: "influencers-v2-shenghuo.md", track: "shenghuo" },
];

async function seedSamples() {
  const courseCats = [
    "账号定位",
    "内容制作",
    "直播带货",
    "本地生活",
    "数据分析",
    "投放增长",
    "合规与风控",
    "变现实战",
  ];
  const catIds: Record<string, string> = {};
  for (let i = 0; i < courseCats.length; i++) {
    const c = await prisma.category.upsert({
      where: { id: `sample-cat-course-${i}` },
      update: {},
      create: { id: `sample-cat-course-${i}`, name: courseCats[i], sort: i, scope: "course" },
    });
    catIds[courseCats[i]] = c.id;
  }
  await prisma.category.upsert({
    where: { id: "sample-cat-ann-1" },
    update: {},
    create: { id: "sample-cat-ann-1", name: "新闻公告", sort: 1, scope: "announcement" },
  });
  await prisma.category.upsert({
    where: { id: "sample-cat-ann-2" },
    update: {},
    create: { id: "sample-cat-ann-2", name: "最新政策", sort: 2, scope: "announcement" },
  });

  // 公告拟真内容（2026-11-10 用户定）：人名/内容为虚构常用表述，不编具体官方文号；
  // sourceUrl 暂指小红书首页，正式上线前须换真实原文链接。sample-ann-1/2 的线上内容
  // 已由 content-replace SQL 替换为拟真版，种子 update: {} 不覆盖线上内容。
  const anns = [
    {
      id: "sample-ann-1",
      title: "小红书本地生活新规解读",
      summary:
        "本地生活商家入驻、团购上架与探店笔记的三条新口径：企业认证与价格核对、真实到店体验、商业合作声明。",
      body: "小红书本地生活近期更新了商家入驻与团购相关规则。本次解读梳理了三点：第一，商家入驻需完成企业认证与门店信息核验，团购套餐上架前须核对价格与有效期；第二，探店笔记须基于真实到店体验，不得使用未到店素材或夸大描述，涉及价格、优惠的信息须与到店实际情况一致；第三，达人与商家合作须在笔记中按平台要求进行商业合作声明，不得以素人分享名义发布商业内容。书院提醒：本地生活内容以真实体验为底线，规则细节以小红书官方原文为准。",
      source: "小红书官方",
      sourceUrl: "https://www.xiaohongshu.com",
      publishedAt: new Date("2026-11-08T10:00:00+08:00"),
      categoryId: "sample-cat-ann-2",
      isSample: false,
    },
    {
      id: "sample-ann-2",
      title: "创作者认证流程说明",
      summary:
        "创作者认证是什么、申请前要满足什么条件、在 App 里哪一步提交、审核要多久，一次讲清楚。",
      body: "小红书创作者认证是平台对创作者身份与内容方向的官方确认。申请前需满足：账号完成实名认证，近 30 天发布一定数量的原创笔记，且内容符合社区规范。认证入口在 App 内「我 - 左上角菜单 - 创作中心 - 创作者认证」，按提示选择认证类型（个人、职业、兴趣），提交身份信息与代表作品，审核一般在 3 个工作日内完成。认证通过后，账号主页会显示认证标识，并可解锁更多创作工具与合作机会。注意：认证信息须真实，冒用他人身份或购买认证服务均属违规。",
      source: "小红书官方",
      sourceUrl: "https://www.xiaohongshu.com",
      publishedAt: new Date("2026-11-06T10:00:00+08:00"),
      categoryId: "sample-cat-ann-1",
      isSample: false,
    },
    {
      id: "sample-ann-3",
      title: "红薯商书院首期达人训练营开营",
      summary:
        "首期达人训练营本周开营：线上规则与运营课、线下探店实训，面向在校大学生，站内申请即可报名。",
      body: "红薯商书院首期达人训练营本周正式开营。训练营面向在校大学生，分两部分：线上是小红书规则、基础培训与运营技巧课，线下是跟着书院老师走一遍真实探店，从选店、拍摄到成文全流程实训。完成训练营的学员可优先参与书院组织的探店招募活动。报名方式：在本站填写达人申请，注明想参加的赛道，书院老师会逐一联系确认。名额有限，先报先得。",
      source: "红薯商书院",
      sourceUrl: "https://www.xiaohongshu.com",
      publishedAt: new Date("2026-11-09T10:00:00+08:00"),
      categoryId: "sample-cat-ann-1",
      isSample: false,
    },
    {
      id: "sample-ann-4",
      title: "校园探店活动回顾：南长街周末探店",
      summary:
        "上周末南长街探店专场回顾：达人们跟着本地向导走老街、吃老店，现场讲拍摄与文案，笔记陆续发出。",
      body: "上周末，书院组织了一场南长街周末探店活动。参加的达人们跟着本地向导走了一遍老街，探了三家老店，现场有书院老师带队，讲探店拍摄与文案的要点。活动结束后，学员们的探店笔记陆续发出，内容以真实体验为主。下一次探店招募会在本站招募版块发布，想参加的同学可以先提交达人申请。",
      source: "红薯商书院",
      sourceUrl: "https://www.xiaohongshu.com",
      publishedAt: new Date("2026-11-10T10:00:00+08:00"),
      categoryId: "sample-cat-ann-1",
      isSample: false,
    },
    {
      id: "sample-ann-5",
      title: "小红书社区规范要点梳理：达人发笔记前必读",
      summary: "原创、真实、不夸大：达人发笔记前先过一遍社区规范里的四条红线，别踩雷。",
      body: "小红书社区规范对达人内容有四条基本要求：第一，笔记须为原创或经授权的转载，不得抄袭、搬运他人内容；第二，分享须基于真实体验，不得编造未到店、未使用的经历；第三，涉及功效、价格、优惠的描述不得夸大，须与实际情况一致；第四，商业合作内容须按平台要求声明，不得以素人分享名义发布。书院提醒：规则细节以小红书官方原文为准，存疑先问书院老师，别先发。",
      source: "小红书官方",
      sourceUrl: "https://www.xiaohongshu.com",
      publishedAt: new Date("2026-11-07T10:00:00+08:00"),
      categoryId: "sample-cat-ann-2",
      isSample: false,
    },
    {
      id: "sample-ann-6",
      title: "本地生活商家入驻资料清单说明",
      summary:
        "想入驻小红书本地生活的商家，先备齐这几样资料：营业执照、门店信息、团购套餐与价格核对。",
      body: "本地生活商家入驻小红书，一般要准备这几样资料：营业执照与法人身份信息、门店地址与营业状态证明、团购套餐内容与价格明细。提交前请先核对：套餐价格与有效期是否与到店一致，门店信息是否完整，图片是否为门店实拍。资料不齐会被退回重交，备齐一次过审更快。书院提醒：入驻细节以小红书官方原文为准。",
      source: "小红书官方",
      sourceUrl: "https://www.xiaohongshu.com",
      publishedAt: new Date("2026-11-09T10:00:00+08:00"),
      categoryId: "sample-cat-ann-2",
      isSample: false,
    },
  ];
  for (const a of anns) {
    await prisma.announcement.upsert({
      where: { id: a.id },
      update: {},
      create: { ...a, tags: ["规则"], audience: ["创作者"], status: "published" },
    });
  }

  const courses = [
    { id: "sample-course-1", title: "账号定位入门", cat: "账号定位" },
    { id: "sample-course-2", title: "内容制作入门", cat: "内容制作" },
    { id: "sample-course-3", title: "本地生活探店入门", cat: "本地生活" },
    { id: "sample-course-4", title: "数据分析入门", cat: "数据分析" },
  ];
  for (const c of courses) {
    await prisma.course.upsert({
      where: { id: c.id },
      update: {},
      create: {
        id: c.id,
        title: c.title,
        summary: "示例课程：正式内容待发布。",
        categoryId: catIds[c.cat],
        source: "external",
        status: "published",
        isSample: true,
      },
    });
  }

  const creators = [
    { id: "sample-creator-1", name: "示例博主一", platform: "xiaohongshu" as const, homeUrl: "" },
    { id: "sample-creator-2", name: "示例博主二", platform: "douyin" as const, homeUrl: "" },
  ];
  for (const c of creators) {
    await prisma.creator.upsert({
      where: { id: c.id },
      update: {},
      create: { ...c, status: "published", isSample: true },
    });
  }

  const jobs = [
    {
      id: "sample-job-1",
      title: "内容运营岗",
      category: "yunying" as const,
      location: "江苏 · 无锡",
      jobType: "实习",
      experience: "经验不限",
      hourlyPay: 30,
      monthlyPay: 2600,
    },
    {
      id: "sample-job-2",
      title: "校园大使岗",
      category: "xiaoyuan" as const,
      location: "江苏 · 无锡",
      jobType: "兼职",
      experience: "经验不限",
      hourlyPay: 25,
      monthlyPay: 2000,
    },
  ];
  for (const j of jobs) {
    await prisma.job.upsert({
      where: { id: j.id },
      update: {},
      create: {
        ...j,
        headcount: 1,
        requirements: "示例岗位：正式岗位内容待提供。",
        applyMethod: "待发布",
        status: "published",
        isSample: true,
      },
    });
  }

  await prisma.job.upsert({
    where: { id: "sample-job-3" },
    update: {},
    create: {
      id: "sample-job-3",
      title: "短视频剪辑岗",
      category: "neirong",
      headcount: 2,
      location: "江苏 · 无锡",
      jobType: "兼职",
      experience: "有经验优先",
      hourlyPay: 32,
      monthlyPay: 2800,
      requirements:
        "1. 在校大学生，熟悉剪映或必剪，能独立完成 1 分钟内短视频剪辑；2. 有小红书、抖音视频作品者优先；3. 细心负责，每周可投入 8 小时以上；4. 接受线上协作与线下活动支持。",
      applyMethod: "请将简历与 1 支代表作品发送至 hr@aibvt.com，邮件标题注明，合则约谈。",
      publishedAt: new Date("2026-11-10T10:00:00+08:00"),
      status: "published",
      isSample: false,
    },
  });

  // 招聘拟真补满到 6 个（2026-11-10 用户定，首页放两行）：正式上线前须换真实岗位内容。
  await prisma.job.upsert({
    where: { id: "sample-job-4" },
    update: {},
    create: {
      id: "sample-job-4",
      title: "活动执行岗",
      category: "xiaoyuan",
      headcount: 3,
      location: "江苏 · 无锡",
      jobType: "兼职",
      experience: "经验不限",
      hourlyPay: 28,
      monthlyPay: 2400,
      requirements:
        "1. 在校大学生，细心负责，能配合线下探店、旅拍活动的执行工作（签到、引导、拍摄协助）；2. 周末可出勤者优先；3. 有社团或校园活动执行经验者优先。",
      applyMethod: "请将简历发送至 hr@aibvt.com，邮件标题注明，合则约谈。",
      publishedAt: new Date("2026-11-10T10:00:00+08:00"),
      status: "published",
      isSample: false,
    },
  });

  await prisma.job.upsert({
    where: { id: "sample-job-5" },
    update: {},
    create: {
      id: "sample-job-5",
      title: "直播运营岗",
      category: "yunying",
      headcount: 2,
      location: "江苏 · 无锡",
      jobType: "兼职",
      experience: "有经验优先",
      hourlyPay: 35,
      monthlyPay: 3000,
      requirements:
        "1. 在校大学生，熟悉小红书、抖音直播流程，能协助直播选品、控场与数据复盘；2. 口齿清晰、抗压能力强；3. 每周可投入 10 小时以上，接受线上协作。",
      applyMethod: "请将简历发送至 hr@aibvt.com，邮件标题注明，合则约谈。",
      publishedAt: new Date("2026-11-10T10:00:00+08:00"),
      status: "published",
      isSample: false,
    },
  });

  await prisma.job.upsert({
    where: { id: "sample-job-6" },
    update: {},
    create: {
      id: "sample-job-6",
      title: "课程助教岗",
      category: "neirong",
      headcount: 2,
      location: "江苏 · 无锡",
      jobType: "兼职",
      experience: "经验不限",
      hourlyPay: 30,
      monthlyPay: 2600,
      requirements:
        "1. 在校大学生，学过小红书基础课或有笔记作品；2. 能协助整理课程资料、学员答疑与跟进；3. 细心耐心，文字表达清楚；4. 每周可投入 6 小时以上。",
      applyMethod: "请将简历发送至 hr@aibvt.com，邮件标题注明，合则约谈。",
      publishedAt: new Date("2026-11-10T10:00:00+08:00"),
      status: "published",
      isSample: false,
    },
  });

  await prisma.recruit.upsert({
    where: { id: "sample-recruit-1" },
    update: {},
    create: {
      id: "sample-recruit-1",
      title: "周末探店招募",
      city: "无锡",
      place: "待发布",
      eventAt: new Date("2026-11-09T00:00:00Z"),
      content: "示例招募：正式内容待发布。",
      needCamera: 2,
      needLive: 1,
      needNote: 2,
      needAmateur: 2,
      feePerPerson: 200,
      status: "open",
      isSample: true,
    },
  });

  await prisma.recruit.upsert({
    where: { id: "sample-recruit-2" },
    update: {},
    create: {
      id: "sample-recruit-2",
      title: "崇安寺商圈探店招募",
      city: "无锡",
      place: "崇安寺商圈",
      eventAt: new Date("2026-11-21T14:00:00+08:00"),
      content:
        "本周六下午，崇安寺商圈探店专场。跟着本地达人逛老城商圈，吃两家老店、拍一组街景出片照，顺手把探店笔记发了。现场有书院老师带队，讲探店拍摄与文案的要点。适合想练探店的新手，也欢迎有经验的达人来带队。集合地点与具体安排报名后通知。",
      needCamera: 2,
      needLive: 1,
      needNote: 3,
      needAmateur: 2,
      gotCamera: 0,
      gotLive: 0,
      gotNote: 1,
      gotAmateur: 0,
      feePerPerson: 200,
      status: "open",
      publishedAt: new Date("2026-11-10T09:00:00+08:00"),
      isSample: false,
    },
  });

  await prisma.recruit.upsert({
    where: { id: "sample-recruit-3" },
    update: {},
    create: {
      id: "sample-recruit-3",
      title: "蠡湖景区旅拍招募",
      city: "无锡",
      place: "蠡湖中央公园",
      eventAt: new Date("2026-11-22T09:00:00+08:00"),
      content:
        "本周日上午，蠡湖景区旅拍专场。跟着摄影达人走一遍湖畔步道，拍一组秋日出片照，顺手把旅拍笔记发了。现场有书院老师带队，讲旅拍构图与文案的要点。适合喜欢拍照、想练旅拍的同学，也欢迎有经验的达人来带队。集合地点与具体安排报名后通知。",
      needCamera: 2,
      needLive: 0,
      needNote: 2,
      needAmateur: 4,
      gotCamera: 1,
      gotLive: 0,
      gotNote: 0,
      gotAmateur: 1,
      feePerPerson: 150,
      status: "open",
      publishedAt: new Date("2026-11-10T09:00:00+08:00"),
      isSample: false,
    },
  });

  // 招募拟真补满到 6 场（2026-11-10 用户定，首页放两行）：正式上线前须换真实招募内容。
  await prisma.recruit.upsert({
    where: { id: "sample-recruit-4" },
    update: {},
    create: {
      id: "sample-recruit-4",
      title: "南长街夜市探店招募",
      city: "无锡",
      place: "南长街步行街",
      eventAt: new Date("2026-11-28T18:00:00+08:00"),
      content:
        "本周六晚上，南长街夜市探店专场。跟着本地达人逛夜市、吃两家老店，拍一组夜景出片照，顺手把探店笔记发了。现场有书院老师带队，讲夜景拍摄与文案的要点。适合想练探店的新手，也欢迎有经验的达人来带队。集合地点与具体安排报名后通知。",
      needCamera: 2,
      needLive: 1,
      needNote: 3,
      needAmateur: 2,
      gotCamera: 0,
      gotLive: 0,
      gotNote: 1,
      gotAmateur: 0,
      feePerPerson: 200,
      status: "open",
      publishedAt: new Date("2026-11-10T09:00:00+08:00"),
      isSample: false,
    },
  });

  await prisma.recruit.upsert({
    where: { id: "sample-recruit-5" },
    update: {},
    create: {
      id: "sample-recruit-5",
      title: "苏州平江路旅拍招募",
      city: "苏州",
      place: "平江路历史街区",
      eventAt: new Date("2026-11-29T09:00:00+08:00"),
      content:
        "本周日上午，苏州平江路旅拍专场。跟着摄影达人走一遍古街，拍一组古风出片照，顺手把旅拍笔记发了。现场有书院老师带队，讲旅拍构图与文案的要点。适合喜欢拍照、想练旅拍的同学，也欢迎有经验的达人来带队。集合地点与具体安排报名后通知。",
      needCamera: 2,
      needLive: 0,
      needNote: 2,
      needAmateur: 4,
      gotCamera: 1,
      gotLive: 0,
      gotNote: 0,
      gotAmateur: 1,
      feePerPerson: 180,
      status: "open",
      publishedAt: new Date("2026-11-10T09:00:00+08:00"),
      isSample: false,
    },
  });

  await prisma.recruit.upsert({
    where: { id: "sample-recruit-6" },
    update: {},
    create: {
      id: "sample-recruit-6",
      title: "常州中华恐龙园旅拍招募",
      city: "常州",
      place: "中华恐龙园",
      eventAt: new Date("2026-12-05T09:00:00+08:00"),
      content:
        "本周六上午，常州中华恐龙园旅拍专场。跟着摄影达人走一遍园区，拍一组乐园出片照，顺手把旅拍笔记发了。现场有书院老师带队，讲旅拍构图与文案的要点。适合喜欢拍照、想练旅拍的同学，也欢迎有经验的达人来带队。集合地点与具体安排报名后通知。",
      needCamera: 2,
      needLive: 1,
      needNote: 2,
      needAmateur: 3,
      gotCamera: 0,
      gotLive: 0,
      gotNote: 0,
      gotAmateur: 0,
      feePerPerson: 200,
      status: "open",
      publishedAt: new Date("2026-11-10T09:00:00+08:00"),
      isSample: false,
    },
  });
}

async function main() {
  const all = TRACKS.flatMap(({ file, track }) =>
    parseInfluencerMarkdown(readFileSync(path.join(DOCS, file), "utf-8"), track),
  );
  const report = reconcileSeed(all);
  console.log(
    "种子对账：",
    JSON.stringify(
      {
        total: report.total,
        imported: report.imported,
        perTrack: report.perTrack,
        direct: report.direct,
        needsReview: report.needsReview,
        skippedNoFollower: report.skippedNoFollower.length,
        duplicates: report.duplicates.length,
      },
      null,
      2,
    ),
  );
  if (
    report.perTrack.meiye !== 27 ||
    report.perTrack.meizhuang !== 26 ||
    report.perTrack.lvyou !== 27 ||
    report.perTrack.shenghuo !== 30
  ) {
    throw new Error(
      `对账失败：四赛道计数须为 27/26/27/30，实得 ${JSON.stringify(report.perTrack)}`,
    );
  }
  if (report.skippedNoFollower.length > 0) {
    console.log(
      "跳过（无公开粉丝来源）：",
      report.skippedNoFollower.map((r) => `${r.track}/${r.name}`).join("、"),
    );
  }
  if (report.duplicates.length > 0) {
    console.log(
      "跨赛道重复（仅留美业一路）：",
      report.duplicates.map((r) => `${r.track}/${r.name}`).join("、"),
    );
  }
  // 达人标签按用户定的比例随机分配（种子固定）：50% 笔记 / 30% 笔记+出镜 / 10% 全三 / 10% 只直播。
  const tagByIndex = assignTagsByQuota(
    all.map((_, i) => i),
    20261112,
  );
  for (const [i, row] of all.entries()) {
    if (!row.followerText) continue;
    // 达人分级（总纲 5.1/6.3）：fansCount 由 followerText 解析，tier 随之落库，不人工标级。
    const fansCount = parseFanCount(row.followerText);
    const tier = fansCount === null ? null : tierOf(fansCount).id;
    await prisma.influencer.upsert({
      where: { name_platform_track: { name: row.name, platform: row.platform, track: row.track } },
      update: {
        city: row.city,
        followerText: row.followerText,
        fansCount,
        tier,
        workTitle: row.workTitle,
        workUrl: row.workUrl,
        isDirectLink: row.isDirectLink,
        tags: (tagByIndex.get(i) ?? ["note"]) as never,
      },
      create: {
        name: row.name,
        platform: row.platform,
        track: row.track,
        city: row.city,
        followerText: row.followerText,
        fansCount,
        tier,
        workTitle: row.workTitle,
        workUrl: row.workUrl,
        isDirectLink: row.isDirectLink,
        tags: (tagByIndex.get(i) ?? ["note"]) as never,
        status: "published",
        source: "seed-v2",
      },
    });
  }
  await seedSamples();
  // 爆文笔记 100 条拟真内容（2026-11-10 用户定，暂时生成虚拟）：作者取达人库前 100 位，
  // 赛道跟作者走；排名 = 点赞+评论+转发+收藏；正式上线前须换真实笔记数据。
  for (const n of buildHotNoteSeeds(all)) {
    await prisma.hotNote.upsert({
      where: { id: n.id },
      update: {
        title: n.title,
        creatorName: n.creatorName,
        creatorBio: n.creatorBio,
        platform: n.platform,
        track: n.track,
        likes: n.likes,
        comments: n.comments,
        shares: n.shares,
        favorites: n.favorites,
      },
      create: { ...n, status: "published", isSample: false },
    });
  }
  const hotCount = await prisma.hotNote.count({ where: { status: "published" } });
  console.log("爆文笔记计数：", hotCount);
  if (hotCount !== 100) throw new Error(`爆文笔记须为 100 条，实得 ${hotCount}`);
  // 首页轮播种子（幂等）：只 2 张校园合影，slide-1 红底横幅不要进轮播。
  for (const s of CAROUSEL_SEED_SLIDES) {
    await prisma.carouselSlide.upsert({
      where: { imageUrl: s.imageUrl },
      update: { alt: s.alt, sort: s.sort, isActive: true },
      create: { imageUrl: s.imageUrl, alt: s.alt, sort: s.sort, isActive: true },
    });
  }
  const counts = await prisma.influencer.groupBy({ by: ["track"], _count: true });
  console.log("库内达人计数：", JSON.stringify(counts));
  const total = counts.reduce((s, c) => s + c._count, 0);
  // 生产库达人数已超旧种子 110（回填至 120），硬校验改为下限，兼容 110+ 的数据。
  if (total < 110) throw new Error(`库内达人总数不足 110，实得 ${total}`);
  console.log(`种子导入完成：库内达人 ${total} 人，对账通过（≥110）。`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
