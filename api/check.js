const { Pool } = require('pg');

exports.handler = async (event) => {
  // Проверка метода
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        status: 'error',
        message: 'Only POST requests allowed' 
      })
    };
  }

  // Проверка тела запроса
  if (!event.body) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        status: 'error',
        message: 'Request body is empty' 
      })
    };
  }

  // Парсинг JSON
  let data;
  try {
    data = JSON.parse(event.body);
  } catch (e) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        status: 'error',
        message: 'Invalid JSON format' 
      })
    };
  }

  // Проверка обязательных полей
  if (!data.user_id || !data.hwid) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        status: 'error',
        message: 'Missing user_id or hwid' 
      })
    };
  }

  // Подключение к БД
  const pool = new Pool({
    connectionString: process.env.NETLIFY_DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    const client = await pool.connect();
    const result = await client.query(
      `SELECT * FROM licenses 
       WHERE user_id = $1 AND hwid = $2`,
      [data.user_id, data.hwid]
    );
    client.release();

    if (result.rows.length === 0) {
      return {
        statusCode: 404,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          status: 'error',
          message: 'License not found' 
        })
      };
    }

    const license = result.rows[0];
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'ok',
        license_exp: license.expiry_date,
        is_banned: license.is_banned,
        is_admin: license.is_admin
      })
    };

  } catch (err) {
    console.error('Database error:', err);
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        status: 'error',
        message: 'Internal server error',
        details: err.message 
      })
    };
  }
};
