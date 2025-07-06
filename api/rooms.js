export default async (req, res) => {
  const { room, password, action } = req.query;
  const token = process.env.GITHUB_TOKEN;

  if (!token) return res.status(500).send("Missing GitHub token");

  const headers = {
    Authorization: `token ${token}`,
    Accept: "application/vnd.github.v3+json"
  };

  const encodedPassword = btoa(
    String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-512", new TextEncoder().encode(password))))
  );

  const fetchFile = async () => {
    const r = await fetch(`https://api.github.com/repos/DdejjCAT/fenst4r-life-rooms/contents/rooms/${room}/.room_password`, { headers });
    if (!r.ok) throw new Error(await r.text());
    return await r.json();
  };

  try {
    if (action === "login") {
      const file = await fetchFile();
      const content = atob(file.content.trim());
      if (content === encodedPassword) return res.json({ ok: true });
      return res.status(403).json({ error: "Invalid password" });
    }

    res.status(400).json({ error: "Unsupported action" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
