const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'your_secret_key';
const CONNECTION_STRING = process.env.DATABASE_URL || process.env.NEON_CONNECTION;

const client = new Client({
  connectionString: CONNECTION_STRING,
  ssl: { rejectUnauthorized: false }
});

let connected = false;
async function connect() {
  if (!connected) {
    try {
      await client.connect();
      connected = true;
      console.log('Connected to DB');
    } catch (e) {
      console.error('DB connection error:', e);
      throw e;
    }
  }
}

function generateToken(user) {
  return jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: '7d' });
}

async function authorize(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
}

function response(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  };
}

async function handler(event, context) {
  try {
    console.log('Request method:', event.httpMethod);
    await connect();

    if (event.httpMethod === 'OPTIONS') {
      return response(200, 'OK');
    }

    if (event.httpMethod !== 'POST') {
      return response(405, 'Method Not Allowed');
    }

    let body = {};
    try {
      body = JSON.parse(event.body);
    } catch (e) {
      return response(400, 'Invalid JSON');
    }

    const { action, token } = body;
    const userData = token ? await authorize(token) : null;

    switch (action) {
    case 'register': {
      const { username, password } = body;
      if (!username || !password) return response(400, { error: 'Нужно username и password' });

      const hashed = await bcrypt.hash(password, 10);
      try {    
        const res = await client.query(
          'INSERT INTO users(username, password_hash) VALUES($1, $2) RETURNING id, username',
          [username, hashed]
        );    
        const user = res.rows[0];
        const token = generateToken(user);
        return response(200, { token });
      } catch {
        return response(400, { error: 'Пользователь уже существует' });
      }
    }
    
    case 'login': {
      const { username, password } = body;
      if (!username || !password) return response(400, { error: 'Нужно username и password' });
    
      const res = await client.query('SELECT id, username, password_hash FROM users WHERE username = $1', [username]);
      if (res.rows.length === 0) return response(400, { error: 'Пользователь не найден' });
    
      const user = res.rows[0];
      const passOk = await bcrypt.compare(password, user.password_hash);
      if (!passOk) return response(400, { error: 'Неверный пароль' });
    
      const token = generateToken(user);
      return response(200, { token });
    }

      case 'getContacts': {
        if (!userData) return response(401, 'Unauthorized');
        const res = await client.query('SELECT id, username FROM users WHERE id != $1', [userData.id]);
        return response(200, { contacts: res.rows });
      }

      case 'getChats': {
        if (!userData) return response(401, 'Unauthorized');
        const res = await client.query(`
          SELECT c.id, c.name, c.type
          FROM chats c
          JOIN chat_members m ON c.id = m.chat_id
          WHERE m.user_id = $1
        `, [userData.id]);
        return response(200, { chats: res.rows });
      }

      case 'getMessages': {
        if (!userData) return response(401, 'Unauthorized');
        const { chatId } = body;
        if (!chatId) return response(400, 'chatId required');
        try {
          const res = await client.query(`
            SELECT m.id, m.content, u.username as nick, m.created_at
            FROM messages m
            JOIN users u ON m.user_id = u.id
            WHERE m.chat_id = $1
            ORDER BY m.created_at ASC
          `, [chatId]);
          return response(200, { messages: res.rows });
        } catch (e) {
          console.error('DB error getMessages:', e);
          return response(500, { error: 'Database error: ' + e.message });
        }
      }

      case 'sendMessage': {
        if (!userData) return response(401, 'Unauthorized');
        const { chatId, content } = body;
        if (!chatId) return response(400, 'chatId required');
      
        try {
          await client.query(`
            INSERT INTO messages(chat_id, user_id, content, created_at)
            VALUES ($1, $2, $3, NOW())
          `, [chatId, userData.id, content]);
        } catch (e) {
          console.error('DB error sendMessage:', e);
          return response(500, { error: e.message });
        }
      
        return response(200, { success: true });
      }

      case 'createPrivateChat': {
        if (!userData) return response(401, 'Unauthorized');
        const { withUserId } = body;
        if (!withUserId) return response(400, 'withUserId required');

        const res = await client.query(`
          SELECT c.id FROM chats c
          JOIN chat_members m1 ON c.id = m1.chat_id AND m1.user_id = $1
          JOIN chat_members m2 ON c.id = m2.chat_id AND m2.user_id = $2
          WHERE c.type = 'private'
        `, [userData.id, withUserId]);

        if (res.rows.length > 0) return response(200, { chatId: res.rows[0].id });

        const chatRes = await client.query(`INSERT INTO chats(type) VALUES('private') RETURNING id`);
        const chatId = chatRes.rows[0].id;

        await client.query('INSERT INTO chat_members(chat_id, user_id) VALUES($1, $2), ($1, $3)', [chatId, userData.id, withUserId]);

        return response(200, { chatId });
      }

      case 'createGroupChat': {
        if (!userData) return response(401, 'Unauthorized');
        const { name, members } = body;
        if (!name || !Array.isArray(members) || members.length === 0) return response(400, 'name и members обязательны');

        const chatRes = await client.query(`INSERT INTO chats(name, type) VALUES ($1, 'group') RETURNING id`, [name]);
        const chatId = chatRes.rows[0].id;

        const vals = members.map((id, i) => `(${chatId}, $${i + 1})`).join(',');
        await client.query(`INSERT INTO chat_members(chat_id, user_id) VALUES ${vals}`, members);
        await client.query('INSERT INTO chat_members(chat_id, user_id) VALUES ($1, $2)', [chatId, userData.id]);

        return response(200, { chatId });
      }

      default:
        return response(400, { error: 'Unknown action' });
    }
  } catch (err) {
    console.error('Error in handler:', err);
    return response(500, { error: 'Internal Server Error' });
  }
}

module.exports = { handler };
