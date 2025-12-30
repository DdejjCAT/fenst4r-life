#!/bin/bash
set -euo pipefail

# Установка системных зависимостей для canvas
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt-get update
apt-get install -y build-essential libcairo2-dev libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev

# Установка npm зависимостей
npm install

# Сборка проекта
npm run build
