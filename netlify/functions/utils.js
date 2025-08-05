const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const DATA_FILE = path.join(__dirname, 'data.json');
const SECRET = 'your-secret-key';

function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    const initData = {
      users: [],
      channels: [
        { id: 'general', name: 'General' },
        { id: 'random', name: 'Random' }
      ],
      messages: {}
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initData, null, 2));
    return initData;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE));
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

function verifyPassword(password, hash) {
  return bcrypt.compareSync(password, hash);
}

function generateToken(user) {
  return jwt.sign({ nick: user.nick }, SECRET, { expiresIn: '7d' });
}

function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch (e) {
    return null;
  }
}

module.exports = {
  loadData,
  saveData,
  hashPassword,
  verifyPassword,
  generateToken,
  verifyToken,
};
