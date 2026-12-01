function clean(value) {
  return String(value || '').toLowerCase().normalize('NFKC')
    .replace(/[^a-z0-9\u0980-\u09ff]+/g, ' ').trim();
}
function score(a, b) {
  const x = clean(a).split(/\s+/).filter(Boolean);
  const y = new Set(clean(b).split(/\s+/).filter(Boolean));
  if (!x.length || !y.size) return 0;
  let n = 0;
  for (const word of x) if (y.has(word)) n++;
  return n / Math.max(new Set(x).size, y.size);
}
async function json(url) {
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}
async function googleBooks(title, author) {
  const q = 'intitle:' + title + (author ? ' inauthor:' + author : '');
  const data = await json('https://www.googleapis.com/books/v1/volumes?q=' +
    encodeURIComponent(q) + '&maxResults=20&printType=books');
  return (data.items || []).map(function (item) {
    const info = item.volumeInfo || {};
    const images = info.imageLinks || {};
    const url = images.thumbnail || images.medium || images.smallThumbnail;
    if (!url || score(title, info.title) < 0.25) return null;
    if (author && score(author, (info.authors || []).join(' ')) < 0.12) return null;
    return { url: url.replace(/^http:/, 'https:'), title: info.title || title, source: 'Google Books' };
  }).filter(Boolean);
}
async function openLibrary(title, author) {
  const params = new URLSearchParams({ title: title, limit: '20', fields: 'title,author_name,cover_i' });
  if (author) params.set('author', author);
  const data = await json('https://openlibrary.org/search.json?' + params.toString());
  return (data.docs || []).map(function (doc) {
    if (!doc.cover_i || score(title, doc.title) < 0.22) return null;
    if (author && score(author, (doc.author_name || []).join(' ')) < 0.10) return null;
    return { url: 'https://covers.openlibrary.org/b/id/' + doc.cover_i + '-L.jpg', title: doc.title || title, source: 'Open Library' };
  }).filter(Boolean);
}
async function bingImages(title, author) {
  const query = [title, author, 'book cover'].filter(Boolean).join(' ');
  const urls = [
    'https://www.bing.com/images/async?q=' + encodeURIComponent(query) + '&first=1&count=35&adlt=off',
    'https://www.bing.com/images/search?q=' + encodeURIComponent(query)
  ];
  let html = '';
  for (const searchUrl of urls) {
    try {
      const response = await fetch(searchUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' }
      });
      if (response.ok) {
        html = await response.text();
        if (html.includes('murl') || html.includes('iusc')) break;
      }
    } catch (e) {}
  }
  const output = [];
  const add = function (url, caption) {
    if (!url || !(url.startsWith('https://') || url.startsWith('http://'))) return;
    const relevance = Math.max(score(title, caption || ''), author ? score(author, caption || '') : 0);
    if (relevance < 0.12) return;
    if (output.some(function (item) { return item.url === url; })) return;
    output.push({ url: url, title: caption || title, source: 'Bing Images' });
  };
  const blocks = html.match(/m="[^"]+"/g) || [];
  for (const block of blocks) {
    try {
      const jsonText = block.slice(3, -1).replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'");
      const data = JSON.parse(jsonText);
      add(data.murl, data.t);
    } catch (e) {}
    if (output.length >= 15) break;
  }
  if (!output.length) {
    const matches = html.match(/"murl":"[^"]+"/g) || [];
    for (const match of matches) {
      try {
        const data = JSON.parse('{' + match + '}');
        add(data.murl, title);
      } catch (e) {}
      if (output.length >= 15) break;
    }
  }
  return output;
}
async function rokomari(title, author) {
  const q = [title, author].filter(Boolean).join(' ');
  const response = await fetch('https://www.rokomari.com/search?term=' + encodeURIComponent(q), {
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' }
  });
  if (!response.ok) return [];
  const html = await response.text();
  const links = [];
  const re = /href=["']([^"']*\/book\/[^"'?#]+)["']/gi;
  let match;
  while ((match = re.exec(html)) && links.length < 6) {
    let href = match[1];
    if (href.startsWith('/')) href = 'https://www.rokomari.com' + href;
    if (href.startsWith('https://www.rokomari.com/')) links.push(href);
  }
  // Search-engine index fallback: Rokomari, eBoighar and Bangladeshi publisher/store pages.
  if (!links.length) {
    const query = '("' + title + '" ' + author + ') (site:rokomari.com/book OR site:eboighar.com/bn/booksdetails OR site:axia.com.bd/books)';
    const engines = [
      'https://www.google.com/search?q=' + encodeURIComponent(query),
      'https://www.bing.com/search?q=' + encodeURIComponent(query)
    ];
    for (const engineUrl of engines) {
      try {
        const engineResponse = await fetch(engineUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' }
        });
        if (!engineResponse.ok) continue;
        const engineHtml = await engineResponse.text();
        const found = engineHtml.match(/https?:[^"'\\s<>]+/g) || [];
        found.forEach(function (raw) {
          const href = raw.replace(/&amp;.*$/, '').replace(/[),.;]+$/, '');
          const allowed = href.includes('rokomari.com/book/') ||
            href.includes('eboighar.com/bn/booksdetails/') ||
            href.includes('axia.com.bd/books/');
          if (allowed && links.length < 8 && !links.includes(href)) links.push(href);
        });
        if (links.length) break;
      } catch (e) {}
    }
  }
  const pages = await Promise.all(links.map(async function (href) {
    try {
      const page = await fetch(href, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!page.ok) return null;
      const body = await page.text();
      const imageMatch = body.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i) ||
        body.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
      const titleMatch = body.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i) ||
        body.match(/<title[^>]*>([^<]+)/i);
      if (!imageMatch || !titleMatch) return null;
      const pageTitle = titleMatch[1].replace(/&amp;/g, '&');
      if (score(title, pageTitle) < 0.20) return null;
      return { url: imageMatch[1].replace(/&amp;/g, '&'), title: pageTitle, source: 'Rokomari' };
    } catch (e) { return null; }
  }));
  return pages.filter(Boolean);
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const title = String((req.query && req.query.title) || '').trim().slice(0, 160);
  const author = String((req.query && req.query.author) || '').trim().slice(0, 120);
  if (!title) return res.status(400).json({ error: 'Book title is required' });
  const names = ['Rokomari/local stores', 'Bing Images', 'Google Books', 'Open Library'];
  const found = await Promise.allSettled([
    rokomari(title, author), bingImages(title, author), googleBooks(title, author), openLibrary(title, author)
  ]);
  const results = [];
  const seen = new Set();
  found.forEach(function (result) {
    if (result.status !== 'fulfilled') return;
    result.value.forEach(function (item) {
      if (!item || !item.url || !item.url.startsWith('https://') || seen.has(item.url)) return;
      seen.add(item.url);
      results.push(item);
    });
  });
  return res.status(200).json({
    results: results.slice(0, 18),
    sources: found.map(function (result, index) {
      return { name: names[index], ok: result.status === 'fulfilled',
        count: result.status === 'fulfilled' ? result.value.length : 0,
        error: result.status === 'rejected' ? String(result.reason && result.reason.message || result.reason) : undefined };
    })
  });
}
