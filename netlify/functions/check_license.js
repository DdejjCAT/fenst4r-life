const { Client } = require('pg');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const { user_id, hwid, action } = JSON.parse(event.body);
  console.log(`▶️ Action: ${action}, user_id: ${user_id}, hwid: ${hwid}`);

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();

    const res = await client.query('SELECT * FROM licenses WHERE user_id = $1', [user_id]);
    if (res.rowCount === 0) {
      return {
        statusCode: 404,
        body: JSON.stringify({ status: "error", message: "Лицензия не найдена" })
      };
    }

    const license = res.rows[0];
    console.log("🧾 LICENSE DATA:", license);  // <-- отладка

    // Общая структура ответа
    const baseResponse = {
      status: "ok",
      is_vip: license.is_vip,
      is_admin: license.is_admin,
      is_banned: license.is_banned,
      license_exp: license.expiry_date
    };

    if (action === "check_license") {
      if (license.hwid !== hwid) {
        return {
          statusCode: 403,
          body: JSON.stringify({ status: "error", message: "HWID не совпадает", hwid_match: false })
        };
      }

      return {
        statusCode: 200,
        body: JSON.stringify({ ...baseResponse, hwid_match: true })
      };
    }

  if (action === "check_vip") {
    return {
      statusCode: 200,
      body: JSON.stringify({
        status: "ok",
        is_vip: license.is_vip,  // <-- ЭТО ВАЖНО!
        is_admin: license.is_admin,
        is_banned: license.is_banned,
        license_exp: license.expiry_date
      })
    };
  }

    return {
      statusCode: 400,
      body: JSON.stringify({ status: "error", message: "Неизвестный action" })
    };

  } catch (err) {
    console.error("🔥 Ошибка:", err);
    return {
      statusCode: 500,
      body: JSON.stringify({ status: "error", message: err.message })
    };
  } finally {
    await client.end();
  }
};
