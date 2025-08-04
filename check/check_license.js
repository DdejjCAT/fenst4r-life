const fs = require("fs");
const path = require("path");

exports.handler = async (event) => {
  // Пусть файл должен лежать рядом с функцией
  const licensePath = path.resolve(__dirname, "license.json");

  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(licensePath, "utf-8"));
  } catch (e) {
    if (e.code === "ENOENT") {
      // Если файла нет — возвращаем ошибку с подсказкой пути
      return {
        statusCode: 500,
        body: JSON.stringify({
          error: "license.json not found",
          message: `Создайте файл license.json в папке функции: ${licensePath}`,
        }),
      };
    } else {
      // Другие ошибки чтения
      return {
        statusCode: 500,
        body: JSON.stringify({ error: "Cannot load license.json" }),
      };
    }
  }

  const { user_id, hwid } = event.queryStringParameters || {};

  if (!user_id || !hwid) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Missing user_id or hwid" }),
    };
  }

  const record = data[user_id];
  if (!record || record.hwid !== hwid) {
    return {
      statusCode: 200,
      body: JSON.stringify({ valid: false }),
    };
  }

  return {
    statusCode: 200,
    body: JSON.stringify({ valid: true }),
  };
};
