<?php
header("Content-Type: application/json");
$data = json_decode(file_get_contents("php://input"), true);

$id = $data["id"] ?? "";
$hwid = $data["hwid"] ?? "";

if (!$id || !$hwid) {
    echo json_encode(["status" => "error", "message" => "ID и HWID обязательны"]);
    exit;
}

$db_path = __DIR__ . "/../data/licenses.json";
if (!file_exists($db_path)) {
    echo json_encode(["status" => "error", "message" => "Файл базы не найден"]);
    exit;
}

$db = json_decode(file_get_contents($db_path), true);
if (!isset($db[$id])) {
    echo json_encode(["status" => "error", "message" => "ID не найден"]);
    exit;
}

$user = $db[$id];

if (!empty($user["ban"])) {
    echo json_encode(["status" => "error", "message" => "Пользователь забанен"]);
    exit;
}

if (empty($user["hwid"])) {
    $db[$id]["hwid"] = $hwid;
    file_put_contents($db_path, json_encode($db, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    echo json_encode(["status" => "ok", "message" => "HWID привязан", "license" => $user["license"], "vip" => $user["vip"]]);
    exit;
}

if ($user["hwid"] !== $hwid) {
    echo json_encode(["status" => "error", "message" => "Неверный HWID"]);
    exit;
}

$now = date("Y-m-d");
if (empty($user["license"]) || $user["license"] < $now) {
    echo json_encode(["status" => "error", "message" => "Лицензия отсутствует или истекла"]);
    exit;
}

echo json_encode([
    "status" => "ok",
    "message" => "Лицензия подтверждена",
    "license" => $user["license"],
    "vip" => $user["vip"]
]);
