const https = require("https");

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = "";

      if (res.statusCode !== 200) {
        reject(new Error(`Request Failed. Status Code: ${res.statusCode}`));
        res.resume();
        return;
      }

      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error("Invalid JSON response"));
        }
      });
    }).on("error", reject);
  });
}

exports.handler = async (event) => {
  const { user_id } = event.queryStringParameters || {};

  if (!user_id) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Missing user_id" }),
    };
  }

  let data;
  try {
    data = await fetchJson("https://fenst4r.life/check/check_admin.json");
  } catch (error) {
    console.error("Error fetching admin data:", error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Failed to load admin data" }),
    };
  }

  const is_admin = !!data[user_id];

  return {
    statusCode: 200,
    body: JSON.stringify({ admin: is_admin }),
  };
};
