// netlify/functions/yandex-art.js
import fetch from "node-fetch";

// ⚡ встроенные токены (если нет в process.env, берём дефолтные)
const IAM_TOKEN = process.env.YANDEX_IAM_TOKEN || "AQVNypGqNhQsNqNzfc4pARjXDevcH79v5yseShOh";
const FOLDER_ID = process.env.YANDEX_FOLDER_ID || "b1g52c4ahbic45khf50d";

export async function handler(event) {
  try {
    const {
      prompt,
      width,
      height,
      samples,
      seed,
      model,
      version,
      output
    } = JSON.parse(event.body || "{}");

    if (!prompt) {
      return { statusCode: 400, body: "prompt is required" };
    }

    const body = {
      modelUri: `art://${FOLDER_ID}/${model || "yandex-art"}/${version || "latest"}`,
      generationOptions: {
        width: width ?? 1024,
        height: height ?? 1024,
        samples: samples ?? 1,
        seed: seed ?? 0
      },
      text: prompt
    };

    // 1. Запрос на генерацию
    const res = await fetch("https://llm.api.cloud.yandex.net/foundationModels/v1/imageGenerationAsync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${IAM_TOKEN}`
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const errText = await res.text();
      return { statusCode: res.status, body: errText };
    }

    const data = await res.json();
    const taskId = data.id;

    // 2. Ожидание результата
    let imageResult = null;
    for (let i = 0; i < 15; i++) {
      const statusRes = await fetch(`https://llm.api.cloud.yandex.net/operations/${taskId}`, {
        method: "GET",
        headers: { "Authorization": `Bearer ${IAM_TOKEN}` }
      });

      const statusData = await statusRes.json();
      if (statusData.done) {
        imageResult = statusData.response;
        break;
      }
      await new Promise(r => setTimeout(r, 2000));
    }

    if (!imageResult) {
      return { statusCode: 500, body: "Timeout waiting for image" };
    }

    // 3. Форматы вывода
    const imgBase64 = imageResult.images[0].base64;

    if (output === "png") {
      return {
        statusCode: 200,
        headers: { "Content-Type": "image/png" },
        body: Buffer.from(imgBase64, "base64"),
        isBase64Encoded: true
      };
    }

    if (output === "json") {
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(imageResult)
      };
    }

    // default → base64 строка
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: imgBase64 })
    };

  } catch (err) {
    return { statusCode: 500, body: err.message };
  }
}
