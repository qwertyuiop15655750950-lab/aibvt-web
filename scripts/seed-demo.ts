// 演示内容：固定 ID + upsert，可反复执行。只用于测试库/本地预览。
// 合规：除招募费用与岗位薪资外，正文不出现收益、佣金、分成等数字。
import { db } from "../src/lib/db";

const id = (k: string) => "demo-" + k;
const publishedAt = new Date("2026-11-01T09:00:00+08:00");

const categories = [
  { key: "cat-account", name: "账号基础", sort: 1 },
  { key: "cat-plan", name: "内容策划", sort: 2 },
  { key: "cat-video", name: "拍摄剪辑", sort: 3 },
  { key: "cat-beauty", name: "美业运营", sort: 4 },
  { key: "cat-makeup", name: "美妆种草", sort: 5 },
  { key: "cat-travel", name: "旅游内容", sort: 6 },
  { key: "cat-life", name: "生活选题", sort: 7 },
  { key: "cat-data", name: "数据复盘", sort: 8 },
];

const annCategories = [
  { key: "cat-news", name: "新闻公告" },
  { key: "cat-policy", name: "最新政策" },
];

const courses = [
  {
    key: "course-1",
    title: "小红书账号从 0 到 1",
    summary: "注册、定位、主页装修，一次讲清。",
    category: "cat-account",
    difficulty: "beginner",
    teacher: "书院教研组",
  },
  {
    key: "course-2",
    title: "选题与标题的 6 个模板",
    summary: "把日常素材变成愿意点开的选题。",
    category: "cat-plan",
    difficulty: "beginner",
    teacher: "阿橙",
  },
  {
    key: "course-3",
    title: "手机拍摄与剪辑入门",
    summary: "一部手机完成构图、收音与剪辑。",
    category: "cat-video",
    difficulty: "beginner",
    teacher: "小满",
  },
  {
    key: "course-4",
    title: "美业探店笔记实战",
    summary: "到店体验怎么写才有到店咨询。",
    category: "cat-beauty",
    difficulty: "intermediate",
    teacher: "阿橙",
  },
  {
    key: "course-5",
    title: "美妆产品测评写法",
    summary: "真实体验、对比与避雷的表达边界。",
    category: "cat-makeup",
    difficulty: "intermediate",
    teacher: "小鹿",
  },
  {
    key: "course-6",
    title: "旅游内容与本地生活",
    summary: "路线、地图与到店信息的组织方式。",
    category: "cat-travel",
    difficulty: "beginner",
    teacher: "阿沐",
  },
  {
    key: "course-7",
    title: "数据复盘与账号迭代",
    summary: "看懂曝光、点击与收藏的关系。",
    category: "cat-data",
    difficulty: "advanced",
    teacher: "书院教研组",
  },
];

const announcements = [
  {
    key: "ann-1",
    title: "小红书本地生活内容规范更新说明",
    summary: "平台对本地生活内容的展示要求更新。",
    source: "小红书官方",
    category: "cat-news",
  },
  {
    key: "ann-2",
    title: "书院十一月课程安排",
    summary: "本月课程与直播答疑时间。",
    source: "红薯商书院",
    category: "cat-news",
  },
  {
    key: "ann-3",
    title: "校园创作者扶持政策解读",
    summary: "在校大学生参与本地生活内容的方向。",
    source: "小红书官方",
    category: "cat-policy",
  },
  {
    key: "ann-4",
    title: "招募信息发布规范",
    summary: "招募信息必须写清城市、地点、时间与人数。",
    source: "红薯商书院",
    category: "cat-policy",
  },
];

const influencers = [
  {
    key: "inf-1",
    name: "绘梨小日记（招美甲师）",
    platform: "xiaohongshu",
    track: "meiye",
    city: "无锡",
    followerText: "1.8w",
    workTitle: "美甲店探店｜一条笔记带来的到店客人",
    tags: ["note", "camera"],
  },
  {
    key: "inf-2",
    name: "三好熊熊",
    platform: "douyin",
    track: "meizhuang",
    city: "苏州",
    followerText: "2.3w",
    workTitle: "学生党早八妆容｜五分钟出门",
    tags: ["camera", "live"],
  },
  {
    key: "inf-3",
    name: "开局一只猫",
    platform: "xiaohongshu",
    track: "shenghuo",
    city: "南京",
    followerText: "9800",
    workTitle: "宿舍收纳合集｜小空间也能整整齐齐",
    tags: ["note"],
  },
  {
    key: "inf-4",
    name: "大冤种的收纳大法",
    platform: "douyin",
    track: "shenghuo",
    city: "杭州",
    followerText: "1.2w",
    workTitle: "十件平价收纳好物实测",
    tags: ["note", "camera"],
  },
  {
    key: "inf-5",
    name: "丸纸",
    platform: "xiaohongshu",
    track: "lvyou",
    city: "无锡",
    followerText: "7600",
    workTitle: "周末城市漫游｜两小时路线",
    tags: ["note", "live"],
  },
  {
    key: "inf-6",
    name: "语菲初彩美甲：佳佳老师",
    platform: "shipinhao",
    track: "meiye",
    city: "常州",
    followerText: "5400",
    workTitle: "美甲款式讲解｜新手也能做",
    tags: ["camera", "live"],
  },
];

const hotNotes = [
  {
    key: "hot-1",
    title: "学生党早八妆容，五分钟真的够了",
    creator: "三好熊熊",
    platform: "douyin",
    track: "meizhuang",
    likes: 9800,
    comments: 620,
    shares: 410,
    favorites: 2200,
  },
  {
    key: "hot-2",
    title: "无锡探店｜藏在街角的美甲小店",
    creator: "绘梨小日记",
    platform: "xiaohongshu",
    track: "meiye",
    likes: 7600,
    comments: 480,
    shares: 300,
    favorites: 1800,
  },
  {
    key: "hot-3",
    title: "宿舍收纳十件套，空间立刻大一倍",
    creator: "开局一只猫",
    platform: "xiaohongshu",
    track: "shenghuo",
    likes: 6200,
    comments: 350,
    shares: 260,
    favorites: 1500,
  },
  {
    key: "hot-4",
    title: "周末两小时城市漫游路线",
    creator: "丸纸",
    platform: "xiaohongshu",
    track: "lvyou",
    likes: 5100,
    comments: 280,
    shares: 210,
    favorites: 1200,
  },
  {
    key: "hot-5",
    title: "新手第一支口播，先解决这三件事",
    creator: "小满",
    platform: "shipinhao",
    track: "meizhuang",
    likes: 4300,
    comments: 210,
    shares: 150,
    favorites: 980,
  },
];

const jobs = [
  {
    key: "job-1",
    title: "小红书内容运营实习",
    category: "yunying",
    headcount: 2,
    location: "无锡",
    jobType: "实习",
    experience: "不限",
    hourlyPay: 25,
    requirements: "负责选题、脚本与数据复盘。",
    applyMethod: "站内报名",
  },
  {
    key: "job-2",
    title: "校园内容编辑",
    category: "neirong",
    headcount: 1,
    location: "苏州",
    jobType: "兼职",
    experience: "不限",
    monthlyPay: 3000,
    requirements: "负责校园素材整理与排版。",
    applyMethod: "站内报名",
  },
  {
    key: "job-3",
    title: "门店短视频拍摄",
    category: "neirong",
    headcount: 2,
    location: "常州",
    jobType: "兼职",
    experience: "有作品优先",
    hourlyPay: 30,
    requirements: "到店拍摄并完成剪辑。",
    applyMethod: "站内报名",
  },
];

const recruits = [
  {
    key: "rc-1",
    title: "无锡美业探店招募",
    city: "无锡",
    place: "梁溪区",
    days: 7,
    content: "到店体验并拍摄一条探店笔记，适合美业赛道同学。",
    needCamera: 2,
    gotCamera: 1,
    needNote: 3,
    gotNote: 1,
    needAmateur: 2,
    gotAmateur: 0,
    feePerPerson: 150,
    status: "open",
  },
  {
    key: "rc-2",
    title: "美妆新品试用招募",
    city: "苏州",
    place: "工业园区",
    days: 12,
    content: "新品试用并产出图文笔记，需自备拍摄设备。",
    needNote: 2,
    gotNote: 1,
    feePerPerson: 120,
    status: "closing_soon",
  },
  {
    key: "rc-3",
    title: "周末城市漫游拍摄",
    city: "南京",
    place: "老门东",
    days: 18,
    content: "周末路线拍摄，产出图文或短视频。",
    needCamera: 2,
    gotCamera: 2,
    needNote: 2,
    gotNote: 2,
    feePerPerson: 100,
    status: "full",
  },
];

export async function seedDemo() {
  for (const c of categories) {
    await db.category.upsert({
      where: { id: id(c.key) },
      create: { id: id(c.key), name: c.name, sort: c.sort, scope: "course" },
      update: { name: c.name, sort: c.sort, scope: "course" },
    });
  }
  for (const c of annCategories) {
    await db.category.upsert({
      where: { id: id(c.key) },
      create: { id: id(c.key), name: c.name, sort: 0, scope: "announcement" },
      update: { name: c.name, scope: "announcement" },
    });
  }
  for (const c of courses) {
    await db.course.upsert({
      where: { id: id(c.key) },
      create: {
        id: id(c.key),
        title: c.title,
        summary: c.summary,
        categoryId: id(c.category),
        difficulty: c.difficulty as "beginner" | "intermediate" | "advanced",
        teacher: c.teacher,
        source: "owned",
        status: "published",
        isSample: true,
      },
      update: {
        title: c.title,
        summary: c.summary,
        categoryId: id(c.category),
        teacher: c.teacher,
        status: "published",
        isSample: true,
      },
    });
  }
  for (const a of announcements) {
    await db.announcement.upsert({
      where: { id: id(a.key) },
      create: {
        id: id(a.key),
        title: a.title,
        summary: a.summary,
        body: a.summary,
        source: a.source,
        sourceUrl: "",
        publishedAt,
        categoryId: id(a.category),
        tags: [],
        audience: [],
        status: "published",
        isSample: true,
      },
      update: {
        title: a.title,
        summary: a.summary,
        body: a.summary,
        source: a.source,
        categoryId: id(a.category),
        status: "published",
        isSample: true,
      },
    });
  }
  for (const f of influencers) {
    await db.influencer.upsert({
      where: { id: id(f.key) },
      create: {
        id: id(f.key),
        name: f.name,
        platform: f.platform as "douyin" | "xiaohongshu" | "shipinhao",
        track: f.track as "meiye" | "meizhuang" | "lvyou" | "shenghuo",
        city: f.city,
        followerText: f.followerText,
        workTitle: f.workTitle,
        tags: f.tags as ("note" | "camera" | "live")[],
        status: "published",
        amateur: false,
        source: "demo",
      },
      update: {
        name: f.name,
        city: f.city,
        followerText: f.followerText,
        workTitle: f.workTitle,
        tags: f.tags as ("note" | "camera" | "live")[],
        status: "published",
        amateur: false,
        source: "demo",
      },
    });
  }
  for (const n of hotNotes) {
    await db.hotNote.upsert({
      where: { id: id(n.key) },
      create: {
        id: id(n.key),
        title: n.title,
        creatorName: n.creator,
        platform: n.platform as "douyin" | "xiaohongshu" | "shipinhao",
        track: n.track as "meiye" | "meizhuang" | "lvyou" | "shenghuo",
        likes: n.likes,
        comments: n.comments,
        shares: n.shares,
        favorites: n.favorites,
        status: "published",
        isSample: true,
      },
      update: {
        title: n.title,
        creatorName: n.creator,
        likes: n.likes,
        comments: n.comments,
        shares: n.shares,
        favorites: n.favorites,
        status: "published",
        isSample: true,
      },
    });
  }
  for (const j of jobs) {
    const data = {
      title: j.title,
      category: j.category as "yunying" | "neirong" | "xiaoyuan",
      headcount: j.headcount,
      location: j.location,
      jobType: j.jobType,
      experience: j.experience,
      hourlyPay: j.hourlyPay ?? null,
      monthlyPay: j.monthlyPay ?? null,
      requirements: j.requirements,
      applyMethod: j.applyMethod,
      status: "published" as const,
      publishedAt,
      isSample: true,
    };
    await db.job.upsert({
      where: { id: id(j.key) },
      create: { id: id(j.key), ...data },
      update: data,
    });
  }
  for (const r of recruits) {
    const data = {
      title: r.title,
      city: r.city,
      place: r.place,
      eventAt: new Date(Date.now() + r.days * 864e5),
      content: r.content,
      needCamera: r.needCamera ?? 0,
      gotCamera: r.gotCamera ?? 0,
      needNote: r.needNote ?? 0,
      gotNote: r.gotNote ?? 0,
      needAmateur: r.needAmateur ?? 0,
      gotAmateur: r.gotAmateur ?? 0,
      feePerPerson: r.feePerPerson ?? null,
      status: r.status as "open" | "closing_soon" | "full",
      isSample: true,
    };
    await db.recruit.upsert({
      where: { id: id(r.key) },
      create: { id: id(r.key), ...data },
      update: data,
    });
  }
  return {
    categories: categories.length + annCategories.length,
    courses: courses.length,
    announcements: announcements.length,
    influencers: influencers.length,
    hotNotes: hotNotes.length,
    jobs: jobs.length,
    recruits: recruits.length,
  };
}

seedDemo()
  .then((r) => {
    console.log(JSON.stringify(r));
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
