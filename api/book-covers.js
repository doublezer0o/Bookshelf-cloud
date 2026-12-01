const normalize = (value = '') =>
  String(value).toLowerCase().normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function similarity(a, b) {
  const left = new Set(normalize(a).split(/\s+/).filter(x => x.length > 1));
  const right = new Set(normalize(b).split(/\s+/).filter(x => x.length > 1));
  if (!left.size || !right.size) return 0;
  let matches = 0;
  for (const word of left) if (right.has(word)) matches++;
  return matches / Math.max(left.size, right.size);
}

async function getJson(url) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'BookshelfCloud/1.0' },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error('Source returned ' + response.status);
  return response.json();
}

async function searchGoogleBooks(title, author) {
  const q = 'intitle:' + title + (author ? ' inauthor:' + author : '');
  const data = await getJson('https://www.googleapis.com/books/v1/volumes?q=' +
    encodeURIComponent(q) + '&maxResults=20&printType=books');
  return (data.items || []).flatMap(item => {
    const info = item.volumeInfo || {};
    const images = info.imageLinks || {};
    const image = images.thumbnail || images.medium || images.smallThumbnail;
    if (!image) return [];
    if (similarity(title, info.title || '') < 0.28) return [];
    if (author && similarity(author, (info.authors || []).join(' ')) < 0.15) return [];
    return [{ url: image.replace(/^http:/, 'https:'), title: info.title || title, source: 'Google Books' }];
  });
}

async function searchOpenLibrary(title, author) {
  const params = new URLSearchParams({ title, limit: '20', fields: 'title,author_name,cover_i' });
  if (author) params.set('author', author);
  const data = await getJson('https://openlibrary.org/search.json?' + params);
  return (data.docs || []).flatMap(doc => {
    if (!doc.cover_i || similarity(title, doc.title || '') < 0.25) return [];
    if (author && similarity(author, (doc.author_name || []).join(' ')) < 0.12) return [];
    return [{ url: 'https://covers.openlibrary.org/b/id/' + doc.cover_i + '-L.jpg', title: doc.title || title, source: 'Open Library' }];
  });
}

function metaContent(html, property) {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp('<meta[^>]+property=["\\']' + escaped + '["\\'][^>]+content=["\\']([^"\\']+)', 'i'),
    new RegExp('<meta[^>]+content=["\\']([^"\\']+)["\\'][^>]+property=["\\']' + escaped + '["\\']', 'i')
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match) return match[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  }
  return '';
}

async function searchRokomari(title, author) {
  const query = [title, author].filter(Boolean).join(' ');
  const searchUrl = 'https://www.rokomari.com/search?term=' + encodeURIComponent(query);
  const response = await fetch(searchUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; BookshelfCoverSearch/1.0)',
      Accept: 'text/html'
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error('Rokomari search returned ' + response.status);
  const html = await response.text();
  const hrefs = [...html.matchAll(/href=["']((?:https?:\\/\\/www\\.rokomari\\.com)?\\/book\\/[^"'?#]+)["']/gi)]
    .map(match => match[1].startsWith('http') ? match[1] : 'https://www.rokomari.com' + match[1]);
  const pages = [...new Set(hrefs)].slice(0, 8);
  const results = await Promise.all(pages.map(async pageUrl => {
    try {
      const page = await fetch(pageUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BookshelfCoverSearch/1.0)' },
        signal: AbortSignal.timeout(10000)
      });
      if (!page.ok) return null;
      const pageHtml = await page.text();
      const image = metaContent(pageHtml, 'og:image') ||
        (pageHtml.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)/i) || [])[1];
      const pageTitle = metaContent(pageHtml, 'og:title') ||
        (pageHtml.match(/<title[^>]*>([^<]+)/i) || [])[1] || title;
      const plain = pageTitle.replace(/&amp;/g, '&');
      if (!image || similarity(title, plain) < 0.22) return null;
      return { url: image, title: plain, source: 'Rokomari' };
    } catch (_) { return null; }
  }));
  return results.filter(Boolean);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const title = String(req.query.title || '').trim().slice(0, 180);
  const author = String(req.query.author || '').trim().slice(0, 120);
  if (!title) return res.status(400).json({ error: 'Book title is required' });

  const sources = await Promise.allSettled([
    searchRokomari(title, author),
    searchGoogleBooks(title, author),
    searchOpenLibrary(title, author)
  ]);
  const all = sources.flatMap(result => result.status === 'fulfilled' ? result.value : []);
  const unique = [];
  const seen = new Set();
  for (const item of all) {
    if (!item?.url || !/^https:\/\//i.test(item.url) || seen.has(item.url)) continue;
    seen.add(item.url);
    unique.push(item);
  }
  return res.status(200).json({
    results: unique.slice(0, 18),
    sources: sources.map((result, index) => ({
      name: ['Rokomari', 'Google Books', 'Open Library'][index],
      ok: result.status === 'fulfilled'
    }))
  });
}
