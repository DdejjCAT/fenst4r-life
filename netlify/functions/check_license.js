const fetch = require('node-fetch');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const { user_id, hwid, action } = JSON.parse(event.body);
  console.log(`🔍 Запрос лицензии: user_id=${user_id}, hwid=${hwid}, action=${action}`);

  try {
    // Загружаем JSON с лицензиями
    const response = await fetch('https://raw.githubusercontent.com/ваш-аккаунт/репозиторий/main/licenses.json');
    let licenses = await response.json();

    if (!licenses[user_id]) {
      console.log(`❌ Пользователь ${user_id} не найден`);
      return { statusCode: 404, body: JSON.stringify({ status: "error", message: "Лицензия не найдена" }) };
    }

    const userLicense = licenses[user_id];
    const now = new Date();
    const expiryDate = new Date(userLicense.expiry);

    if (expiryDate < now) {
      console.log(`⌛ Лицензия ${user_id} истекла`);
      return { statusCode: 403, body: JSON.stringify({ status: "error", message: "Лицензия истекла" }) };
    }

    switch (action) {
      case 'check_license':
        // Проверка HWID
        if (!userLicense.allowed_hwid.includes(hwid)) {
          console.log(`❌ HWID ${hwid} не привязан`);
          return { statusCode: 403, body: JSON.stringify({ status: "error", message: "HWID не совпадает" }) };
        }
        return {
          statusCode: 200,
          body: JSON.stringify({
            status: "ok",
            is_vip: userLicense.is_vip,
            license_exp: userLicense.expiry,
            is_admin: userLicense.is_admin,
            is_banned: userLicense.is_banned || false
          })
        };

      case 'check_vip':
        // VIP проверка (игнорируем HWID, если хотите, или проверяйте тоже)
        return {
          statusCode: 200,
          body: JSON.stringify({
            status: "ok",
            is_vip: userLicense.is_vip,
            license_exp: userLicense.expiry,
            is_banned: userLicense.is_banned || false,
            is_admin: userLicense.is_admin
          })
        };

      default:
        return { statusCode: 400, body: JSON.stringify({ status: "error", message: "Неизвестное действие" }) };
    }
  } catch (err) {
    console.error(`🔥 Ошибка: ${err.message}`);
    return { statusCode: 500, body: JSON.stringify({ status: "error", message: err.message }) };
  }
};
