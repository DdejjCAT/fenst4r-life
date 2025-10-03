const fetch = require("node-fetch");

const IAM_TOKEN = process.env.YANDEX_IAM_TOKEN || "AQVNypGqNhQsNqNzfc4pARjXDevcH79v5yseShOh";
const POLL_INTERVAL = 3000;
const TIMEOUT = 120000;

async function waitForOperation(id) {
  const start = Date.now();
  while (true) {
    const res = await fetch(`https://llm.api.cloud.yandex.net/operations/${id}`, {
      headers: { "Authorization": `Bearer ${IAM_TOKEN}` },
    });
    const json = await res.json();

    if (json.done) return json;
    if (Date.now() - start > TIMEOUT) throw new Error("Timeout waiting for operation");
    await new Promise(r => setTimeout(r, POLL_INTERVAL));
  }
}

exports.handler = async function (event) {
  try {
    const body = JSON.parse(event.body);

    const modelUri = body.modelUri || "art://b1g52c4ahbic45khf50d/yandex-art/latest";
    const messages = body.messages || [{ text: body.prompt || "" }];
    const generationOptions = body.generationOptions || {};
    const output = body.output || "base64"; // base64, json, file

    // Запрос на генерацию
    const res = await fetch("https://llm.api.cloud.yandex.net/foundationModels/v1/imageGenerationAsync", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${IAM_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ modelUri, messages, generationOptions }),
    });
    const json = await res.json();
    const opId = json.id;

    // Ждём завершения
    const result = await waitForOperation(opId);
    const imageBase64 = result.response?.image;
    if (!imageBase64) return { statusCode: 500, body: "Нет изображения в ответе" };

    // Возврат
    if (output === "file") {
      const buffer = Buffer.from(imageBase64, "base64");
      return {
        statusCode: 200,
        headers: {
          "Content-Type": "image/png",
          "Content-Disposition": "attachment; filename=yandex_art.png",
        },
        body: buffer.toString("base64"),
        isBase64Encoded: true, // ключевой момент для Netlify
      };
    } else if (output === "json") {
      return { statusCode: 200, body: JSON.stringify({ id: opId, imageBase64 }) };
    } else { // base64 по умолчанию
      return { statusCode: 200, body: JSON.stringify({ imageBase64 }) };
    }

  } catch (err) {
    return { statusCode: 500, body: err.message };
  }
};
