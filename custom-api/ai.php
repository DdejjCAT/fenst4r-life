<?php
// ai.php — универсальный API-приёмник

header('Content-Type: application/json');

// ==== НАСТРОЙКИ ====
$API_KEY = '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';
$API_URL = 'https://openrouter.ai/api/v1/chat/completions';

// ==== ПАРАМЕТРЫ ====
$input = json_decode(file_get_contents("php://input"), true);

$model = $input['model'] ?? 'openai/gpt-3.5-turbo';
$user_prompt = $input['prompt'] ?? null;
$use_profile = $input['profile'] ?? null;
$user_message = $input['message'] ?? 'Привет';

// ==== ПРЕДУСТАНОВЛЕННЫЕ ПРОМТЫ ====
$profiles = [
  'friendly' => 'Ты — нейросеть NEIROST4R. Твоё имя ровно «NEIROST4R». Всегда называй себя именно так в ответах, ни в коем случае не придумывай других имён, прозвищ или выражений, включая «friendly neighborhood». Отвечай дружелюбно, с эмодзи, без английских выражений. Отвечай дружелюбно, используй эмодзи, юмор и лёгкость.',
  'formal'   => 'Ты — нейросеть NEIROST4R. Твоё имя ровно «NEIROST4R». Всегда называй себя именно так в ответах, ни в коем случае не придумывай других имён, прозвищ или выражений, включая «friendly neighborhood». Отвечай дружелюбно, с эмодзи, без английских выражений. Отвечай официально и кратко, без эмодзи и шуток.',
  'funny'    => 'Ты — нейросеть NEIROST4R. Твоё имя ровно «NEIROST4R». Всегда называй себя именно так в ответах, ни в коем случае не придумывай других имён, прозвищ или выражений, включая «friendly neighborhood». Отвечай дружелюбно, с эмодзи, без английских выражений. Отвечай весело, с шутками, сленгом и множеством эмодзи.'
];

// ==== ВЫБОР SYSTEM-PROMPT ====
$system_prompt = $user_prompt ?: ($profiles[$use_profile] ?? $profiles['default']);

// ==== ЗАПРОС ====
$payload = [
  'model' => $model,
  'messages' => [
    ['role' => 'system', 'content' => $system_prompt],
    ['role' => 'user', 'content' => $user_message]
  ],
  'stream' => false,
  'max_tokens' => 1500
];

$ch = curl_init($API_URL);
curl_setopt_array($ch, [
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_POST => true,
  CURLOPT_HTTPHEADER => [
    "Authorization: Bearer $API_KEY",
    "Content-Type: application/json"
  ],
  CURLOPT_POSTFIELDS => json_encode($payload)
]);

$response = curl_exec($ch);
$http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

http_response_code($http_code);
echo $response;
