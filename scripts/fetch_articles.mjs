// Pulls every post from Substack into src/articles-data.json. Runs before each build
// (npm "prebuild"), so the scheduled deploy picks up new posts on its own.
// Source order: Substack's archive API (full history), then the RSS feed (~20 newest).
// If both fail, the committed JSON is kept and the build carries on.
import { readFile, writeFile } from 'node:fs/promises';

const PUB = 'https://uditbatish.substack.com';
const OUT = new URL('../src/articles-data.json', import.meta.url);
const UA = { 'User-Agent': 'Mozilla/5.0 (uditbatish.com build)' };

// Substack's CDN resizes on the fly; keep the original S3 URL and ask for the width we need
const original = (url) => {
  if (!url) return null;
  const m = url.match(/https%3A%2F%2F.+$|https:\/\/substack-post-media\..+$/);
  return m ? decodeURIComponent(m[0]) : url;
};

async function fromArchive() {
  const posts = [];
  let cursor = null;
  for (let page = 0; page < 50; page++) {
    const q = new URLSearchParams({ sort: 'new', limit: '12' });
    if (cursor) q.set('cursor', cursor);
    const res = await fetch(`${PUB}/api/v1/archive?${q}`, { headers: UA });
    if (!res.ok) throw new Error(`archive ${res.status}`);
    const data = await res.json();
    for (const p of data.posts || []) {
      if (p.type !== 'newsletter') continue;        // skip podcasts, threads, notes
      posts.push({
        id: p.id,
        title: p.title.trim(),
        subtitle: (p.subtitle || p.description || '').trim(),
        date: p.post_date,
        url: p.canonical_url,
        cover: original(p.cover_image),
        minutes: Math.max(1, Math.round((p.wordcount || 0) / 230)),
        paid: p.audience !== 'everyone',
        tint: p.coverImagePalette?.DarkMuted?.rgb?.map(Math.round) || null,
      });
    }
    cursor = data.nextCursor;
    if (!cursor) break;
  }
  return posts;
}

async function fromFeed() {
  const res = await fetch(`${PUB}/feed`, { headers: UA });
  if (!res.ok) throw new Error(`feed ${res.status}`);
  const xml = await res.text();
  const tag = (s, t) => {
    const m = s.match(new RegExp(`<${t}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`));
    return m ? m[1].trim() : '';
  };
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => ({
    id: tag(it, 'guid'),
    title: tag(it, 'title'),
    subtitle: tag(it, 'description'),
    date: new Date(tag(it, 'pubDate')).toISOString(),
    url: tag(it, 'link'),
    cover: original(it.match(/<enclosure[^>]*url="([^"]+)"/)?.[1]),
    minutes: null,
    paid: false,
    tint: null,
  }));
}

let saved = [];
try { saved = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* first run */ }

let fresh = [];
for (const source of [fromArchive, fromFeed]) {
  try { fresh = await source(); if (fresh.length) { console.log(`articles: ${fresh.length} from ${source.name}`); break; } }
  catch (e) { console.warn(`articles: ${source.name} failed (${e.message})`); }
}

// Merge by URL so a post never drops off, even if Substack stops listing it
const byUrl = new Map(saved.map((p) => [p.url, p]));
for (const p of fresh) byUrl.set(p.url, { ...byUrl.get(p.url), ...p, minutes: p.minutes ?? byUrl.get(p.url)?.minutes ?? null, tint: p.tint ?? byUrl.get(p.url)?.tint ?? null });
const all = [...byUrl.values()].sort((a, b) => b.date.localeCompare(a.date));

if (!fresh.length) console.warn(`articles: keeping ${all.length} saved posts`);
await writeFile(OUT, JSON.stringify(all, null, 2) + '\n');
