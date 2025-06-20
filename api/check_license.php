<?php
header("Content-Type: application/json");
$data = json_decode(file_get_contents("php://input"), true);
$id = $data["id"] ?? "";
$hwid = $data["hwid"] ?? "";

if (!$id || !$hwid) {
    echo json_encode(["status" => "error", "message" => "ID и HWID обязательны"]);
    exit;
}

$db = new SQLite3("/var/www/fenst4r.life/data/licenses.db");

$stmt = $db->prepare("SELECT * FROM licenses WHERE id = :id");
$stmt->bindValue(":id", $id);
$result = $stmt->execute();
$row = $result->fetchArray(SQLITE3_ASSOC);

if (!$row) {
    echo json_encode(["status" => "error", "message" => "ID не найден"]);
    exit;
}

if (!$row["hwid"]) {
    $update = $db->prepare("UPDATE licenses SET hwid = :hwid WHERE id = :id");
    $update->bindValue(":hwid", $hwid);
    $update->bindValue(":id", $id);
    $update->execute();
    $row["hwid"] = $hwid;
} elseif ($row["hwid"] !== $hwid) {
    echo json_encode(["status" => "error", "message" => "Неверный HWID"]);
    exit;
}

echo json_encode([
    "status" => "ok",
    "message" => "Доступ разрешён",
    "license_exp" => $row["license_exp"],
    "vip_exp" => $row["vip_exp"],
    "is_banned" => (bool)$row["is_banned"],
    "is_destroy" => (bool)$row["is_destroy"],
    "is_admin" => (bool)$row["is_admin"]
]);
?>
