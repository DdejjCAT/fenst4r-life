// Пример на Node.js Express (или любая другая платформа), которая живёт на fenst4r/api

import fetch from 'node-fetch';

export async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).send('Method Not Allowed');
    return;
  }

  const { prompt } = req.body;
  if (!prompt) {
    res.status(400).send('Missing prompt');
    return;
  }

  try {
    const response = await fetch('https://api-inference.huggingface.co/models/stabilityai/stable-diffusion-2', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer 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',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ inputs: prompt }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      res.status(response.status).send(errorText);
      return;
    }

    const buffer = await response.arrayBuffer();

    res.setHeader('Content-Type', 'image/png');
    res.send(Buffer.from(buffer));
  } catch (err) {
    res.status(500).send(err.message);
  }
}
