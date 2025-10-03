const fetch = require("node-fetch");
const fs = require("fs");
const path = require("path");

const IAM_TOKEN = process.env.YANDEX_IAM_TOKEN || "AQVNypGqNhQsNqNzfc4pARjXDevcH79v5yseShOh";

const POLL_INTERVAL = 3000; // 3 секунды
const TIMEOUT = 120000; // 2 минуты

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

    // 1️⃣ Отправка запроса на генерацию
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

    // 2️⃣ Ждём завершения операции
    const result = await waitForOperation(opId);

    const imageBase64 = result.response?.image;
    if (!imageBase64) return { statusCode: 500, body: JSON.stringify({ error: "Нет изображения в ответе" }) };

    // 3️⃣ Возврат результата
    if (output === "json") {
      return { statusCode: 200, body: JSON.stringify({ id: opId, imageBase64 }) };
    } else if (output === "file") {
      const filePath = path.join("/tmp", `yandex_art_${Date.now()}.png`);
      fs.writeFileSync(filePath, Buffer.from(imageBase64, "base64"));
      const fileData = fs.readFileSync(filePath).toString("base64"); // чтобы вернуть в теле запроса
      return { statusCode: 200, body: JSON.stringify({ filePath, fileData }) };
    } else { // base64 по умолчанию
      return { statusCode: 200, body: JSON.stringify({ imageBase64 }) };
    }

  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};
