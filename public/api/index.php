<?php
declare(strict_types=1);

require __DIR__ . '/lib.php';

set_exception_handler(function (Throwable $e) {
    error_log('[dunya-api] ' . $e->getMessage());
    fail('Sunucu hatası. Biraz sonra tekrar dene.', 500);
});

start_session();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = (string)($_GET['action'] ?? '');

if ($method === 'POST') {
    // Yalnızca kendi sitemizden gelen JSON istekleri
    if (!str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) fail('Geçersiz istek türü.', 415);
    check_origin();
}

function public_comment(array $r): array
{
    return [
        'id' => (int)$r['id'],
        'userId' => isset($r['user_id']) ? (int)$r['user_id'] : null,
        'name' => $r['name'],
        'body' => $r['body'],
        'rating' => $r['rating'] === null ? null : (int)$r['rating'],
        'createdAt' => iso($r['created_at']),
    ];
}

function session_state(): array
{
    return ['user' => public_user(current_user()), 'csrf' => csrf_token()];
}

function login_as(array $row): never
{
    session_regenerate_id(true);
    $_SESSION['uid'] = (int)$row['id'];
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    json_out(['user' => public_user(['id' => (int)$row['id'], 'username' => $row['username'], 'role' => $row['role'], 'email' => $row['email'] ?? null]), 'csrf' => $_SESSION['csrf']]);
}

switch ("$method $action") {
    /* ── Genel bakış ── */
    case 'GET overview': {
        $u = current_user();
        $visited = [];
        $wishlist = [];
        if ($u) {
            $st = db()->prepare('SELECT country FROM user_visited WHERE user_id = ? ORDER BY created_at');
            $st->execute([$u['id']]);
            $visited = $st->fetchAll(PDO::FETCH_COLUMN);
            ensure_wishlist();
            $st = db()->prepare('SELECT place FROM user_wishlist WHERE user_id = ? ORDER BY created_at DESC');
            $st->execute([$u['id']]);
            $wishlist = $st->fetchAll(PDO::FETCH_COLUMN);
        }
        $counts = [];
        foreach (db()->query('SELECT country, COUNT(*) AS n FROM comments GROUP BY country') as $r) {
            $counts[$r['country']] = (int)$r['n'];
        }
        $notes = db()->query('SELECT country FROM notes')->fetchAll(PDO::FETCH_COLUMN);
        json_out(['visited' => $visited, 'wishlist' => $wishlist, 'commentCounts' => (object)$counts, 'notes' => $notes] + session_state());
    }

    /* ── Bir ülkenin yorumları ve yönetici notu ── */
    case 'GET country': {
        $code = place_code($_GET['code'] ?? '');
        $st = db()->prepare('SELECT id, user_id, name, body, rating, created_at FROM comments WHERE country = ? ORDER BY id DESC LIMIT 200');
        $st->execute([$code]);
        $comments = array_map('public_comment', $st->fetchAll());

        $st = db()->prepare('SELECT body, updated_at FROM notes WHERE country = ?');
        $st->execute([$code]);
        $note = $st->fetch() ?: null;

        $visited = false;
        if ($u = current_user()) {
            $st = db()->prepare('SELECT 1 FROM user_visited WHERE user_id = ? AND country = ?');
            $st->execute([$u['id'], substr($code, 0, 2)]);
            $visited = (bool)$st->fetchColumn();
        }

        $regionCounts = [];
        $regionNotes = [];
        if (strlen($code) === 2) {
            $st = db()->prepare('SELECT country, COUNT(*) AS n FROM comments WHERE country LIKE ? GROUP BY country');
            $st->execute([$code . '-%']);
            foreach ($st->fetchAll() as $r) $regionCounts[$r['country']] = (int)$r['n'];
            $st = db()->prepare('SELECT country FROM notes WHERE country LIKE ?');
            $st->execute([$code . '-%']);
            $regionNotes = $st->fetchAll(PDO::FETCH_COLUMN);
        }

        json_out([
            'code' => $code,
            'visited' => $visited,
            'regionCounts' => (object)$regionCounts,
            'regionNotes' => $regionNotes,
            'note' => $note ? ['body' => $note['body'], 'updatedAt' => iso($note['updated_at'])] : null,
            'comments' => $comments,
        ]);
    }

    /* ── Hesap ── */
    case 'GET me':
        json_out(session_state());

    case 'POST register': {
        $in = body();
        if (!empty($in['website'])) fail('Kayıt yapılamadı.', 400, 'err_forbidden'); // bot tuzağı
        if (rate_count('register', 3600) >= 5) fail('Çok fazla deneme.', 429, 'err_rate');

        $username = trim((string)($in['username'] ?? ''));
        $password = (string)($in['password'] ?? '');
        $email = clean_email($in['email'] ?? '');
        if (!valid_username($username)) fail('Geçersiz kullanıcı adı.', 400, 'err_bad_username');
        if (!$email) fail('Geçerli bir e-posta adresi yaz.', 400, 'err_bad_email');
        if (mb_strlen($password) < 8 || mb_strlen($password) > 200) fail('Şifre en az 8 karakter olmalı.', 400, 'err_weak_password');

        $st = db()->prepare('SELECT 1 FROM users WHERE LOWER(username) = LOWER(?)');
        $st->execute([$username]);
        if ($st->fetchColumn()) fail('Bu kullanıcı adı alınmış.', 409, 'err_username_taken');
        $st = db()->prepare('SELECT 1 FROM users WHERE email = ? OR email_key = ?');
        $st->execute([$email, email_key($email)]);
        if ($st->fetchColumn()) fail('Bu e-posta adresiyle zaten bir hesap var.', 409, 'err_email_taken');

        rate_hit('register');
        db()->prepare("INSERT INTO users (username, email, email_key, pass_hash, role, created_at) VALUES (?, ?, ?, ?, 'user', ?)")
            ->execute([$username, $email, email_key($email), password_hash($password, PASSWORD_DEFAULT), now()]);
        login_as(['id' => (int)db()->lastInsertId(), 'username' => $username, 'role' => 'user', 'email' => $email]);
    }

    case 'POST login': {
        if (rate_count('login_fail', 900) >= 8) fail('Çok fazla hatalı deneme. 15 dakika sonra tekrar dene.', 429, 'err_rate');
        $in = body();
        $login = trim((string)($in['username'] ?? ''));
        if (str_contains($login, '@')) {
            $st = db()->prepare('SELECT id, username, role, email, pass_hash FROM users WHERE email = ? OR email_key = ? LIMIT 1');
            $st->execute([mb_strtolower($login), email_key($login)]);
        } else {
            $st = db()->prepare('SELECT id, username, role, email, pass_hash FROM users WHERE LOWER(username) = LOWER(?)');
            $st->execute([$login]);
        }
        $row = $st->fetch();
        $ok = $row && password_verify((string)($in['password'] ?? ''), $row['pass_hash']);
        if (!$ok) {
            rate_hit('login_fail');
            usleep(400000);
            fail('Kullanıcı adı veya şifre yanlış.', 401, 'err_bad_login');
        }
        if (password_needs_rehash($row['pass_hash'], PASSWORD_DEFAULT)) {
            db()->prepare('UPDATE users SET pass_hash = ? WHERE id = ?')->execute([password_hash((string)$in['password'], PASSWORD_DEFAULT), $row['id']]);
        }
        login_as($row);
    }

    case 'POST logout':
        check_csrf();
        $_SESSION = [];
        session_destroy();
        json_out(['user' => null, 'csrf' => null]);

    /* ── Şifremi unuttum: hesap olsa da olmasa da aynı yanıt (hesap varlığı sızdırılmaz) ── */
    case 'POST forgot': {
        $in = body();
        $email = clean_email($in['email'] ?? '');
        if (!$email) fail('Geçerli bir e-posta adresi yaz.', 400, 'err_bad_email');
        if (rate_count('forgot', 3600) >= 5) fail('Çok fazla deneme.', 429, 'err_rate');
        rate_hit('forgot');

        $st = db()->prepare('SELECT id, username, email FROM users WHERE email = ? OR email_key = ? LIMIT 1');
        $st->execute([$email, email_key($email)]);
        $u = $st->fetch();
        if ($u) {
            $email = $u['email']; // her zaman kayıtlı adrese gönder
            $st = db()->prepare('SELECT COUNT(*) FROM password_resets WHERE user_id = ? AND created_at > ?');
            $st->execute([$u['id'], ago(3600)]);
            if ((int)$st->fetchColumn() < 3) {
                $token = bin2hex(random_bytes(32));
                db()->prepare('INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)')
                    ->execute([$u['id'], hash('sha256', $token), gmdate('Y-m-d H:i:s', time() + 3600), now()]);
                $link = site_url() . '/#sifre=' . $token;
                $lang = in_array($in['lang'] ?? '', ['tr', 'en', 'de'], true) ? $in['lang'] : 'tr';
                $t = [
                    'tr' => ['Şifre sıfırlama', "Merhaba {$u['username']},\n\nŞifreni sıfırlamak için bu bağlantıyı aç (1 saat geçerli):\n$link\n\nBu isteği sen yapmadıysan bu e-postayı yok sayabilirsin.\n\nDünya Atlası"],
                    'en' => ['Password reset', "Hi {$u['username']},\n\nOpen this link to reset your password (valid for 1 hour):\n$link\n\nIf you didn't ask for this, you can ignore this email.\n\nWorld Atlas"],
                    'de' => ['Passwort zurücksetzen', "Hallo {$u['username']},\n\nÖffne diesen Link, um dein Passwort zurückzusetzen (1 Stunde gültig):\n$link\n\nFalls du das nicht angefordert hast, ignoriere diese E-Mail.\n\nWeltatlas"],
                ][$lang];
                if (!send_mail($email, $t[0], $t[1])) error_log('[dunya-api] sifre e-postasi gonderilemedi');
            }
        }
        json_out(['ok' => true]);
    }

    case 'POST reset': {
        $in = body();
        $token = (string)($in['token'] ?? '');
        $password = (string)($in['password'] ?? '');
        if (!preg_match('/^[a-f0-9]{64}$/', $token)) fail('Bağlantı geçersiz veya süresi dolmuş.', 400, 'err_bad_token');
        if (mb_strlen($password) < 8 || mb_strlen($password) > 200) fail('Şifre en az 8 karakter olmalı.', 400, 'err_weak_password');
        if (rate_count('reset_fail', 900) >= 10) fail('Çok fazla deneme.', 429, 'err_rate');

        $st = db()->prepare('SELECT r.id, r.user_id, u.username, u.role, u.email FROM password_resets r JOIN users u ON u.id = r.user_id
            WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > ?');
        $st->execute([hash('sha256', $token), now()]);
        $row = $st->fetch();
        if (!$row) {
            rate_hit('reset_fail');
            fail('Bağlantı geçersiz veya süresi dolmuş.', 400, 'err_bad_token');
        }
        db()->prepare('UPDATE users SET pass_hash = ? WHERE id = ?')->execute([password_hash($password, PASSWORD_DEFAULT), $row['user_id']]);
        db()->prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL')->execute([now(), $row['user_id']]);
        login_as(['id' => (int)$row['user_id'], 'username' => $row['username'], 'role' => $row['role'], 'email' => $row['email']]);
    }

    /* ── Hesaba e-posta ekle / değiştir (mevcut şifre gerekli) ── */
    case 'POST email': {
        $u = require_user();
        $in = body();
        $email = clean_email($in['email'] ?? '');
        if (!$email) fail('Geçerli bir e-posta adresi yaz.', 400, 'err_bad_email');
        if (rate_count('login_fail', 900) >= 8) fail('Çok fazla deneme.', 429, 'err_rate');
        $st = db()->prepare('SELECT pass_hash FROM users WHERE id = ?');
        $st->execute([$u['id']]);
        if (!password_verify((string)($in['password'] ?? ''), (string)$st->fetchColumn())) {
            rate_hit('login_fail');
            fail('Şifre yanlış.', 401, 'err_bad_password');
        }
        $st = db()->prepare('SELECT 1 FROM users WHERE (email = ? OR email_key = ?) AND id <> ?');
        $st->execute([$email, email_key($email), $u['id']]);
        if ($st->fetchColumn()) fail('Bu e-posta adresiyle zaten bir hesap var.', 409, 'err_email_taken');
        db()->prepare('UPDATE users SET email = ?, email_key = ? WHERE id = ?')->execute([$email, email_key($email), $u['id']]);
        json_out(['ok' => true, 'user' => public_user(['email' => $email] + $u)]);
    }

    /* ── Yorum (giriş gerekli, anında yayınlanır) ── */
    case 'POST comment': {
        $u = require_user();
        $in = body();
        $code = place_code($in['code'] ?? '');
        $text = clean_text($in['body'] ?? '', 800);
        $rating = $in['rating'] ?? null;
        $rating = is_numeric($rating) ? max(1, min(5, (int)$rating)) : null;

        if (mb_strlen($text) < 5) fail('Yorum çok kısa.', 400, 'err_too_short');
        if (preg_match_all('~https?://~i', $text) > 2) fail('Yorumda çok fazla bağlantı var.', 400, 'err_too_many_links');

        $st = db()->prepare('SELECT COUNT(*) FROM comments WHERE user_id = ? AND created_at > ?');
        $st->execute([$u['id'], ago(600)]);
        if ((int)$st->fetchColumn() >= 4) fail('Çok hızlı yorum gönderdin.', 429, 'err_rate');
        $st->execute([$u['id'], ago(86400)]);
        if ((int)$st->fetchColumn() >= 30) fail('Bugünlük yorum sınırına ulaştın.', 429, 'err_rate');

        $created = now();
        db()->prepare('INSERT INTO comments (country, user_id, name, body, rating, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
            ->execute([$code, $u['id'], $u['username'], $text, $rating, ip_hash(), $created]);
        json_out(['ok' => true, 'comment' => public_comment([
            'id' => (int)db()->lastInsertId(), 'user_id' => $u['id'], 'name' => $u['username'],
            'body' => $text, 'rating' => $rating, 'created_at' => $created,
        ])], 201);
    }

    case 'POST delete_comment': {
        $u = require_user();
        $id = (int)(body()['id'] ?? 0);
        $st = db()->prepare('SELECT user_id FROM comments WHERE id = ?');
        $st->execute([$id]);
        $owner = $st->fetchColumn();
        if ($owner === false) json_out(['ok' => true]);
        if ($u['role'] !== 'admin' && (int)$owner !== $u['id']) fail('Bu işlem için yetkin yok.', 403, 'err_forbidden');
        db()->prepare('DELETE FROM comments WHERE id = ?')->execute([$id]);
        json_out(['ok' => true]);
    }

    /* ── Kişisel "gittim" listesi ── */
    case 'POST visited': {
        $u = require_user();
        $in = body();
        $code = country_code($in['code'] ?? '');
        if (!empty($in['visited'])) {
            $sql = is_sqlite()
                ? 'INSERT OR IGNORE INTO user_visited (user_id, country, created_at) VALUES (?, ?, ?)'
                : 'INSERT IGNORE INTO user_visited (user_id, country, created_at) VALUES (?, ?, ?)';
            db()->prepare($sql)->execute([$u['id'], $code, now()]);
        } else {
            db()->prepare('DELETE FROM user_visited WHERE user_id = ? AND country = ?')->execute([$u['id'], $code]);
        }
        json_out(['ok' => true, 'code' => $code, 'visited' => !empty($in['visited'])]);
    }

    /* ── Gitmek istediğim yerler (ülke "JP" veya şehir "JP-13") ── */
    case 'POST wish': {
        $u = require_user();
        $in = body();
        $code = place_code($in['code'] ?? '');
        ensure_wishlist();
        if (!empty($in['wish'])) {
            $st = db()->prepare('SELECT COUNT(*) FROM user_wishlist WHERE user_id = ?');
            $st->execute([$u['id']]);
            if ((int)$st->fetchColumn() >= 500) fail('Listen dolu.', 400, 'err_list_full');
            $sql = is_sqlite()
                ? 'INSERT OR IGNORE INTO user_wishlist (user_id, place, created_at) VALUES (?, ?, ?)'
                : 'INSERT IGNORE INTO user_wishlist (user_id, place, created_at) VALUES (?, ?, ?)';
            db()->prepare($sql)->execute([$u['id'], $code, now()]);
        } else {
            db()->prepare('DELETE FROM user_wishlist WHERE user_id = ? AND place = ?')->execute([$u['id'], $code]);
        }
        json_out(['ok' => true, 'code' => $code, 'wish' => !empty($in['wish'])]);
    }

    /* ── Yönetici notu ── */
    case 'POST note': {
        require_admin();
        $in = body();
        $code = place_code($in['code'] ?? '');
        $text = clean_text($in['body'] ?? '', 4000);
        db()->prepare('DELETE FROM notes WHERE country = ?')->execute([$code]);
        if ($text === '') json_out(['ok' => true, 'note' => null]);
        $updated = now();
        db()->prepare('INSERT INTO notes (country, body, updated_at) VALUES (?, ?, ?)')->execute([$code, $text, $updated]);
        json_out(['ok' => true, 'note' => ['body' => $text, 'updatedAt' => iso($updated)]]);
    }

    default:
        fail('Bilinmeyen istek.', 404);
}
