<?php
header("Content-Type: application/json");

$id = $_POST["id"] ?? "";
$hwid = $_POST["hwid"] ?? "";

if (!$id || !$hwid) {
    echo json_encode(["status" => "error", "message" => "ID и HWID обязательны"]);
    exit;
}

$json_path = "/var/www/fenst4r.life/data/licenses.json";
if (!file_exists($json_path)) {
    echo json_encode(["status" => "error", "message" => "Файл базы не найден"]);
    exit;
}

$data = json_decode(file_get_contents($json_path), true);

if (!isset($data[$id])) {
    echo json_encode(["status" => "error", "message" => "ID не найден"]);
    exit;
}

$user = &$data[$id];  // Ссылку на элемент, чтобы можно было изменять

if (empty($user["hwid"])) {
    $user["hwid"] = $hwid;
    file_put_contents($json_path, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
} elseif ($user["hwid"] !== $hwid) {
    echo json_encode(["status" => "error", "message" => "Неверный HWID"]);
    exit;
}

echo json_encode([
    "status" => "ok",
    "message" => "Доступ разрешён",
    "license_exp" => $user["license_exp"] ?? "",
    "vip_exp" => $user["vip_exp"] ?? "",
    "is_banned" => $user["is_banned"] ?? false,
    "is_destroy" => $user["is_destroy"] ?? false,
    "is_admin" => $user["is_admin"] ?? false
]);
?>
