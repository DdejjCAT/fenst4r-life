const express = require('express');
const session = require('express-session');
const passport = require('passport');
const YandexStrategy = require('passport-yandex').Strategy;
const fs = require('fs');
const crypto = require('crypto');
const bodyParser = require('body-parser');

const USERS_FILE = './users.json';
let users = {};

// Загружаем пользователей из файла
function loadUsers() {
  if (fs.existsSync(USERS_FILE)) {
    users = JSON.parse(fs.readFileSync(USERS_FILE));
  } else {
    users = {};
  }
}

// Сохраняем пользователей в файл
function saveUsers() {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

// Генерация API ключа
function generateApiKey() {
  return crypto.randomBytes(24).toString('hex');
}

// Passport настройка
passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser((id, done) => {
  loadUsers();
  const user = users[id];
  done(null, user || null);
});

passport.use(new YandexStrategy({
  clientID: 'e0a303c60f964fa58b26c1b3aa3a1f56',     // Вставь сюда свой clientID
  clientSecret: 'a3f2c85edb8443c286ef5f050a43ff3b', // Вставь сюда свой clientSecret
  callbackURL: 'https://fenst4r.life/auth/yandex/callback'
}, (accessToken, refreshToken, profile, done) => {
  loadUsers();
  if (!users[profile.id]) {
    // Новый пользователь — создаём
    users[profile.id] = {
      id: profile.id,
      displayName: profile.displayName,
      apiKey: generateApiKey(),
      prompts: {}
    };
    saveUsers();
  }
  done(null, users[profile.id]);
}));

const app = express();

app.use(session({ secret: 'change_this_secret', resave: false, saveUninitialized: true }));
app.use(passport.initialize());
app.use(passport.session());
app.use(bodyParser.json());

// Защита API по ключу в заголовке Authorization: Bearer <API_KEY>
function apiKeyAuth(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  loadUsers();
  const user = Object.values(users).find(u => u.apiKey === token);
  if (!user) return res.status(401).json({ error: 'Invalid API key' });
  req.user = user;
  next();
}

// Роуты авторизации
app.get('/auth/yandex',
  passport.authenticate('yandex'));

app.get('/auth/yandex/callback', 
  passport.authenticate('yandex', { failureRedirect: '/' }),
  (req, res) => {
    // Успешный вход
    res.redirect('/profile');
  });

// Профиль пользователя (показать ключ)
app.get('/profile', (req, res) => {
  if (!req.isAuthenticated()) return res.redirect('/');
  res.send(`
    <h1>Привет, ${req.user.displayName}</h1>
    <p>Твой API ключ: <code>${req.user.apiKey}</code></p>
    <button onclick="fetch('/regenerate').then(()=>location.reload())">Сгенерировать новый ключ</button>
    <br><br>
    <a href="/logout">Выйти</a>
  `);
});

// Обновить ключ
app.get('/regenerate', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).send('Unauthorized');
  req.user.apiKey = generateApiKey();
  users[req.user.id] = req.user;
  saveUsers();
  res.send('OK');
});

// Выход
app.get('/logout', (req, res) => {
  req.logout();
  res.redirect('/');
});

// Пример защищённого API с использованием AI-логики
app.post('/ai_v3', apiKeyAuth, async (req, res) => {
  // Тут можно вставить твой AI handler, используя req.user.prompts
  res.json({ reply: 'Здесь будет ответ нейросети', user: req.user.displayName });
});

// Промты - сохранение
app.post('/prompts/save', apiKeyAuth, (req, res) => {
  const { prompt_id, content, metadata } = req.body;
  if (!prompt_id || !content) return res.status(400).json({ error: 'prompt_id и content обязательны' });
  req.user.prompts[prompt_id] = { content, metadata: metadata || {} };
  users[req.user.id] = req.user;
  saveUsers();
  res.json({ success: true });
});

// Промты - список
app.get('/prompts/list', apiKeyAuth, (req, res) => {
  res.json(req.user.prompts || {});
});

app.listen(3000, () => {
  console.log('Server started on http://localhost:3000');
  loadUsers();
});
