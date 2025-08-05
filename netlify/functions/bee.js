const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'change_me_please';
const CONNECTION_STRING = process.env.NEON_CONNECTION;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

async function connect() {
  const client = new Client({ connectionString: CONNECTION_STRING });
  await client.connect();
  return client;
}

function generateToken(user) {
  return jwt.sign({ id: user.id, nick: user.nick }, SECRET, { expiresIn: '7d' });
}

function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
}

async function respond(statusCode, body, client) {
  if (client) await client.end();
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  };
}

exports.handler = async function(event) {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: CORS_HEADERS,
      body: '',
    };
  }

  const client = await connect();

  if (event.httpMethod === 'POST') {
    let body;
    try {
      body = JSON.parse(event.body);
    } catch {
      return respond(400, { error: 'Invalid JSON' }, client);
    }

    switch(body.action) {
      case 'register': {
        const { nick, password, avatarBase64 } = body;
        if (!nick || !password) {
          return respond(400, { error: 'Nick and password required' }, client);
        }

        const exists = await client.query('SELECT 1 FROM users WHERE nick = $1', [nick]);
        if (exists.rowCount > 0) {
          return respond(409, { error: 'Nick already exists' }, client);
        }

        const hash = bcrypt.hashSync(password, 10);
        await client.query(
          'INSERT INTO users (nick, password_hash, avatar_base64) VALUES ($1, $2, $3)',
          [nick, hash, avatarBase64 || null]
        );
        return respond(200, { success: true }, client);
      }

      case 'login': {
        const { nick, password } = body;
        if (!nick || !password) {
          return respond(400, { error: 'Nick and password required' }, client);
        }
        const res = await client.query('SELECT id, nick, password_hash FROM users WHERE nick = $1', [nick]);
        if (res.rowCount === 0) {
          return respond(401, { error: 'Invalid nick or password' }, client);
        }
        const user = res.rows[0];
        if (!bcrypt.compareSync(password, user.password_hash)) {
          return respond(401, { error: 'Invalid nick or password' }, client);
        }
        const token = generateToken(user);
        return respond(200, { token, nick: user.nick }, client);
      }

      case 'sendMessage': {
        const token = event.headers.authorization?.replace('Bearer ', '');
        const userData = verifyToken(token);
        if (!userData) {
          return respond(401, { error: 'Unauthorized' }, client);
        }
        const { channel, message } = body;
        if (!channel || !message) {
          return respond(400, { error: 'Channel and message required' }, client);
        }
        const chRes = await client.query('SELECT 1 FROM channels WHERE id = $1', [channel]);
        if (chRes.rowCount === 0) {
          return respond(400, { error: 'Invalid channel' }, client);
        }

        await client.query(
          'INSERT INTO messages (channel_id, user_id, message) VALUES ($1, $2, $3)',
          [channel, userData.id, message]
        );
        return respond(200, { success: true }, client);
      }

      default:
        return respond(400, { error: 'Unknown action' }, client);
    }
  }

  if (event.httpMethod === 'GET') {
    const url = new URL(event.rawUrl);
    const action = url.searchParams.get('action');
    const token = event.headers.authorization?.replace('Bearer ', '');
    const userData = verifyToken(token);
    if (!userData) {
      return respond(401, { error: 'Unauthorized' }, client);
    }

    switch(action) {
      case 'channels': {
        const res = await client.query('SELECT id, name FROM channels ORDER BY id');
        return respond(200, res.rows, client);
      }
      case 'messages': {
        const channel = url.searchParams.get('channel') || 'general';
        const chRes = await client.query('SELECT 1 FROM channels WHERE id = $1', [channel]);
        if (chRes.rowCount === 0) {
          return respond(400, { error: 'Invalid channel' }, client);
        }
        const res = await client.query(
          `SELECT m.id, m.message, m.timestamp, u.nick, u.avatar_base64
           FROM messages m
           JOIN users u ON m.user_id = u.id
           WHERE m.channel_id = $1
           ORDER BY m.timestamp ASC
           LIMIT 100`,
          [channel]
        );
        return respond(200, res.rows, client);
      }
      default:
        return respond(400, { error: 'Unknown GET action' }, client);
    }
  }

  return respond(405, 'Method Not Allowed', client);
};
