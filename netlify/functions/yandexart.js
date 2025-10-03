const fetch = require("node-fetch");

const IAM_TOKEN = process.env.YANDEX_IAM_TOKEN || "AQVNypGqNhQsNqNzfc4pARjXDevcH79v5yseShOh";
const FOLDER_ID = process.env.YANDEX_FOLDER_ID || "b1g52c4ahbic45khf50d";
const MODEL_URI = `art://${FOLDER_ID}/yandex-art/latest`;

// Асинхронная функция генерации изображения
async function generateImage(prompt) {
  // Отправляем POST-запрос на создание операции
  const opRes = await fetch("https://llm.api.cloud.yandex.net/foundationModels/v1/imageGenerationAsync", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${IAM_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      modelUri: MODEL_URI,
      generationOptions: {
        seed: "1863",
        aspectRatio: { widthRatio: "2", heightRatio: "1" }
      },
      messages: [{ text: prompt }]
    })
  });

  const opData = await opRes.json();
  const operationId = opData.id;

  if (!operationId) throw new Error("Не удалось создать операцию");

  // Проверяем результат операции (поллинг)
  let done = false;
  let result = null;

  while (!done) {
    await new Promise(r => setTimeout(r, 2000)); // ждем 2 сек
    const checkRes = await fetch(`https://llm.api.cloud.yandex.net:443/operations/${operationId}`, {
      headers: { "Authorization": `Bearer ${IAM_TOKEN}` }
    });
    const checkData = await checkRes.json();
    done = checkData.done;
    if (done) result = checkData.response?.image;
  }

  return result; // Base64 изображения
}

exports.handler = async (event) => {
  try {
    const { prompt } = JSON.parse(event.body || "{}");
    if (!prompt) return { statusCode: 400, body: "Missing 'prompt'" };

    const imageBase64 = await generateImage(prompt);

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: imageBase64 })
    };
  } catch (err) {
    return { statusCode: 500, body: err.message };
  }
};
