<?php
declare(strict_types=1);

/** Ortak yardımcılar: veritabanı, JSON yanıtı, oturum, doğrulama */

function cfg(): array
{
    static $c = null;
    return $c ??= require __DIR__ . '/config.php';
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = cfg();
    $pdo = new PDO($c['db_dsn'], $c['db_user'] ?? null, $c['db_pass'] ?? null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}

function is_sqlite(): bool
{
    return db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite';
}

function json_out(mixed $data, int $code = 200): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/** $key: arayüzün kendi dilinde göstereceği hata kodu */
function fail(string $msg, int $code = 400, string $key = ''): never
{
    json_out(['error' => $msg, 'code' => $key], $code);
}

function now(): string
{
    return gmdate('Y-m-d H:i:s');
}

function ago(int $seconds): string
{
    return gmdate('Y-m-d H:i:s', time() - $seconds);
}

function iso(string $dt): string
{
    return str_replace(' ', 'T', $dt) . 'Z';
}

/** IP adresi saklanmaz; sadece tuzlanmış özeti tutulur (hız sınırı için) */
function ip_hash(): string
{
    return hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . (cfg()['salt'] ?? ''));
}

function start_session(): void
{
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_name('dunya_sid');
    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 30,
        'path' => '/',
        'secure' => $https,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

/** Başka bir siteden gönderilen POST isteklerini reddet */
function check_origin(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '') return;
    $host = parse_url($origin, PHP_URL_HOST);
    $self = preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? '');
    if (!$host || strcasecmp($host, $self) !== 0) fail('Geçersiz kaynak.', 403, 'err_forbidden');
}

/** Oturumdaki kullanıcı (veritabanından doğrulanır) */
function current_user(): ?array
{
    static $user = false;
    if ($user !== false) return $user;
    $id = (int)($_SESSION['uid'] ?? 0);
    if ($id <= 0) return $user = null;
    $st = db()->prepare('SELECT id, username, role, email FROM users WHERE id = ?');
    $st->execute([$id]);
    $row = $st->fetch();
    if (!$row) {
        unset($_SESSION['uid']);
        return $user = null;
    }
    return $user = ['id' => (int)$row['id'], 'username' => $row['username'], 'role' => $row['role'], 'email' => $row['email']];
}

function public_user(?array $u): ?array
{
    return $u ? [
        'id' => $u['id'],
        'username' => $u['username'],
        'admin' => $u['role'] === 'admin',
        'hasEmail' => !empty($u['email']),
    ] : null;
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}

function check_csrf(): void
{
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($token) || empty($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], $token)) {
        fail('Oturum doğrulanamadı, sayfayı yenileyip tekrar dene.', 403, 'err_csrf');
    }
}

function require_user(): array
{
    $u = current_user();
    if (!$u) fail('Bu işlem için giriş yapmalısın.', 401, 'err_auth_required');
    check_csrf();
    return $u;
}

function require_admin(): array
{
    $u = require_user();
    if ($u['role'] !== 'admin') fail('Bu işlem için yönetici olmalısın.', 403, 'err_admin_required');
    return $u;
}

function body(): array
{
    $raw = file_get_contents('php://input', false, null, 0, 20000);
    $data = json_decode($raw ?: '[]', true);
    return is_array($data) ? $data : [];
}

/** Ülke (TR) veya il/eyalet (TR-35) kodu */
function place_code(mixed $v): string
{
    $v = strtoupper(trim((string)$v));
    if (!preg_match('/^[A-Z]{2}(-[A-Z0-9]{1,10})?$/', $v)) fail('Geçersiz ülke kodu.', 400, 'err_bad_country');
    return $v;
}

/** Sadece ülke kodu (gittim listesi ülke bazında) */
function country_code(mixed $v): string
{
    $v = strtoupper(trim((string)$v));
    if (!preg_match('/^[A-Z]{2}$/', $v)) fail('Geçersiz ülke kodu.', 400, 'err_bad_country');
    return $v;
}

function clean_text(mixed $s, int $max): string
{
    $s = (string)$s;
    if (!mb_check_encoding($s, 'UTF-8')) return '';
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $s) ?? '';
    $s = preg_replace("/\n{3,}/", "\n\n", str_replace("\r\n", "\n", $s)) ?? '';
    return mb_substr(trim($s), 0, $max);
}

/** Hız sınırı: belirli bir işlem için son $window saniyedeki kayıt sayısı */
function rate_count(string $kind, int $window): int
{
    $st = db()->prepare('SELECT COUNT(*) FROM rate_events WHERE ip_hash = ? AND kind = ? AND created_at > ?');
    $st->execute([ip_hash(), $kind, ago($window)]);
    return (int)$st->fetchColumn();
}

function rate_hit(string $kind): void
{
    db()->prepare('INSERT INTO rate_events (ip_hash, kind, created_at) VALUES (?, ?, ?)')->execute([ip_hash(), $kind, now()]);
    if (random_int(1, 50) === 1) {
        db()->prepare('DELETE FROM rate_events WHERE created_at < ?')->execute([ago(86400 * 2)]);
    }
}

function column_exists(string $table, string $column): bool
{
    if (is_sqlite()) {
        foreach (db()->query("PRAGMA table_info($table)") as $c) if ($c['name'] === $column) return true;
        return false;
    }
    $st = db()->prepare('SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?');
    $st->execute([$table, $column]);
    return (int)$st->fetchColumn() > 0;
}

/** Tabloları oluşturur / günceller (MySQL ve yerel test için SQLite) */
function create_schema(): void
{
    $pdo = db();
    if (is_sqlite()) {
        $pdo->exec('CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE, pass_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT \'user\', created_at TEXT NOT NULL)');
        $pdo->exec('CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, country TEXT NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL, rating INTEGER NULL, ip_hash TEXT NOT NULL, created_at TEXT NOT NULL)');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_comments_country ON comments(country)');
        $pdo->exec('CREATE TABLE IF NOT EXISTS user_visited (user_id INTEGER NOT NULL, country TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, country))');
        $pdo->exec('CREATE TABLE IF NOT EXISTS notes (country TEXT PRIMARY KEY, body TEXT NOT NULL, updated_at TEXT NOT NULL)');
        $pdo->exec('CREATE TABLE IF NOT EXISTS rate_events (id INTEGER PRIMARY KEY AUTOINCREMENT, ip_hash TEXT NOT NULL, kind TEXT NOT NULL, created_at TEXT NOT NULL)');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_rate ON rate_events(ip_hash, kind, created_at)');
        if (!column_exists('comments', 'user_id')) $pdo->exec('ALTER TABLE comments ADD COLUMN user_id INTEGER NULL');
        if (!column_exists('users', 'email')) $pdo->exec('ALTER TABLE users ADD COLUMN email TEXT NULL');
        $pdo->exec('CREATE UNIQUE INDEX IF NOT EXISTS uq_email ON users(email)');
        if (!column_exists('users', 'email_key')) $pdo->exec('ALTER TABLE users ADD COLUMN email_key TEXT NULL');
        backfill_email_keys();
        $pdo->exec('CREATE UNIQUE INDEX IF NOT EXISTS uq_email_key ON users(email_key)');
        $pdo->exec('CREATE TABLE IF NOT EXISTS password_resets (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, token_hash TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT NULL, created_at TEXT NOT NULL)');
        return;
    }
    $opt = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $pdo->exec("CREATE TABLE IF NOT EXISTS users (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(20) NOT NULL,
        pass_hash VARCHAR(255) NOT NULL,
        role VARCHAR(10) NOT NULL DEFAULT 'user',
        created_at DATETIME NOT NULL,
        UNIQUE KEY uq_username (username)
    ) $opt");
    $pdo->exec("CREATE TABLE IF NOT EXISTS comments (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        country CHAR(2) NOT NULL,
        name VARCHAR(60) NOT NULL,
        body TEXT NOT NULL,
        rating TINYINT UNSIGNED NULL,
        ip_hash CHAR(64) NOT NULL,
        created_at DATETIME NOT NULL,
        INDEX idx_country (country)
    ) $opt");
    $pdo->exec("CREATE TABLE IF NOT EXISTS user_visited (
        user_id INT UNSIGNED NOT NULL,
        country CHAR(2) NOT NULL,
        created_at DATETIME NOT NULL,
        PRIMARY KEY (user_id, country)
    ) $opt");
    $pdo->exec("CREATE TABLE IF NOT EXISTS notes (country CHAR(2) PRIMARY KEY, body TEXT NOT NULL, updated_at DATETIME NOT NULL) $opt");
    $pdo->exec("CREATE TABLE IF NOT EXISTS rate_events (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        ip_hash CHAR(64) NOT NULL,
        kind VARCHAR(20) NOT NULL,
        created_at DATETIME NOT NULL,
        INDEX idx_rate (ip_hash, kind, created_at)
    ) $opt");
    if (!column_exists('comments', 'user_id')) $pdo->exec('ALTER TABLE comments ADD COLUMN user_id INT UNSIGNED NULL, ADD INDEX idx_user (user_id)');
    if (!column_exists('users', 'email')) $pdo->exec('ALTER TABLE users ADD COLUMN email VARCHAR(190) NULL, ADD UNIQUE KEY uq_email (email)');
    if (!column_exists('users', 'email_key')) {
        $pdo->exec('ALTER TABLE users ADD COLUMN email_key VARCHAR(190) NULL');
        backfill_email_keys();
        $pdo->exec('ALTER TABLE users ADD UNIQUE KEY uq_email_key (email_key)');
    }
    // il/eyalet kodları için (TR-35) sütunları genişlet
    foreach (['comments', 'notes'] as $t) {
        $st = $pdo->prepare("SELECT CHARACTER_MAXIMUM_LENGTH FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'country'");
        $st->execute([$t]);
        if ((int)$st->fetchColumn() < 13) $pdo->exec("ALTER TABLE $t MODIFY country VARCHAR(13) NOT NULL");
    }
    ensure_wishlist();
    $pdo->exec("CREATE TABLE IF NOT EXISTS password_resets (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id INT UNSIGNED NOT NULL,
        token_hash CHAR(64) NOT NULL,
        expires_at DATETIME NOT NULL,
        used_at DATETIME NULL,
        created_at DATETIME NOT NULL,
        INDEX idx_token (token_hash),
        INDEX idx_user (user_id)
    ) $opt");
}

/** "Gitmek istediğim yerler" tablosu — ayrı kurulum gerekmesin diye ilk kullanımda oluşturulur */
function ensure_wishlist(): void
{
    static $done = false;
    if ($done) return;
    $done = true;
    if (is_sqlite()) {
        db()->exec('CREATE TABLE IF NOT EXISTS user_wishlist (user_id INTEGER NOT NULL, place TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, place))');
        return;
    }
    db()->exec("CREATE TABLE IF NOT EXISTS user_wishlist (
        user_id INT UNSIGNED NOT NULL,
        place VARCHAR(13) NOT NULL,
        created_at DATETIME NOT NULL,
        PRIMARY KEY (user_id, place)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
}

function table_exists(string $table): bool
{
    try {
        db()->query("SELECT 1 FROM $table LIMIT 1");
        return true;
    } catch (Throwable) {
        return false;
    }
}

function valid_username(string $u): bool
{
    return (bool)preg_match('/^[\p{L}\p{N}_.]{3,20}$/u', $u);
}

/** E-posta: küçük harfe çevrilmiş ve doğrulanmış adres, geçersizse null */
function clean_email(mixed $v): ?string
{
    $e = mb_strtolower(trim((string)$v));
    if ($e === '' || mb_strlen($e) > 190 || !filter_var($e, FILTER_VALIDATE_EMAIL)) return null;
    return $e;
}

/** Aynı kutuya giden adresleri tek anahtara indirger: büyük/küçük harf, +ek, Gmail noktaları */
function email_key(string $email): string
{
    [$local, $domain] = array_pad(explode('@', mb_strtolower($email), 2), 2, '');
    $local = explode('+', $local, 2)[0];
    if ($domain === 'googlemail.com') $domain = 'gmail.com';
    if ($domain === 'gmail.com') $local = str_replace('.', '', $local);
    return $local . '@' . $domain;
}

function site_url(): string
{
    $url = (string)(cfg()['site_url'] ?? '');
    if ($url === '') $url = 'https://' . preg_replace('/[^a-z0-9.\-:]/i', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
    return rtrim($url, '/');
}

/** Hosting'in kendi posta sunucusuyla düz metin e-posta gönderir */
function send_mail(string $to, string $subject, string $body): bool
{
    $host = parse_url(site_url(), PHP_URL_HOST) ?: 'localhost';
    $from = (string)(cfg()['mail_from'] ?? '') ?: "no-reply@$host";
    $headers = [
        'From: =?UTF-8?B?' . base64_encode('Dünya Atlası') . "?= <$from>",
        "Reply-To: $from",
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
    ];
    $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    if (!empty(cfg()['mail_log'])) {
        file_put_contents((string)cfg()['mail_log'], "TO: $to\nSUBJECT: $subject\n\n$body\n-----\n", FILE_APPEND);
        return true;
    }
    return @mail($to, $encodedSubject, $body, implode("\r\n", $headers), '-f' . $from);
}

function backfill_email_keys(): void
{
    $rows = db()->query('SELECT id, email FROM users WHERE email IS NOT NULL AND email_key IS NULL')->fetchAll();
    $up = db()->prepare('UPDATE users SET email_key = ? WHERE id = ?');
    $taken = [];
    foreach ($rows as $r) {
        $k = email_key($r['email']);
        if (isset($taken[$k])) continue; // eski çakışmalar: ilk hesap anahtarı alır
        $taken[$k] = true;
        $up->execute([$k, $r['id']]);
    }
}
