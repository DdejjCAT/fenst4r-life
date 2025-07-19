const fetch = require('node-fetch'); // если Netlify поддерживает

const HF_API_URL = 'https://api-inference.huggingface.co/models/gsdf/Counterfeit-V2.5'; // пример модели
const HF_API_TOKEN = process.env.HF_API_TOKEN; // токен в переменных окружения Netlify

exports.handler = async function(event) {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
      body: ''
    };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: 'Method Not Allowed'
    };
  }

  let prompt = '';
  try {
    const data = JSON.parse(event.body);
    prompt = data.prompt || '';
  } catch {
    prompt = '';
  }

  if (!prompt) {
    return {
      statusCode: 400,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ error: 'Prompt is required' }),
    };
  }

  try {
    const response = await fetch(HF_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${HF_API_TOKEN}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ inputs: prompt }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return {
        statusCode: response.status,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ error: errorText }),
      };
    }

    const contentType = response.headers.get('content-type');

    if (contentType && contentType.includes('application/json')) {
      const json = await response.json();

      // Обычно модель возвращает base64 изображения в поле json[0].generated_image или подобном.
      // Проверим и вернём URL base64 для клиента.
      if (json && Array.isArray(json) && json[0] && json[0].generated_image) {
        return {
          statusCode: 200,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ imageBase64: json[0].generated_image }),
        };
      }

      // Если структура другая — просто вернём JSON
      return {
        statusCode: 200,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(json),
      };
    }

    // Если приходит бинарный ответ (например, изображение), конвертируем в base64
    const buffer = await response.arrayBuffer();
    const base64 = Buffer.from(buffer).toString('base64');

    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ imageBase64: base64 }),
    };

  } catch (error) {
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ error: error.message }),
    };
  }
};
