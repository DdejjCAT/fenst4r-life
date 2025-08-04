const fs = require("fs");
const path = require("path");

exports.handler = async (event) => {
  const vipPath = path.resolve(__dirname, "../../vip.json");

  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(vipPath, "utf-8"));
  } catch (e) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Cannot load vip.json" })
    };
  }

  const { user_id } = event.queryStringParameters || {};

  if (!user_id) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Missing user_id" })
    };
  }

  const expiry = data.vip?.[user_id];
  if (!expiry) {
    return {
      statusCode: 200,
      body: JSON.stringify({ vip: false })
    };
  }

  const now = new Date();
  const exp = new Date(expiry);

  return {
    statusCode: 200,
    body: JSON.stringify({
      vip: exp > now,
      expiry: expiry
    })
  };
};
