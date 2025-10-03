const fetch = require("node-fetch");
const fs = require("fs");

const IAM_TOKEN = process.env.YANDEX_IAM_TOKEN || "AQVNypGqNhQsNqNzfc4pARjXDevcH79v5yseShOh";
const FOLDER_ID = process.env.YANDEX_FOLDER_ID || "b1g52c4ahbic45khf50d";

exports.handler = async function(event, context) {
  try {
    // Разбираем входящий JSON
    const body = JSON.parse(event.body);

    // Промт и формат
    const prompt = body.prompt || "";
    const outputType = body.outputType || "base64"; // base64 | json | file

    // Все возможные флаги генерации (seed, aspectRatio, стиль и т.д.)
    const generationOptions = body.generationOptions || {};

    const payload = {
      modelUri: `art://${FOLDER_ID}/yandex-art/latest`,
      messages: [{ text: prompt }],
      generationOptions
    };

    // Отправляем запрос к YandexART
    const res = await fetch("https://llm.api.cloud.yandex.net/foundationModels/v1/imageGenerationAsync", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${IAM_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json();

    if (!data.id) {
      return { statusCode: 500, body: JSON.stringify({ error: "Не удалось создать операцию" }) };
    }

    // Ожидаем готовности изображения (асинхронно можно делать опрос через frontend)
    // Здесь пример для получения результата сразу (может быть пустым если генерация долгая)
    const opRes = await fetch(`https://llm.api.cloud.yandex.net:443/operations/${data.id}`, {
      method: "GET",
      headers: { "Authorization": `Bearer ${IAM_TOKEN}` }
    });
    const opData = await opRes.json();

    if (!opData.done) {
      return { statusCode: 200, body: JSON.stringify({ message: "Генерация в процессе, используйте id для проверки", id: data.id }) };
    }

    // Берем Base64 из ответа
    const base64 = opData.response?.image;
    if (!base64) {
      return { statusCode: 500, body: JSON.stringify({ error: "Изображение не найдено" }) };
    }

    // Возвращаем в нужном формате
    if (outputType === "json") {
      return { statusCode: 200, body: JSON.stringify({ image: base64 }) };
    } else if (outputType === "file") {
      // Для Netlify API нельзя напрямую вернуть файл через fetch, но можно вернуть как base64 с header для скачивания
      return {
        statusCode: 200,
        headers: {
          "Content-Type": "image/png",
          "Content-Disposition": `attachment; filename="image.png"`
        },
        body: base64,
        isBase64Encoded: true
      };
    } else {
      // По умолчанию Base64
      return { statusCode: 200, body: base64 };
    }

  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};
