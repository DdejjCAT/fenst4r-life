exports.handler = async (event) => {
  const { password } = JSON.parse(event.body || "{}");
  const correct = process.env.ADMIN_PASSWORD || "asdik10a022"; // Можно задать через переменные среды
  const isValid = password === correct;

  return {
    statusCode: 200,
    body: JSON.stringify({ ok: isValid })
  };
};
