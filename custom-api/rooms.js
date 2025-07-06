import fetch from 'node-fetch';
import { Client } from 'pg';

const owner = 'DdejjCAT';
const repo = 'fenst4r-life-rooms';
const branch = 'main';
const token = process.env.GITHUB_PAT;

const gh = (path, method = 'GET', body = null) => fetch(
  `https://api.github.com/repos/${owner}/${repo}/contents/${path}`,
  {
    method,
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github.v3+json',
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body ? JSON.stringify(body) : undefined,
  }
).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'POST only' };
  }

  const d = JSON.parse(event.body || '{}');
  const { action, room, password, fileName, base64 } = d;

  try {
    switch (action) {
      case 'register':
        try {
          await gh(`rooms/${room}`);
          return { statusCode: 409, body: JSON.stringify({ error: 'exists' }) };
        } catch (e) {
          if (e !== 404) throw e;
        }
        await gh(`rooms/${room}/.room_password`, 'PUT', {
          message: 'create',
          content: Buffer.from(password).toString('base64'),
          branch,
        });
        return { statusCode: 200, body: JSON.stringify({ message: 'created' }) };

      case 'login': {
        const f = await gh(`rooms/${room}/.room_password`);
        const saved = Buffer.from(f.content, 'base64').toString();
        if (saved === password) {
          return { statusCode: 200, body: JSON.stringify({ message: 'ok' }) };
        }
        return { statusCode: 401, body: JSON.stringify({ error: 'bad' }) };
      }

      case 'list': {
        const dir = await gh(`rooms/${room}`);
        const files = dir.filter((x) => x.type === 'file' && x.name !== '.room_password').map((x) => ({
          name: x.name,
          url: x.download_url,
        }));
        return { statusCode: 200, body: JSON.stringify({ files }) };
      }

      case 'upload': {
        let sha = null;
        try {
          sha = (await gh(`rooms/${room}/${fileName}`)).sha;
        } catch {}
        await gh(`rooms/${room}/${fileName}`, 'PUT', {
          message: `up ${fileName}`,
          content: base64,
          branch,
          ...(sha ? { sha } : {}),
        });
        return { statusCode: 200, body: JSON.stringify({ message: 'uploaded' }) };
      }

      case 'download': {
        const f = await gh(`rooms/${room}/${fileName}`);
        return { statusCode: 302, headers: { Location: f.download_url } };
      }

      default:
        return { statusCode: 400, body: JSON.stringify({ error: 'unknown' }) };
    }
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: e.toString() }) };
  }
}
