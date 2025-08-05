// netlify/functions/chat.js

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const DATA_FILE = path.join(__dirname, 'data.json');
const SECRET = 'your-very-secret-key-change-this';

function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    const initData = {
      users: [], // {nick, passwordHash, avatarBase64}
      channels: [
        { id: 'general', name: 'General' },
        { id: 'random', name: 'Random' }
      ],
      messages: {
        general: [],
        random: []
      }
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initData, null, 2));
    return initData;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE));
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

function verifyPassword(password, hash) {
  return bcrypt.compareSync(password, hash);
}

function generateToken(user) {
  return jwt.sign({ nick: user.nick }, SECRET, { expiresIn: '7d' });
}

function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch (e) {
    return null;
  }
}

exports.handler = async function(event) {
  // event.httpMethod: GET/POST
  // event.queryStringParameters
  // event.body (string)
  const data = loadData();

  if (event.httpMethod === 'POST') {
    let body = {};
    try {
      body = JSON.parse(event.body);
    } catch {
      return { statusCode: 400, body: JSON.stringify({ error: 'Invalid JSON' }) };
    }

    switch(body.action) {
      case 'register': {
        const { nick, password, avatarBase64 } = body;
        if (!nick || !password) {
          return { statusCode: 400, body: JSON.stringify({ error: 'Nick and password required' }) };
        }
        if (data.users.find(u => u.nick === nick)) {
          return { statusCode: 409, body: JSON.stringify({ error: 'Nick exists' }) };
        }
        data.users.push({
          nick,
          passwordHash: hashPassword(password),
          avatarBase64: avatarBase64 || null,
        });
        saveData(data);
        return { statusCode: 200, body: JSON.stringify({ success: true }) };
      }

      case 'login': {
        const { nick, password } = body;
        if (!nick || !password) {
          return { statusCode: 400, body: JSON.stringify({ error: 'Nick and password required' }) };
        }
        const user = data.users.find(u => u.nick === nick);
        if (!user || !verifyPassword(password, user.passwordHash)) {
          return { statusCode: 401, body: JSON.stringify({ error: 'Invalid nick or password' }) };
        }
        const token = generateToken(user);
        return { statusCode: 200, body: JSON.stringify({ token, nick }) };
      }

      case 'sendMessage': {
        const token = event.headers.authorization?.replace('Bearer ', '');
        const userData = verifyToken(token);
        if (!userData) {
          return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized' }) };
        }
        const { channel, message } = body;
        if (!channel || !message) {
          return { statusCode: 400, body: JSON.stringify({ error: 'Channel and message required' }) };
        }
        if (!data.channels.find(c => c.id === channel)) {
          return { statusCode: 400, body: JSON.stringify({ error: 'Invalid channel' }) };
        }
        const user = data.users.find(u => u.nick === userData.nick);
        if (!user) {
          return { statusCode: 401, body: JSON.stringify({ error: 'User not found' }) };
        }

        const newMsg = {
          id: Date.now(),
          nick: user.nick,
          avatarBase64: user.avatarBase64,
          message,
          timestamp: new Date().toISOString(),
        };
        if (!data.messages[channel]) data.messages[channel] = [];
        data.messages[channel].push(newMsg);
        saveData(data);

        return { statusCode: 200, body: JSON.stringify({ success: true, message: newMsg }) };
      }

      default:
        return { statusCode: 400, body: JSON.stringify({ error: 'Unknown action' }) };
    }
  }

  // GET requests: authorize и отдать данные
  if (event.httpMethod === 'GET') {
    const url = new URL(event.rawUrl);
    const action = url.searchParams.get('action');
    if (action === 'channels') {
      // нужен токен
      const token = event.headers.authorization?.replace('Bearer ', '');
      if (!verifyToken(token)) return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized' }) };
      return { statusCode: 200, body: JSON.stringify(data.channels) };
    }

    if (action === 'messages') {
      const token = event.headers.authorization?.replace('Bearer ', '');
      if (!verifyToken(token)) return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized' }) };
      const channel = url.searchParams.get('channel') || 'general';
      if (!data.channels.find(c => c.id === channel)) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Invalid channel' }) };
      }
      return { statusCode: 200, body: JSON.stringify(data.messages[channel] || []) };
    }

    return { statusCode: 400, body: JSON.stringify({ error: 'Unknown GET action' }) };
  }

  return { statusCode: 405, body: 'Method Not Allowed' };
};
