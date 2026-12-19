"use strict";
const https = require("node:https");

// Only the destination and fixed search terms leave this module.
function searchWeb(destination, key) {
  const body = JSON.stringify({
    query: destination + " 自由行攻略 游记 小红书 景点 美食 预约 路线",
    freshness: "oneYear",
    summary: true,
    count: 12,
  });
  return new Promise((resolve, reject) => {
    const request = https.request(
      "https://api.bochaai.com/v1/web-search",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          reject(Error("search unavailable"));
          return;
        }
        const chunks = [];
        let size = 0;
        res.on("data", (chunk) => {
          if ((size += chunk.length) > 600000)
            return request.destroy(Error("response limit"));
          chunks.push(chunk);
        });
        res.on("error", reject);
        res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      },
    );
    const timeout = setTimeout(
      () => request.destroy(Error("search timeout")),
      4000,
    );
    request.on("error", reject).on("close", () => clearTimeout(timeout));
    request.end(body);
  });
}
const clean = (s) =>
  typeof s === "string"
    ? s
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    : "";
const term = (s) => s.trim().replace(/市$/, "").toLowerCase();
function selectPages(raw, dest) {
  const pages = JSON.parse(raw)?.data?.webPages?.value;
  if (!Array.isArray(pages)) throw Error("invalid search response");
  const found = [];
  for (const p of pages.slice(0, 20)) {
    let u;
    try {
      u = new URL(p.url);
    } catch {
      continue;
    }
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      u.href.length > 400
    )
      continue;
    const host = u.hostname.replace(/^www\./, "");
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host)) continue;
    const red = /(^|\.)xiaohongshu\.com$/.test(host);
    if (
      !red &&
      !/(^|\.)(gov\.cn|mafengwo\.cn|ctrip\.com|qyer\.com|dianping\.com|bilibili\.com|youxiake\.com|zhihu\.com|travelchina\.gov\.cn|japan\.travel|visitjapan\.cn|qunar\.com|douban\.com|weixin\.qq\.com|people\.com\.cn|xinhuanet\.com)$/.test(
        host,
      )
    )
      continue;
    if (
      red &&
      !/^\/(explore|discovery\/item)\/[a-f0-9]{24}\/?$/i.test(u.pathname)
    )
      continue;
    const title = clean(p.name).slice(0, 70);
    const excerpt = (clean(p.snippet) || clean(p.summary)).slice(0, 420);
    if (
      !title ||
      excerpt.length < 25 ||
      !term(title + excerpt).includes(term(dest))
    )
      continue;
    if (
      !/景点|攻略|游记|游玩|旅行|出游|美食|路线|预约|景区|门票|游览/.test(
        title + excerpt,
      )
    )
      continue;
    if (/代运营|引流|推广服务|代写|笔记模板|营销教程/.test(title + excerpt))
      continue;
    if (red) u.search = "";
    u.hash = "";
    if (
      found.some(
        (x) => x.url === u.href || x.title === title || x.excerpt === excerpt,
      )
    )
      continue;
    found.push({
      site: red ? "小红书" : host,
      title,
      excerpt,
      url: u.href,
      year: /^\d{4}-/.test(p.datePublished)
        ? p.datePublished.slice(0, 4)
        : undefined,
      red,
    });
  }
  return found;
}
async function collect(
  dest,
  read,
  key = process.env.WITHUS_BOCHA_KEY?.trim(),
  web = searchWeb,
) {
  const wiki =
    "https://zh.wikivoyage.org/w/api.php?action=query&format=json&formatversion=2&prop=extracts&explaintext=1&variant=zh-cn&converttitles=1&redirects=1&titles=" +
    encodeURIComponent(dest.replace(/市$/, ""));
  const results = await Promise.allSettled([
    read(wiki).then((raw) => {
      const page = JSON.parse(raw)?.query?.pages?.[0];
      if (!page?.pageid || !page.extract || page.ns !== 0) return [];
      return [
        {
          site: "中文维基导游",
          title: page.title,
          url: "https://zh.wikivoyage.org/?curid=" + Number(page.pageid),
          excerpt: page.extract.slice(0, 40000),
        },
      ];
    }),
    ...(key ? [web(dest, key).then((raw) => selectPages(raw, dest))] : []),
  ]);
  return results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}
// Rank cached public text locally. Never cache a user's schedule or preferences.
function rank(pages, input) {
  const text = [
    input.priority,
    input.preference,
    ...input.trip.itinerary
      .slice(input.day, input.day + input.days)
      .flat()
      .map((a) => a.title),
    ...input.trip.favorites.map((f) => f.title),
  ].join(" ");
  const tokens = new Set();
  for (const m of text.matchAll(/(?=([\u4e00-\u9fff]{2}))/g)) {
    tokens.add(m[1]);
    if (tokens.size >= 120) break;
  }
  const score = (s) =>
    [...tokens].reduce((n, t) => n + Number(s.includes(t)), 0);
  const sorted = pages
    .map((p) => {
      const parts = p.excerpt
        .split(/\n|(?<=。)/)
        .map(clean)
        .filter((s) => s.length >= 12);
      const excerpt = parts
        .map((s) => ({
          s,
          n:
            score(s) * 3 +
            Number(/预约|码头|渡轮|美食|夜市|游览|轮渡|餐厅|公园|参观/.test(s)),
        }))
        .sort((a, b) => b.n - a.n)
        .slice(0, 4)
        .map((x) => x.s)
        .join(" ")
        .slice(0, 360);
      return {
        ...p,
        excerpt,
        weight: score(p.title + excerpt) + (p.red ? 2 : 0),
      };
    })
    .filter((p) => p.excerpt.length >= 12)
    .sort((a, b) => b.weight - a.weight);
  return sorted
    .filter((p, i) => sorted.findIndex((q) => q.site === p.site) === i)
    .slice(0, 3);
}
module.exports = { collect, rank, selectPages };
