const fetch = require("node-fetch");

const IAM_TOKEN = process.env.YANDEX_IAM_TOKEN || "AQVNypGqNhQsNqNzfc4pARjXDevcH79v5yseShOh";
const FOLDER_ID = process.env.YANDEX_FOLDER_ID || "b1g52c4ahbic45khf50d";

async function generateYandexArt(prompt, output = "base64") {
  if (!prompt?.trim()) throw new Error("Prompt is empty");

  const body = {
    modelUri: `art://${FOLDER_ID}/yandex-art/latest`,
    prompt,
    output
  };

  const res = await fetch("https://api.ai.yandex.net/v1/models/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${IAM_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const data = await res.json();

  if (data.error) throw new Error(JSON.stringify(data));
  return data?.result?.[0]?.content?.[0]?.text || null;
}

exports.handler = async function(event) {
  try {
    const { prompt } = JSON.parse(event.body || "{}");

    const imageBase64 = await generateYandexArt(prompt, "base64");

    return {
      statusCode: 200,
      body: JSON.stringify({ image: imageBase64 })
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message })
    };
  }
};
