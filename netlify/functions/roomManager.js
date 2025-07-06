const crypto = require('crypto');
const fetch = require('node-fetch');
const OWNER = 'DdejjCAT';
const REPO = 'fenst4r-life';
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

async function getFileSha(path) {
  const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`, {
    headers: { Authorization: `token ${GITHUB_TOKEN}` }
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('GitHub API error');
  const json = await res.json();
  return json.sha;
}

async function createOrUpdateFile(path, content, message, sha = null) {
  const body = {
    message,
    content: Buffer.from(content).toString('base64'),
  };
  if (sha) body.sha = sha;

  const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`, {
    method: 'PUT',
    headers: {
      Authorization: `token ${GITHUB_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(`GitHub update error: ${JSON.stringify(err)}`);
  }
  return await res.json();
}

function generateRoomId(length = 6) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let id = '';
  for(let i=0; i<length; i++) {
    id += chars.charAt(Math.floor(Math.random()*chars.length));
  }
  return id;
}

exports.handler = async function(event) {
  try {
    if (event.httpMethod !== 'POST') {
      return { statusCode: 405, body: 'Method Not Allowed' };
    }
    const data = JSON.parse(event.body);
    const action = data.action;

    if (action === 'create') {
      const { password, content } = data;
      if (!password) return { statusCode: 400, body: 'Password required' };
      const roomId = generateRoomId();

      const passwordHash = sha256(password);
      const roomData = {
        passwordHash,
        content,
        createdAt: new Date().toISOString()
      };

      const path = `rooms/${roomId}.json`;
      await createOrUpdateFile(path, JSON.stringify(roomData, null, 2), `Создана комната ${roomId}`);

      return { statusCode: 200, body: JSON.stringify({ roomId }) };
    }

    if (action === 'load') {
      const { roomId, password } = data;
      if (!roomId || !password) return { statusCode: 400, body: 'roomId и password обязательны' };

      const path = `rooms/${roomId}.json`;
      const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`, {
        headers: { Authorization: `token ${GITHUB_TOKEN}` }
      });
      if (res.status === 404) return { statusCode: 404, body: 'Комната не найдена' };
      if (!res.ok) throw new Error('GitHub API error при загрузке');

      const json = await res.json();
      const roomData = JSON.parse(Buffer.from(json.content, 'base64').toString());

      if (sha256(password) !== roomData.passwordHash) {
        return { statusCode: 403, body: 'Неверный пароль' };
      }

      return { statusCode: 200, body: JSON.stringify({ content: roomData.content }) };
    }

    if (action === 'save') {
      const { roomId, password, content } = data;
      if (!roomId || !password) return { statusCode: 400, body: 'roomId и password обязательны' };

      const path = `rooms/${roomId}.json`;
      const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`, {
        headers: { Authorization: `token ${GITHUB_TOKEN}` }
      });
      if (res.status === 404) return { statusCode: 404, body: 'Комната не найдена' };
      if (!res.ok) throw new Error('GitHub API error при сохранении');

      const json = await res.json();
      const roomData = JSON.parse(Buffer.from(json.content, 'base64').toString());

      if (sha256(password) !== roomData.passwordHash) {
        return { statusCode: 403, body: 'Неверный пароль' };
      }

      const sha = json.sha;
      roomData.content = content;

      await createOrUpdateFile(path, JSON.stringify(roomData, null, 2), `Обновлена комната ${roomId}`, sha);

      return { statusCode: 200, body: JSON.stringify({ status: 'success' }) };
    }

    return { statusCode: 400, body: 'Неизвестное действие' };
  } catch (e) {
    return { statusCode: 500, body: e.message };
  }
};
