// Simplified Chinese interface text. Keep the keys in step with the other locale files.
import type { Locale } from './index';

export const zh: Locale = {
  ui: {
    homeDocTitle: 'X Stats · 免费 X（推特）数据看板：互动圈、双向奔赴率、最佳发帖时间',
    userDocTitle: '@{h} 的 X 数据看板 · X Stats', switchTo: 'EN', dayName: '周{d}', lastPosts: '最近 {n} 条推文', feedPost: 'X / 小红书', sourceCode: 'GitHub 源代码',
    faqTitle: '常见问题', q1: 'X Stats 是什么？', a1: '一个免费、开源的 X（推特）账号数据看板。输入任意公开账号的用户名，就能看到互动圈、双向奔赴率、最佳发帖时段、平均浏览、最近推文和粉丝画像，还能把互动圈导出成图片或动画。', q2: '需要登录或授权 X 账号吗？', a2: '不需要。只读取公开数据，不用登录，也不用授权 X 账号。没有数据库，查询结果只在服务器上短暂缓存。', q4: '双向奔赴率是怎么算的？', a4: '你回复了对方，对方也回复或转推了你，就算双向奔赴；只有你找对方算“我单推”，只有对方找你算“单推我”。回复记 3 分，转推记 1.2 分，双向互动再乘 1.25。', q5: '收费吗？', a5: '完全免费，代码以 MIT 许可证开源，你也可以自己部署一份。',
    brand: 'X Stats', navOverview: '概览', navCircle: '互动圈', navPosts: '推文', navFans: '粉丝',
    homeTitle: '你的 X 圈子，\n一页看清', homeLede: '谁和你双向奔赴、什么时候发帖最有用、粉丝都是些什么人。再把互动圈做成图片或动画，发到 X 和小红书。',
    go: '查看', recent: '最近看过',
    f1t: '双向奔赴率', f1p: '从最近推文的回复和转推里，分出互相来往、你单推、对方单推的人。', f2t: '最佳发帖时段', f2p: '按小时统计每条原创的互动，找出最值得发帖的三个小时。',
    f3t: '粉丝画像', f3p: '抽样几百个粉丝，看新号、默认头像和互关号各占多少。', f4t: '互动圈分享图', f4p: '三种画法，可选人数，能导出图片，也能录成会转的动画。',
    hello: '你好，', followers: '粉丝', following: '关注', posts: '推文', originals: '原创', replies: '回复', rts: '转推', media: '带图视频',
    loadingUser: '正在读取资料…', loadingTweets: '正在读取最近推文…', loadingConv: '正在读取回复', loadingFans: '正在抽样粉丝…', done: '已更新',
    joinedYear: '{y} 加入', views: '平均浏览', perPost: '每条原创\n最近 {n} 条', dayNote: '周{d} · {n} 条', bestTime: '最佳发帖时段', busiest: '最常发 {h} 点',
    engagementNote: '按互动量', hourNote: '{n} 条 · 平均互动 {e}', mutualTitle: '双向奔赴', mutual: '双向', out: '我单推', inn: '单推我', all: '全部', topCircle: '互动圈 Top',
    showAll: '展开全部', showLess: '收起', youReplied: '你回复 {n}', theyReplied: '回复你 {n}', reposted: '转推 {n}', profile: '账号档案', basedIn: '所在地区', source: '注册来源', renames: '改名次数',
    joinedAt: '注册时间', location: '自填位置', website: '网站', bio: '简介', language: '常用语言', contentMix: '内容构成', week: '最近推文', prev: '上一周', next: '下一周',
    orbitTitle: '互动星轨', orbitSub: '最近 {n} 条推文里的回复与转推', share: '生成分享图', people: '{n} 人', fans: '粉丝画像', fansSub: '抽样 {n} 位粉丝', newbies: '90 天内新号', noAvatar: '默认头像',
    quiet: '发推不到 10 条', followBack: '简介写互关', verifiedFans: '蓝标', median: '粉丝数中位数', biggest: '粉丝里的大号', topPosts: '最近表现最好', topPostsSub: '按互动量排序 · 点卡片打开原推',
    notFound: '没找到这个账号', notFoundP: '可能是用户名写错了，或者公开接口暂时没响应。', retry: '重试', home: '回首页', noData: '公开接口这次没返回数据，稍后再试。',
    protected: '这是锁推账号，看不到推文。', shareTitle: '分享图', theme: '画法', size: '尺寸', count: '人数', download: '下载图片', record: '录制动画', recording: '录制中… {s}s', saved: '已保存',
    close: '关闭', orbit: '互动圈', cons: '看板卡片', receipt: '小票', animate: '动态预览', names: '显示用户名', noRec: '这个浏览器不支持录制，换 Chrome 或 Safari 试试。',
    partial: '部分数据没取到', stale: '数据源没及时响应，显示的是 {t} 的数据', none: '暂无', of: '共 {n} 人', engagement: '互动', likes: '赞', reposts: '转推', replyN: '回复', bookmarks: '收藏',
    fanSize: '粉丝自己的粉丝数', latestFans: '最新关注你的人', weekPosts: '条原创', weekViews: '总浏览', weekBusiest: '发得最多', weekBest: '本周最佳', verifiedBlue: '已认证', verifiedBiz: '认证机构', verifiedGov: '政府/官方', countHint: '{n} / {total} 人', today: '今天',
  },
  days: {
    short: ['日', '一', '二', '三', '四', '五', '六'],
    long: ['日', '一', '二', '三', '四', '五', '六'],
  },
  // text drawn on the share images
  image: {
    title: (h: string) => `@${h} 的互动圈`, hello: (n: string) => `你好，${n}`, mutual: '双向', out: '我单推', in: '单推我', none: '路过',
    followers: '粉丝', following: '关注', posts: '推文', mutualRate: '双向奔赴', top: '互动圈 Top', best: '最佳发帖', views: '平均浏览',
    brand: 'X Stats', receipt: '互动小票', customer: '顾客', date: '时段', item: '对象', qty: '分', total: '合计', thanks: '谢谢你的每一条回复', two: '双向奔赴',
  },
};
