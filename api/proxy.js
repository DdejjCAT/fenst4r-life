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
    // Ожидается: ['api','proxy','download','key']
    if (parts.length < 4) {
      return { statusCode: 400, body: 'Bad request' };
    }

    const mode = parts[2]; // например, 'download'
    const key = decodeURIComponent(parts[3]);

    // Получаем shortlinks.json из репозитория
    const shortlinksFile = await ghGetFile('rooms/shortlinks.json');
    const shortlinksJSON = Buffer.from(shortlinksFile.content, 'base64').toString('utf-8');
    const shortlinks = JSON.parse(shortlinksJSON);

    const info = shortlinks[key];
    if (!info) {
      return { statusCode: 404, body: 'Link not found' };
    }

    // Формируем прямую ссылку на GitHub raw по нужному формату
    const url = `https://github.com/${owner}/${repo}/raw/refs/heads/${branch}/rooms/${info.room}/${encodeURIComponent(info.filename)}`;

    // Возвращаем ссылку в JSON
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    };

  } catch (e) {
    return {
      statusCode: 500,
      body: e.message,
    };
  }
};
