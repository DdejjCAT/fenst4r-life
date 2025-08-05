import fetch from 'node-fetch';

let lastUpdateId = 0;  // В памяти, сбросится при перезапуске функции!

export const handler = async (event, context) => {
  const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
  if (!TELEGRAM_BOT_TOKEN) {
    return {
      statusCode: 500,
      body: JSON.stringify({ ok: false, error: 'TELEGRAM_BOT_TOKEN not set' }),
    };
  }

  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getUpdates?offset=${lastUpdateId + 1}&timeout=0`;

  try {
    const res = await fetch(url);
    const data = await res.json();

    if (!data.ok) {
      return { statusCode: 500, body: JSON.stringify({ ok: false, error: data.description }) };
    }

    if (data.result.length > 0) {
      // Обновляем последний update_id
      lastUpdateId = Math.max(...data.result.map(u => u.update_id));

      // Массив сообщений
      const messages = data.result
        .filter(u => u.message && u.message.text)
        .map(u => ({
          chat_id: u.message.chat.id,
          from: u.message.from.username || u.message.from.first_name || 'Unknown',
          text: u.message.text,
          date: u.message.date
        }));

      return {
        statusCode: 200,
        body: JSON.stringify({ ok: true, messages }),
      };
    } else {
      return {
        statusCode: 200,
        body: JSON.stringify({ ok: true, messages: [] }),
      };
    }
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ ok: false, error: err.message }),
    };
  }
};
