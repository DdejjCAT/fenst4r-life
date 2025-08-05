const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'change_me_please';
const CONNECTION_STRING = process.env.NEON_CONNECTION;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*', // можно указать конкретный URL вместо '*'
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

exports.handler = async (event) => {
  // Обработка CORS preflight запроса
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: CORS_HEADERS,
      body: '',
    };
  }

  try {
    const body = JSON.parse(event.body);
    const { action, username, password } = body;

    if (!username || !password) {
      return {
        statusCode: 400,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'Username and password required' }),
      };
    }

    const client = new Client({
      connectionString: CONNECTION_STRING,
      ssl: { rejectUnauthorized: false },
    });
    await client.connect();

    // Создаём таблицу users, если она не существует
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL
      );
    `);

    if (action === 'register') {
      // Проверяем, есть ли уже такой пользователь
      const exists = await client.query('SELECT 1 FROM users WHERE username = $1', [username]);
      if (exists.rowCount > 0) {
        await client.end();
        return {
          statusCode: 409,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Username already exists' }),
        };
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      await client.query('INSERT INTO users (username, password_hash) VALUES ($1, $2)', [username, hashedPassword]);

      await client.end();

      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ success: true, message: 'User registered' }),
      };
    }

    if (action === 'login') {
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

      const isValid = await bcrypt.compare(password, user.password_hash);
      if (!isValid) {
        await client.end();
        return {
          statusCode: 401,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Invalid password' }),
        };
      }

      const token = jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: '7d' });
      await client.end();

      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ token }),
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
