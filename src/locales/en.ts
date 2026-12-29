// English interface text. Keep the keys in step with the other locale files.

export const en = {
  ui: {
    homeDocTitle: 'X Stats · Free X (Twitter) dashboard: interaction circle, mutual rate, best time to post',
    userDocTitle: '@{h}\'s X dashboard · X Stats', switchTo: 'ZH', dayName: '{d}', lastPosts: 'last {n} posts', feedPost: 'Feed post', sourceCode: 'Source code on GitHub',
    faqTitle: 'FAQ', q1: 'What is X Stats?', a1: 'A free, open-source X (Twitter) account dashboard. Type any public handle to see the interaction circle, mutual rate, best posting hours, average views, recent posts and a follower sample and export the circle as an image or clip.', q2: 'Do I need to log in or connect my X account?', a2: 'No. It only reads public data: no login and no X authorization. There is no database; results are only cached on the server for a few days at most.', q4: 'How is the mutual rate calculated?', a4: 'If you replied to someone and they replied to or reposted you, that is mutual; only you reaching out is "you chase", only them is "they chase". Reply = 3 points, repost = 1.2, two-way ×1.25.', q5: 'Is it free?', a5: 'Completely free. The code is open source under the MIT license, so you can also run your own copy.',
    brand: 'X Stats', navOverview: 'Overview', navCircle: 'Circle', navPosts: 'Posts', navFans: 'Followers',
    homeTitle: 'Your X circle,\non one page', homeLede: 'Who goes both ways with you, when your posts land best, who your followers really are — then turn your circle into an image or an animated clip.',
    go: 'View', recent: 'Recently viewed',
    f1t: 'Mutual rate', f1p: 'From replies and reposts on recent posts: who goes both ways, who you chase, who chases you.', f2t: 'Best time to post', f2p: 'Engagement per original post by hour, and the best three-hour window.',
    f3t: 'Follower check', f3p: 'Samples a few hundred followers: new accounts, default avatars, follow-back accounts.', f4t: 'Share images', f4p: 'Three looks, pick how many people, export a PNG or an animated clip.',
    hello: 'Hello, ', followers: 'Followers', following: 'Following', posts: 'Posts', originals: 'Original', replies: 'Replies', rts: 'Reposts', media: 'Media',
    loadingUser: 'Loading profile…', loadingTweets: 'Loading recent posts…', loadingConv: 'Reading replies', loadingFans: 'Sampling followers…', done: 'Updated',
    joinedYear: 'Joined {y}', views: 'Avg views', perPost: 'per original\nlast {n} posts', dayNote: '{d} · {n} posts', bestTime: 'Best time', busiest: 'Most posts at {h}:00',
    engagementNote: 'by engagement', hourNote: '{n} posts · avg {e}', mutualTitle: 'Mutual rate', mutual: 'Mutual', out: 'You chase', inn: 'They chase', all: 'All', topCircle: 'Top circle',
    showAll: 'Show all', showLess: 'Show less', youReplied: 'you → {n}', theyReplied: '→ you {n}', reposted: 'reposts {n}', profile: 'Account facts', basedIn: 'Based in', source: 'Signed up via', renames: 'Handle changes',
    joinedAt: 'Joined', location: 'Location', website: 'Website', bio: 'Bio', language: 'Languages', contentMix: 'Content mix', week: 'Recent posts', prev: 'Prev week', next: 'Next week',
    orbitTitle: 'Orbit', orbitSub: 'Replies and reposts on the last {n} posts', share: 'Share image', people: '{n}', fans: 'Followers', fansSub: 'sample of {n}', newbies: 'New (<90 days)', noAvatar: 'Default avatar',
    quiet: 'Under 10 posts', followBack: '"Follow back" bio', verifiedFans: 'Verified', median: 'Median followers', biggest: 'Biggest followers', topPosts: 'Top recent posts', topPostsSub: 'By engagement · tap a card to open it',
    notFound: 'Account not found', notFoundP: 'The handle may be wrong, or the public API didn\'t answer this time.', retry: 'Retry', home: 'Home', noData: 'The public API returned nothing this time. Try again later.',
    protected: 'This account is protected; posts are hidden.', shareTitle: 'Share image', theme: 'Look', size: 'Size', count: 'People', download: 'Download image', record: 'Record clip', recording: 'Recording… {s}s', saved: 'Saved',
    close: 'Close', orbit: 'Circle', cons: 'Dashboard', receipt: 'Receipt', animate: 'Animate preview', names: 'Show handles', noRec: 'Recording isn\'t supported here — try Chrome or Safari.',
    partial: 'some data missing', stale: 'The source didn\'t answer in time; showing data from {t}', none: 'none', of: '{n} people', engagement: 'engagement', likes: 'likes', reposts: 'reposts', replyN: 'replies', bookmarks: 'saves',
    fanSize: 'Their follower counts', latestFans: 'Newest followers', weekPosts: 'posts', weekViews: 'views', weekBusiest: 'busiest', weekBest: 'Best', verifiedBlue: 'Verified', verifiedBiz: 'Verified organization', verifiedGov: 'Government', countHint: '{n} of {total}', today: 'today',
  },
  days: {
    short: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
    long: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  },
  // text drawn on the share images
  image: {
    title: (h: string) => `@${h}'s circle`, hello: (n: string) => `Hello, ${n}`, mutual: 'Mutual', out: 'You chase', in: 'They chase', none: 'Passing',
    followers: 'Followers', following: 'Following', posts: 'Posts', mutualRate: 'Mutual rate', top: 'Top circle', best: 'Best time', views: 'Avg views',
    brand: 'X Stats', receipt: 'INTERACTION RECEIPT', customer: 'CUSTOMER', date: 'PERIOD', item: 'ITEM', qty: 'PTS', total: 'TOTAL', thanks: 'thanks for every reply', two: 'mutuals',
  },
};
