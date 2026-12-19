const https = require("node:https"),
  zlib = require("node:zlib");
const base = "https://www.xmferry.com/";
const faq = base + "wybm/wshlk/wlgpp/index.htm";
const paths = [
  ["三丘田", "21069"],
  ["内厝澳", "21071"],
];
const cache = new Map();
let pause = 0;
async function get(url) {
  if (typeof fetch === "function") {
    const res = await fetch(url, {
      redirect: "error",
      headers: {"User-Agent": "WithUsTrip/2.0 (classroom travel project)"},
      signal: AbortSignal.timeout(3600),
    });
    if (!res.ok) throw Error("http");
    let total = 0;
    const chunks = [];
    for await (const d of res.body) {
      if ((total += d.length) > 600000) throw Error("size");
      chunks.push(d);
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { "Accept-Encoding": "gzip", "User-Agent": "WithUs/2.0" } },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          reject(Error("http"));
          return;
        }
        const stream =
          res.headers["content-encoding"] === "gzip"
            ? res.pipe(zlib.createGunzip())
            : res;
        const chunks = [];
        let size = 0;
        stream
          .on("error", reject)
          .on("data", (d) => {
            if ((size += d.length) > 600000) {
              req.destroy(Error("size"));
              return;
            }
            chunks.push(d);
          })
          .on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      },
    );
    const timer = setTimeout(() => req.destroy(Error("timeout")), 3500);
    req.on("error", reject).on("close", () => clearTimeout(timer));
  });
}
async function memo(key, load) {
  const old = cache.get(key);
  if (old?.until > Date.now()) return old.value;
  if (cache.size >= 60) cache.delete(cache.keys().next().value);
  const value = load();
  cache.set(key, { value, until: Date.now() + 900000 });
  try {
    return await value;
  } catch (e) {
    cache.delete(key);
    throw e;
  }
}
const clean = (s) => s.replace(/<[^>]*>/g, " ").replace(/&nbsp;|\s/g, "");
function parseRoute(html, port, url) {
  const plain = clean(html);
  const duration = plain.match(/航程时间[：:]约?(\d+)分钟/);
  const fare = plain.match(/票价[：:]([\d元人/、.]+)/);
  if (
    !plain.includes("东渡客运码头发船时间）鼓浪屿" + port + "码头") ||
    !duration ||
    !fare?.[1].includes("元/人")
  )
    return null;
  const out = [],
    back = [];
  for (const row of html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || []) {
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((a) =>
      clean(a[1]),
    );
    if (cells.length !== 2) continue;
    cells.forEach((s, i) => {
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) (i ? back : out).push(s);
    });
  }
  if (
    [out, back].some(
      (a) => a.length < 2 || a.some((t, i) => i && t <= a[i - 1]),
    )
  )
    return null;
  return { port, url, minutes: Number(duration[1]), fare: fare[1], out, back };
}
async function ferries(read = get) {
  const [a, b, info] = await Promise.all(
    [
      ...paths.map(async ([port, id]) => {
        const url = base + "hxjpj/yk/hx/" + id + ".htm";
        return parseRoute(await read(url), port, url);
      }),
      read(faq),
    ].map((p) => p.catch(() => null)),
  );
  const sale = clean(info || "").match(
    /船票预售期(\d+)天（含当日），每日上午(\d+)点开放购买第(\d+)日/,
  );
  return {
    routes: [a, b].filter(Boolean),
    faq,
    checked: Date.now(),
    sale:
      sale &&
      sale[1] === sale[3] &&
      +sale[1] <= 60 &&
      +sale[1] > 0 &&
      +sale[2] < 12
        ? { days: +sale[1], hour: +sale[2] }
        : null,
  };
}
const places = new Map(
  "厦门:Xiamen 北京:Beijing 上海:Shanghai 广州:Guangzhou 深圳:Shenzhen 成都:Chengdu 杭州:Hangzhou 重庆:Chongqing 西安:Xian 南京:Nanjing 泉州:Quanzhou 苏州:Suzhou 香港:Hong_Kong 澳门:Macau 台北:Taipei 东京:Tokyo 大阪:Osaka 京都:Kyoto 首尔:Seoul 巴黎:Paris 伦敦:London 罗马:Rome 曼谷:Bangkok 新加坡:Singapore 巴厘岛:Bali 普吉岛:Phuket 悉尼:Sydney 纽约:New_York 洛杉矶:Los_Angeles 旧金山:San_Francisco 威尼斯:Venice 柏林:Berlin 迪拜:Dubai 伊斯坦布尔:Istanbul 瑞士:Switzerland 日本:Japan 冰岛:Iceland"
    .split(" ")
    .map((s) => s.split(":")),
);
function cleanText(s) {
  return String(s || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}
function select(items, term) {
  return items
    .filter(
      (q) =>
        q.score >= 3 &&
        /visit|attraction|view|visible|sight|island|museum|park|beach|food|sushi|breakfast|dinner|tour|walk|itinerar|hike|trail|restaurant|ferr[yie]|market|temple|scenic|castle|festival|eat |day trip|mountain|garden|hot spring|nightlife/i.test(
          q.title,
        ) &&
        q.is_answered &&
        cleanText(q.title).toLowerCase().includes(term.toLowerCase()) &&
        !/curfew|legal|visa|passport|layover|immigration|transit visa|airport|resident|customs|luggage|embassy|border|vaccin|covid|currency|credit card|language barrier|english|ATM|driving license|wifi|exchange rate|SIM card|stopover/i.test(
          q.title,
        ) &&
        q.answers?.some((a) => a.score > 0),
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((q) => {
      const a = q.answers
        .filter((a) => a.score > 0)
        .sort((a, b) => b.score - a.score)[0];
      return {
        title: cleanText(q.title).slice(0, 150),
        score: q.score,
        answerScore: a.score,
        author: cleanText(a.owner?.display_name),
        asker: cleanText(q.owner?.display_name),
        year: new Date(a.creation_date * 1000).getUTCFullYear(),
        url: "https://travel.stackexchange.com/a/" + Number(a.answer_id),
        question: "https://travel.stackexchange.com/q/" + Number(q.question_id),
        license: a.content_license,
        excerpt: cleanText(a.body).slice(0, 450),
      };
    });
}
async function posts(dest, read = get) {
  const term = (places.get(dest.replace(/市$/, "")) || dest)
    .replace(/_/g, " ")
    .trim();
  if (pause > Date.now()) return { status: "offline", items: [] };
  try {
    const query =
      "https://api.stackexchange.com/2.3/search/advanced?site=travel&sort=votes&order=desc&pagesize=20&accepted=true&min=3&title=" +
      encodeURIComponent(term);
    const data = JSON.parse(await read(query));
    if (data.backoff) pause = Date.now() + data.backoff * 1000;
    const qs = data.items
      .filter(
        (q) =>
          q.accepted_answer_id &&
          !/visa|passport|layover|airport|immigration|border/i.test(q.title),
      )
      .slice(0, 10);
    if (!qs.length) return { status: "empty", items: [] };
    const answers = JSON.parse(
      await read(
        "https://api.stackexchange.com/2.3/answers/" +
          qs.map((q) => Number(q.accepted_answer_id)).join(";") +
          "?site=travel&filter=withbody",
      ),
    );
    if (answers.backoff) pause = Date.now() + answers.backoff * 1000;
    const items = select(
      qs.map((q) => ({
        ...q,
        answers: answers.items.filter((a) => a.question_id === q.question_id),
      })),
      term,
    );
    return { status: items.length ? "ok" : "empty", items };
  } catch {
    return { status: "offline", items: [] };
  }
}
module.exports = {
  parseRoute,
  select,
  ferries,
  posts,
  queryFerry: () => memo("ferry", () => ferries()),
  async search(dest) {
    const [forum, pages, ferry] = await Promise.all([
      memo("post:" + dest, () => posts(dest)),
      memo("zh:" + dest, () => require("./chinese.cjs").collect(dest,get)).catch(()=>[]),
      /^(厦门市?|厦門市?|xiamen)$/i.test(dest.trim()) ? memo("ferry", () => ferries()).catch(()=>null) : null,
    ]);
    const route = ferry?.routes?.[0];
    const official = route ? [{
      site:"厦门轮渡官网",
      url:route.url,
      title:"东渡客运码头至鼓浪屿"+route.port+"码头",
      excerpt:"东渡客运码头到鼓浪屿"+route.port+"码头，公告航程约"+route.minutes+"分钟。仅指航行时间，另留候船和往返时间，不代表实时余票或当日班次。"
    }] : [];
    return {...forum,pages:pages.concat(official)};
  },
};
