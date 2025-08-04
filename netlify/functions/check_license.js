const https = require("https");

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let data = "";

        // Если статус ответа не 200 — считаем ошибкой
        if (res.statusCode !== 200) {
          reject(new Error(`Request Failed. Status Code: ${res.statusCode}`));
          res.resume(); // consume response data to free memory
          return;
        }

        res.on("data", (chunk) => {
          data += chunk;
        });

        res.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(new Error("Invalid JSON response"));
          }
        });
      })
      .on("error", (err) => {
        reject(err);
      });
  });
}

exports.handler = async (event) => {
  const { user_id, hwid } = event.queryStringParameters || {};

  if (!user_id || !hwid) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Missing user_id or hwid" }),
    };
  }

  let data;
  try {
    data = await fetchJson("https://fenst4r.life/check/check_license.json");
  } catch (error) {
    console.error("Error fetching license data:", error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Failed to load license data" }),
    };
  }

  const record = data[user_id];
  if (!record || record.hwid !== hwid) {
    return {
      statusCode: 200,
      body: JSON.stringify({ valid: false }),
    };
  }

  return {
    statusCode: 200,
    body: JSON.stringify({ valid: true }),
  };
};
