const fetch = require('node-fetch');

const owner = 'DdejjCAT';
const repo = 'fenst4r-life-rooms';
const branch = 'main';
const githubToken = process.env.GITHUB_TOKEN; // токен из env

async function ghGetFile(path) {
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, {
    headers: {
      Authorization: `token ${githubToken}`,
      Accept: 'application/vnd.github.v3+json',
    },
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  return res.json();
}

exports.handler = async function (event) {
  try {
    // Ожидается URL: /api/proxy/{mode}/{key}
    const parts = event.path.split('/');
    if (parts.length < 4) {
      return { statusCode: 400, body: 'Bad request' };
    }
    const mode = parts[2]; // rooms или download
    const key = parts[3];

    // Получаем shortlinks.json
    const shortlinksFile = await ghGetFile('rooms/shortlinks.json');
    const shortlinksJSON = Buffer.from(shortlinksFile.content, 'base64').toString('utf-8');
    const shortlinks = JSON.parse(shortlinksJSON);

    const info = shortlinks[key];
    if (!info) {
      return { statusCode: 404, body: 'Link not found' };
    }

    // Получаем файл с GitHub
    const fileRes = await fetch(
      `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/rooms/${info.room}/${info.filename}`
    );
    if (!fileRes.ok) {
      return { statusCode: 502, body: 'Error fetching file from GitHub' };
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
    return { statusCode: 500, body: e.message };
  }
};
