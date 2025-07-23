const express = require('express');
const session = require('express-session');
const passport = require('passport');
const OAuth2Strategy = require('passport-oauth2');
const fs = require('fs');
const crypto = require('crypto');
const bodyParser = require('body-parser');
const fetch = require('node-fetch');
const serverless = require('serverless-http');

const USERS_FILE = './users.json';
let users = {};

function loadUsers() {
  if (fs.existsSync(USERS_FILE)) {
    users = JSON.parse(fs.readFileSync(USERS_FILE));
  } else {
    users = {};
  }
}

function saveUsers() {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

function generateApiKey() {
  return crypto.randomBytes(24).toString('hex');
}

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser((id, done) => {
  loadUsers();
  const user = users[id];
  done(null, user || null);
});

passport.use('yandex', new OAuth2Strategy({
  authorizationURL: 'https://oauth.yandex.ru/authorize',
  tokenURL: 'https://oauth.yandex.ru/token',
  clientID: 'b05c5b6d31d7446aaefbe30d4a7c3e72',          // <-- Замените на свой
  clientSecret: '7ebf39a1a10f407ca908df8197bed56b',  // <-- Замените на свой
  callbackURL: 'https://fenst4r.life/api/auth/yandex/callback'
}, async (accessToken, refreshToken, profile, done) => {
  try {
    const response = await fetch('https://login.yandex.ru/info?format=json', {
      headers: { Authorization: `OAuth ${accessToken}` }
    });
    const data = await response.json();

    const userId = data.id;
    loadUsers();
    if (!users[userId]) {
      users[userId] = {
        id: userId,
        displayName: data.real_name || data.display_name || data.login,
        apiKey: generateApiKey(),
        prompts: {}
      };
      saveUsers();
    }
    done(null, users[userId]);
  } catch (err) {
    done(err);
  }
}));

const app = express();

app.use(session({
  secret: 'change_this_secret',
  resave: false,
  saveUninitialized: true,
  cookie: { secure: false } // для Netlify функций https, но если не https - false
}));
app.use(passport.initialize());
app.use(passport.session());
app.use(bodyParser.json());

// Роут для корня функции
app.get('/', (req, res) => {
  res.send('Добро пожаловать в auth функцию. Используйте /yandex для входа через Яндекс.');
});

// Запуск OAuth Яндекс
app.get('/yandex', passport.authenticate('yandex'));

// Обработка колбэка OAuth
app.get('/yandex/callback',
  passport.authenticate('yandex', { failureRedirect: '/' }),
  (req, res) => {
    res.redirect('/profile');
  });

// Профиль пользователя с показом API ключа
app.get('/profile', (req, res) => {
  if (!req.isAuthenticated()) return res.redirect('/');
  res.send(`
    <h1>Привет, ${req.user.displayName}</h1>
    <p>Твой API ключ: <code>${req.user.apiKey}</code></p>
    <button onclick="fetch('/regenerate').then(() => location.reload())">Сгенерировать новый ключ</button><br><br>
    <a href="/logout">Выйти</a>
  `);
});

// Перегенерация API ключа
app.get('/regenerate', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).send('Unauthorized');
  req.user.apiKey = generateApiKey();
  users[req.user.id] = req.user;
  saveUsers();
  res.send('OK');
});

// Выход из сессии
app.get('/logout', (req, res) => {
  req.logout(() => {
    res.redirect('/');
  });
});

module.exports.handler = serverless(app);
