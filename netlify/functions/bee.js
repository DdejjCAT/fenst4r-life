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

async function getClient() {
  const client = new Client({
    connectionString: CONNECTION_STRING,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();
  return client;
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: CORS_HEADERS,
      body: '',
    };
  }

  try {
    const body = JSON.parse(event.body);
    const { action, username, password, token, chatId, message, chatName, contactUsername, name  } = body;

    // Для всех действий, кроме регистрации и логина, нужен токен
    if (action !== 'register' && action !== 'login') {
      if (!token) {
        return {
          statusCode: 401,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Authorization token required' }),
        };
      }
      try {
        jwt.verify(token, SECRET);
      } catch {
        return {
          statusCode: 401,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Invalid token' }),
        };
      }
    }

    const client = await getClient();

    // Создаем таблицы если нужно (на реальном проекте лучше миграции)
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        avatar_url TEXT
      );
      CREATE TABLE IF NOT EXISTS chats (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        creator_id INTEGER REFERENCES users(id)
      );
      CREATE TABLE IF NOT EXISTS chat_members (
        chat_id INTEGER REFERENCES chats(id),
        user_id INTEGER REFERENCES users(id),
        PRIMARY KEY (chat_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        chat_id INTEGER REFERENCES chats(id),
        user_id INTEGER REFERENCES users(id),
        message TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    if (action === 'register') {
      if (!username || !password) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Username and password required' }),
        };
      }
      const hashed = await bcrypt.hash(password, 10);
      try {
        await client.query('INSERT INTO users (username, password_hash) VALUES ($1, $2)', [username, hashed]);
      } catch (e) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Username already exists' }),
        };
      }
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ success: true, message: 'User registered' }),
      };
    }

    if (action === 'login') {
      if (!username || !password) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Username and password required' }),
        };
      }
      const res = await client.query('SELECT * FROM users WHERE username = $1', [username]);
      const user = res.rows[0];
      if (!user) {
        await client.end();
        return {
          statusCode: 401,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'User not found' }),
        };
      }
      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) {
        await client.end();
        return {
          statusCode: 401,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Invalid password' }),
        };
      }
      const jwtToken = jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: '7d' });
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ token: jwtToken }),
      };
    }

    // Декодируем токен для получения id пользователя
    const decoded = jwt.verify(token, SECRET);
    const userId = decoded.id;

    if (action === 'getChats') {
      // Получить все чаты, в которых состоит пользователь
      const res = await client.query(`
        SELECT c.id, c.name FROM chats c
        JOIN chat_members cm ON c.id = cm.chat_id
        WHERE cm.user_id = $1
      `, [userId]);
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ chats: res.rows }),
      };
    }

    if (action === 'createChat') {
      if (!chatName) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Chat name required' }),
        };
      }
      // Создаем чат и добавляем создателя как участника
      const res = await client.query(
        'INSERT INTO chats (name, creator_id) VALUES ($1, $2) RETURNING id, name',
        [chatName, userId]
      );
      const chat = res.rows[0];
      await client.query(
        'INSERT INTO chat_members (chat_id, user_id) VALUES ($1, $2)',
        [chat.id, userId]
      );
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ chat }),
      };
    }

    if (action === 'deleteChat') {
      if (!chatId) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Chat ID required' }),
        };
      }
      // Удаляем чат только если пользователь — создатель
      const res = await client.query('SELECT creator_id FROM chats WHERE id = $1', [chatId]);
      if (res.rows.length === 0) {
        await client.end();
        return {
          statusCode: 404,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Chat not found' }),
        };
      }
      if (res.rows[0].creator_id !== userId) {
        await client.end();
        return {
          statusCode: 403,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Not allowed to delete this chat' }),
        };
      }
      await client.query('DELETE FROM chat_members WHERE chat_id = $1', [chatId]);
      await client.query('DELETE FROM messages WHERE chat_id = $1', [chatId]);
      await client.query('DELETE FROM chats WHERE id = $1', [chatId]);
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ success: true }),
      };
    }

    if (action === 'getMessages') {
      if (!chatId) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Chat ID required' }),
        };
      }
      // Проверяем, что пользователь в этом чате
      const resCheck = await client.query(
        'SELECT * FROM chat_members WHERE chat_id = $1 AND user_id = $2',
        [chatId, userId]
      );
      if (resCheck.rows.length === 0) {
        await client.end();
        return {
          statusCode: 403,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Access denied to this chat' }),
        };
      }
      const res = await client.query(`
        SELECT m.id, m.message, m.created_at, u.username AS nick, m.user_id AS from_user_id
        FROM messages m
        JOIN users u ON m.user_id = u.id
        WHERE m.chat_id = $1
        ORDER BY m.created_at ASC
      `, [chatId]);
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ messages: res.rows }),
      };
    }

    if (action === 'createGroupChat') {
      if (!name) {
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Chat name is required' }),
        };  
      }
    
      let user;
      try {
        user = jwt.verify(token, SECRET);
      } catch {
        return {
          statusCode: 401,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Invalid token' }),
        };
      }

      // Создаем групповой чат и добавляем владельца как участника
      await client.query('BEGIN');

      const createChatResult = await client.query(
        `INSERT INTO chats (name, type, owner_id) VALUES ($1, $2, $3) RETURNING id, name`,
        [name, 'group', user.id]
      );
    
      const chatId = createChatResult.rows[0].id;
  
      // Добавляем владельца в участников чата
      await client.query(
        `INSERT INTO chat_members (chat_id, user_id) VALUES ($1, $2)`,
        [chatId, user.id]
      );
    
      await client.query('COMMIT');
    
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ success: true, chat: createChatResult.rows[0] }),
      };
    }
    
    if (action === 'sendMessage') {
      if (!chatId || !message) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Chat ID and message required' }),
        };
      }
      // Проверяем, что пользователь в этом чате
      const resCheck = await client.query(
        'SELECT * FROM chat_members WHERE chat_id = $1 AND user_id = $2',
        [chatId, userId]
      );
      if (resCheck.rows.length === 0) {
        await client.end();
        return {
          statusCode: 403,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Access denied to this chat' }),
        };
      }
      await client.query(
        'INSERT INTO messages (chat_id, user_id, message) VALUES ($1, $2, $3)',
        [chatId, userId, message]
      );
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ success: true }),
      };
    }

    if (action === 'addContact') {
      if (!contactUsername) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Contact username required' }),
        };
      }
      // Ищем пользователя контакта
      const contactRes = await client.query('SELECT id FROM users WHERE username = $1', [contactUsername]);
      if (contactRes.rows.length === 0) {
        await client.end();
        return {
          statusCode: 404,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Contact user not found' }),
        };
      }
      const contactId = contactRes.rows[0].id;

      // Создаем чат между пользователем и контактом (если не существует)
      const chatCheck = await client.query(
        `SELECT c.id FROM chats c
         JOIN chat_members cm1 ON c.id = cm1.chat_id AND cm1.user_id = $1
         JOIN chat_members cm2 ON c.id = cm2.chat_id AND cm2.user_id = $2
         WHERE c.name = '' -- пустое имя для приватного чата
         LIMIT 1`,
         [userId, contactId]
      );

      if (chatCheck.rows.length > 0) {
        await client.end();
        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({ chatId: chatCheck.rows[0].id }),
        };
      }

      // Создаем новый приватный чат
      const insertChat = await client.query(
        'INSERT INTO chats (name, creator_id) VALUES ($1, $2) RETURNING id',
        ['', userId]
      );
      const newChatId = insertChat.rows[0].id;

      await client.query('INSERT INTO chat_members (chat_id, user_id) VALUES ($1, $2), ($1, $3)', [newChatId, userId, contactId]);

      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ chatId: newChatId }),
      };
    }

    await client.end();
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Unknown action' }),
    };

  } catch (err) {
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: err.message }),
    };
  }
};
