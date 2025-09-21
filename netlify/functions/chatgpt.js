// netlify/functions/chatgpt.js
import fetch from "node-fetch";

const SESSION_HASH = "t4s4dn76cy";
const GRADIO_JOIN_URL = "https://umint-searchgpt.hf.space/gradio_api/queue/join?";
const GRADIO_DATA_URL = `https://umint-searchgpt.hf.space/gradio_api/queue/data?session_hash=${SESSION_HASH}`;

const HEADERS_JOIN = {
  "accept": "*/*",
  "content-type": "application/json",
  "sec-ch-ua": '"Not)A;Brand";v="8", "Chromium";v="138", "YaBrowser";v="25.8", "Yowser";v="2.5"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"Windows"',
};

const HEADERS_DATA = {
  "accept": "text/event-stream",
  "content-type": "application/json",
};

async function sendToGradio(message) {
  const payload = {
    data: [message, null],
    event_data: null,
    fn_index: 3,
    trigger_id: Math.floor(Math.random() * 1e6),
    session_hash: SESSION_HASH
  };

  const res = await fetch(GRADIO_JOIN_URL, {
    method: "POST",
    headers: HEADERS_JOIN,
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    throw new Error(`Gradio join error: ${res.status}`);
  }
  return await res.json();
}

async function pollGradio() {
  const res = await fetch(GRADIO_DATA_URL, { headers: HEADERS_DATA });
  if (!res.ok) throw new Error(`Gradio data error: ${res.status}`);

  const text = await res.text();
  let finalMessage = "";

  const lines = text.split("\n");
  for (const line of lines) {
    if (!line.startsWith("data: ")) continue;

    try {
      const data = JSON.parse(line.replace("data: ", ""));
      const msg_type = data.msg;

      if (msg_type === "process_generating") {
        const output = data.output?.data;
        if (output?.[1]?.[0]?.[0] === "append") {
          finalMessage += output[1][0][2] || "";
        }
      } else if (msg_type === "process_completed") {
        const contentItem = data.output?.data?.[1]?.[1];
        if (contentItem?.content) finalMessage = contentItem.content;
        break;
      }
    } catch (err) {
      console.error("JSON parse error:", err);
    }
  }

  return finalMessage;
}

export async function handler(event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Only POST allowed" }) };
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, body: "Invalid JSON" };
  }

  const { message } = body;
  if (!message) return { statusCode: 400, body: JSON.stringify({ error: "Message is required" }) };

  try {
    await sendToGradio(message);
    const reply = await pollGradio();
    return { statusCode: 200, body: JSON.stringify({ reply }) };
  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
}
