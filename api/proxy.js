const fetch = require('node-fetch');

const owner = 'DdejjCAT';
const repo = 'fenst4r-life-rooms';
const branch = 'main';
const githubToken = process.env.GITHUB_TOKEN;

async function ghGetFile(path) {
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, {
    headers: {
      Authorization: `token ${githubToken}`,
      Accept: 'application/vnd.github.v3+json',
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub API ${res.status}: ${text}`);
  }
  return res.json();
}

exports.handler = async function(event) {
  try {
    const parts = event.path.split('/').filter(Boolean);
    // Пример parts: ['api','proxy','download','key'] или ['api','proxy','rooms','key']

    if (parts.length < 4) {
      return { statusCode: 400, body: 'Bad request' };
    }

    const mode = parts[2]; // 'download' или 'rooms' или иное
    const key = decodeURIComponent(parts[3]);

    // Загружаем shortlinks.json из репо
    const shortlinksFile = await ghGetFile('rooms/shortlinks.json');
    const shortlinksJSON = Buffer.from(shortlinksFile.content, 'base64').toString('utf-8');
    const shortlinks = JSON.parse(shortlinksJSON);

    const info = shortlinks[key];
    if (!info) {
      return { statusCode: 404, body: 'Link not found' };
    }

    // Сформируем путь к файлу в репозитории
    const filePath = `rooms/${info.room}/${info.filename}`;

    // Получаем файл через GitHub API (raw содержимое), используя API, чтобы избежать проблем с приватностью
    const fileRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`, {
      headers: {
        Authorization: `token ${githubToken}`,
        Accept: 'application/vnd.github.v3.raw'  // Получаем именно raw содержимое
      }
    });

    if (!fileRes.ok) {
      const text = await fileRes.text();
      return { statusCode: 502, body: `Error fetching file from GitHub: ${fileRes.status} - ${text}` };
    }

    const contentType = fileRes.headers.get('content-type') || 'application/octet-stream';
    const buffer = await fileRes.buffer();

    const headers = {
      'Content-Type': contentType,
    };

    if (mode === 'download') {
      headers['Content-Disposition'] = `attachment; filename="${info.filename}"`;
    }

    return {
      statusCode: 200,
      headers,
      body: buffer.toString('base64'),
      isBase64Encoded: true,
    };

  } catch (e) {
    return {
      statusCode: 500,
      body: e.message,
    };
  }
};
