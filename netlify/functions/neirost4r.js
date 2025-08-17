// neirost4r.js
import fetch from "node-fetch";

class NEIROST4R {
  constructor({ apiKey, apiUrl = "https://fenst4r.life/api/ai_v5" }) {
    this.apiKey = apiKey || "free"; // любой ключ подходит
    this.apiUrl = apiUrl;
  }

  chat = {
    completions: {
      create: async ({ 
        model = "mistral-medium", 
        messages, 
        flags = {}, 
        profile = "friendly", 
        need_search = false, 
        stream = false 
      }) => {
        const body = {
          apiKey: this.apiKey,
          profile,
          flags: { ...flags, model },
          need_search,
          message: messages[messages.length - 1]?.content || "",
          stream
        };

        if (!stream) {
          // --- обычный запрос ---
          const res = await fetch(this.apiUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${this.apiKey}`
            },
            body: JSON.stringify(body)
          });

          if (!res.ok) throw new Error(`NEIROST4R API error: ${await res.text()}`);
          const data = await res.json();

          return {
            id: "chatcmpl-" + Date.now(),
            object: "chat.completion",
            created: Math.floor(Date.now() / 1000),
            model,
            choices: [
              {
                index: 0,
                message: { role: "assistant", content: data.response },
                finish_reason: "stop"
              }
            ]
          };
        } else {
          // --- stream (SSE) ---
          const res = await fetch(this.apiUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${this.apiKey}`
            },
            body: JSON.stringify(body)
          });

          if (!res.ok) throw new Error(`NEIROST4R API error: ${await res.text()}`);

          // async generator для токенов
          async function* streamIterator() {
            const reader = res.body.getReader();
            let buffer = "";

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += new TextDecoder().decode(value);

              // SSE события построчно
              let parts = buffer.split("\n\n");
              buffer = parts.pop(); 

              for (const part of parts) {
                if (part.startsWith("data: ")) {
                  const data = part.slice(6).trim();
                  if (data === "[DONE]") return;

                  yield {
                    id: "chatcmpl-" + Date.now(),
                    object: "chat.completion.chunk",
                    created: Math.floor(Date.now() / 1000),
                    model,
                    choices: [
                      {
                        index: 0,
                        delta: { content: data },
                        finish_reason: null
                      }
                    ]
                  };
                }
              }
            }
          }

          return streamIterator();
        }
      }
    }
  };
}

export default NEIROST4R;
