import fetch from 'node-fetch';

const owner = 'DdejjCAT';
const repo = 'fenst4r-life-rooms';
const branch = 'main';
const token = process.env.GITHUB_PAT;

const gh = (path, method = 'GET', body = null) =>
  fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, {
    method,
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github.v3+json',
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).then(r => (r.ok ? r.json() : Promise.reject(r.status)));

export async function handler(event) {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'POST only' };

  const d = JSON.parse(event.body || '{}');
  const { action, room, password, fileName, base64, nick } = d;

  const b64pass = password && Buffer.from(password).toString('base64');

  try {
    switch (action) {
      case 'register':
        try {
          await gh(`rooms/${room}`);
          return err('exists', 409);
        } catch {}
        await gh(`rooms/${room}/.room_password`, 'PUT', {
          message: 'create',
          content: b64pass,
          branch,
        });
        return ok({ message: 'created' });

      case 'login': {
        const f = await gh(`rooms/${room}/.room_password`);
        return Buffer.from(f.content, 'base64').toString() === password
          ? ok({ message: 'ok' })
          : err('bad', 401);
      }

      case 'list': {
        const dir = await gh(`rooms/${room}`);
        return ok({
          files: dir
            .filter(x => x.type === 'file' && x.name !== '.room_password')
            .map(x => ({ name: x.name, url: x.download_url })),
        });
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
        return ok({ message: 'uploaded' });
      }

      case 'download': {
        const f = await gh(`rooms/${room}/${fileName}`);
        return {
          statusCode: 302,
          headers: { Location: f.download_url },
        };
      }

      // --- Shared links ---

      case 'create_shared_link': {
        if (!room || !fileName) return err('room и fileName обязательны', 400);
        // Генерируем случайный ник (8 символов)
        const nickGenerated = Math.random().toString(36).slice(2, 10);
        const path = `shared/${nickGenerated}.json`;
        const contentObj = { room, file: fileName };
        const contentB64 = Buffer.from(JSON.stringify(contentObj)).toString('base64');

        // Проверяем, существует ли уже
        try {
          await gh(path);
          return err('shared link уже существует', 409);
        } catch {}

        await gh(path, 'PUT', {
          message: `Create shared link ${nickGenerated}`,
          content: contentB64,
          branch,
        });

        return ok({
          message: 'shared link created',
          nick: nickGenerated,
          url: `https://fenst4r.life/shared/index.html#${nickGenerated}`,
        });
      }

      case 'get_shared_link': {
        if (!nick) return err('nick обязателен', 400);
        try {
          const file = await gh(`shared/${nick}.json`);
          const data = JSON.parse(Buffer.from(file.content, 'base64').toString());
          return ok(data);
        } catch {
          return err('shared link не найден', 404);
        }
      }

      default:
        return err('unknown');
    }
  } catch (e) {
    return err(e.toString(), 500);
  }

  function ok(o) {
    return { statusCode: 200, body: JSON.stringify(o) };
  }
  function err(m, c = 400) {
    return { statusCode: c, body: JSON.stringify({ error: m }) };
  }
}
