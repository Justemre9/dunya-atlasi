<?php
declare(strict_types=1);

/**
 * KURULUM / GÜNCELLEME
 * - Tabloları oluşturur veya günceller.
 * - Henüz yönetici hesabı yoksa oluşturur (eski sürümdeki "gittim" işaretlerini ona taşır).
 * Kurulum bitince bu dosyayı sunucudan SİL.
 */
require __DIR__ . '/lib.php';

header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex');

$h = fn(string $s) => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
$message = '';
$done = false;

try {
    create_schema();
    $hasAdmin = (bool)db()->query("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1")->fetchColumn();
    if ($hasAdmin) {
        $done = true;
        $message = 'Veritabanı güncel ve yönetici hesabı var. Güvenlik için install.php dosyasını sunucudan sil.';
    } elseif (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        $u = trim((string)($_POST['username'] ?? ''));
        $key = (string)($_POST['setup_key'] ?? '');
        $salt = (string)(cfg()['salt'] ?? '');
        $p1 = (string)($_POST['password'] ?? '');
        $p2 = (string)($_POST['password2'] ?? '');
        if ($salt === '' || str_starts_with($salt, 'BURAYA_')) {
            $message = 'Önce api/config.php içindeki salt satırına kendi rastgele metnini yaz.';
        } elseif (!hash_equals($salt, $key)) {
            usleep(800000);
            $message = 'Kurulum anahtarı yanlış. config.php içindeki salt metnini aynen yaz.';
        } elseif (!valid_username($u)) {
            $message = 'Kullanıcı adı 3–20 karakter olmalı (harf, rakam, _ veya .).';
        } elseif (mb_strlen($p1) < 10) {
            $message = 'Şifre en az 10 karakter olmalı.';
        } elseif ($p1 !== $p2) {
            $message = 'Şifreler aynı değil.';
        } else {
            $st = db()->prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)');
            $st->execute([$u]);
            $existing = $st->fetchColumn();
            if ($existing) {
                db()->prepare("UPDATE users SET role = 'admin', pass_hash = ? WHERE id = ?")->execute([password_hash($p1, PASSWORD_DEFAULT), $existing]);
                $adminId = (int)$existing;
            } else {
                db()->prepare("INSERT INTO users (username, pass_hash, role, created_at) VALUES (?, ?, 'admin', ?)")
                    ->execute([$u, password_hash($p1, PASSWORD_DEFAULT), now()]);
                $adminId = (int)db()->lastInsertId();
            }
            // Eski sürümden kalan gidilen ülkeleri yöneticiye taşı
            if (table_exists('visited')) {
                $ins = db()->prepare(is_sqlite()
                    ? 'INSERT OR IGNORE INTO user_visited (user_id, country, created_at) VALUES (?, ?, ?)'
                    : 'INSERT IGNORE INTO user_visited (user_id, country, created_at) VALUES (?, ?, ?)');
                foreach (db()->query('SELECT country, created_at FROM visited') as $r) {
                    $ins->execute([$adminId, $r['country'], $r['created_at']]);
                }
            }
            $done = true;
            $message = 'Kurulum tamam! Şimdi install.php dosyasını sunucudan SİL, sonra siteye dönüp bu hesapla giriş yap.';
        }
    }
} catch (Throwable $e) {
    $message = 'Veritabanına bağlanılamadı. api/config.php içindeki veritabanı adı, kullanıcı ve şifreyi kontrol et.';
    error_log('[dunya-install] ' . $e->getMessage());
}
?>
<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kurulum</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #05070d; color: #e8eefc; font: 16px/1.5 system-ui, sans-serif; }
  form, .box { width: min(92vw, 380px); padding: 28px; border-radius: 18px; background: #0f1524; border: 1px solid #24304a; }
  h1 { margin: 0 0 8px; font-size: 22px; }
  p { margin: 0 0 8px; color: #a9b6d3; font-size: 14px; }
  label { display: block; margin: 14px 0 6px; font-size: 14px; color: #a9b6d3; }
  input { width: 100%; box-sizing: border-box; height: 46px; padding: 0 12px; border-radius: 10px; border: 1px solid #2c3a59; background: #070b14; color: inherit; font-size: 16px; }
  button { margin-top: 20px; width: 100%; height: 48px; border: 0; border-radius: 10px; background: #e8eefc; color: #05070d; font-weight: 700; font-size: 16px; cursor: pointer; }
  .msg { margin-top: 14px; padding: 10px 12px; border-radius: 10px; background: #1b2440; font-size: 14px; }
</style>
</head>
<body>
<?php if ($done): ?>
  <div class="box"><h1>Kurulum</h1><div class="msg"><?= $h($message) ?></div></div>
<?php else: ?>
  <form method="post" autocomplete="off">
    <h1>Yönetici hesabı oluştur</h1>
    <p>Bu hesapla giriş yapınca yönetici notu yazabilir ve yorum silebilirsin.</p>
    <label for="k">Kurulum anahtarı (config.php'deki salt metni)</label>
    <input id="k" name="setup_key" type="password" required>
    <label for="u">Kullanıcı adı</label>
    <input id="u" name="username" required minlength="3" maxlength="20" value="<?= $h((string)($_POST['username'] ?? '')) ?>">
    <label for="p1">Şifre (en az 10 karakter)</label>
    <input id="p1" name="password" type="password" required minlength="10">
    <label for="p2">Şifre tekrar</label>
    <input id="p2" name="password2" type="password" required minlength="10">
    <button type="submit">Kurulumu tamamla</button>
    <?php if ($message): ?><div class="msg"><?= $h($message) ?></div><?php endif; ?>
  </form>
<?php endif; ?>
</body>
</html>
