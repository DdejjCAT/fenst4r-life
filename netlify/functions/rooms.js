import fetch from 'node-fetch';

const owner = 'DdejjCAT';
const repo = 'fenst4r-life-rooms';
const branch = 'main';
const token = process.env.GITHUB_PAT;

if (!token) {
  console.error('Error: No GitHub token in GITHUB_PAT env variable');
}

async function gh(path, method = 'GET', body = null) {
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  const headers = {
    Authorization: `token ${token}`,
    Accept: 'application/vnd.github.v3+json',
  };
  if (body) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub API error ${res.status}: ${text}`);
  }
  return res.json();
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed, POST only' };
  }

  if (!token) {
    return { statusCode: 500, body: JSON.stringify({ error: 'GitHub token not configured' }) };
  }

  let d;
  try {
    d = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: 'Invalid JSON' }) };
  }

  const { action, room, password, fileName, base64, nick } = d;

  try {
    switch (action) {
      case 'register': {
        if (!room || !password) {
          return { statusCode: 400, body: JSON.stringify({ error: 'Missing room or password' }) };
        }
        try {
          await gh(`rooms/${room}`);
          return { statusCode: 409, body: JSON.stringify({ error: 'Room already exists' }) };
        } catch (e) {
          if (!e.message.includes('404')) throw e;
        }
        await gh(`rooms/${room}/.room_password`, 'PUT', {
          message: 'Create room password',
          content: Buffer.from(password).toString('base64'),
          branch,
        });
        return { statusCode: 200, body: JSON.stringify({ message: 'Room created' }) };
      }

      case 'login': {
        if (!room || !password) {
          return { statusCode: 400, body: JSON.stringify({ error: 'Missing room or password' }) };
        }
        const f = await gh(`rooms/${room}/.room_password`);
        const saved = Buffer.from(f.content, 'base64').toString();
        if (saved === password) {
          return { statusCode: 200, body: JSON.stringify({ message: 'Login success' }) };
        }
        return { statusCode: 401, body: JSON.stringify({ error: 'Invalid password' }) };
      }

      case 'create_shared_link': {
        if (!room || !fileName) {
          return { statusCode: 400, body: JSON.stringify({ error: 'Missing room or fileName' }) };
        }

        let shortlinks = {};
        try {
          const file = await gh('rooms/shortlinks.json');
          const decoded = Buffer.from(file.content, 'base64').toString();
          shortlinks = JSON.parse(decoded);
        } catch (e) {
          if (!e.message.includes('404')) {
            return { statusCode: 500, body: JSON.stringify({ error: 'Failed to read shortlinks.json', detail: e.message }) };
          }
        }

        let key;
        do {
          key = Math.random().toString(36).slice(2, 10);
        } while (shortlinks[key]);

        shortlinks[key] = { room, filename: fileName };

        let sha = null;
        try {
          const existing = await gh('rooms/shortlinks.json');
          sha = existing.sha;
        } catch {}

        const body = {
          message: `Add shared link for ${fileName} in ${room}`,
          content: Buffer.from(JSON.stringify(shortlinks, null, 2)).toString('base64'),
          branch,
          ...(sha ? { sha } : {}),
        };

        try {
          await gh('rooms/shortlinks.json', 'PUT', body);
        } catch (e) {
          return { statusCode: 500, body: JSON.stringify({ error: 'Failed to write shortlinks.json', detail: e.message }) };
        }

        const url = `https://fenst4r.life/api/proxy/rooms/${key}`;
        return {
          statusCode: 200,
          body: JSON.stringify({ url }),
        };
      }

      case 'list': {
        if (!room) {
          return { statusCode: 400, body: JSON.stringify({ error: 'Missing room' }) };
        }
        const dir = await gh(`rooms/${room}`);
        const files = dir
          .filter((x) => x.type === 'file' && x.name !== '.room_password')
          .map((x) => ({ name: x.name, url: x.download_url }));
        return { statusCode: 200, body: JSON.stringify({ files }) };
      }

      case 'upload': {
        if (!room || !fileName || !base64) {
          return { statusCode: 400, body: JSON.stringify({ error: 'Missing room, fileName or base64 content' }) };
        }
        let sha = null;
        try {
          const existing = await gh(`rooms/${room}/${fileName}`);
          sha = existing.sha;
        } catch {}
        await gh(`rooms/${room}/${fileName}`, 'PUT', {
          message: `Upload ${fileName}`,
          content: base64,
          branch,
          ...(sha ? { sha } : {}),
        });
        return { statusCode: 200, body: JSON.stringify({ message: 'File uploaded' }) };
      }

      case 'download': {
        if (!room || !fileName) {
          return { statusCode: 400, body: JSON.stringify({ error: 'Missing room or fileName' }) };
        }
        const f = await gh(`rooms/${room}/${fileName}`);
        return {
          statusCode: 302,
          headers: { Location: f.download_url },
          body: '',
        };
      }

      case 'get_shared_link': {
        if (!nick) {
          return { statusCode: 400, body: JSON.stringify({ error: 'Missing nick' }) };
        }

        let shortlinks = {};
        try {
          const file = await gh('rooms/shortlinks.json');
          shortlinks = JSON.parse(Buffer.from(file.content, 'base64').toString());
        } catch (e) {
          if (!e.message.includes('404')) {
            throw e;
          }
        }

        if (!shortlinks[nick]) {
          return { statusCode: 404, body: JSON.stringify({ error: 'Shared link not found' }) };
        }

        const { room, filename } = shortlinks[nick];

        return {
          statusCode: 200,
          body: JSON.stringify({ room, file: filename }),
        };
      }

      default:
        return { statusCode: 400, body: JSON.stringify({ error: 'Unknown action' }) };
    }
  } catch (e) {
    console.error(e);
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
}
