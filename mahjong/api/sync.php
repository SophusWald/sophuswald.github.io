<?php
/*
 * 麻将学堂 sync endpoint: username + PIN accounts, data stored as one file per user.
 *
 * Upload this file to <your site>/api/sync.php, next to the app's index.html.
 * It creates api/data/ on first use; the web server must be allowed to write there.
 * Each data file starts with "<?php exit; ?>", so opening it in a browser shows nothing.
 *
 * Requests: POST JSON {action, user, ...}
 *   register {user, pin}            → {token, sections}
 *   login    {user, pin}            → {token, sections}
 *   sync     {user, token, sections} → {sections}  (per section, the newer "t" wins)
 *   logout   {user, token}          → {ok}
 * GET returns {ok: true} so the app can tell whether sync is available.
 *
 * Security is deliberately simple: PINs are stored hashed, logins lock for 15 minutes
 * after 10 wrong PINs, and devices stay signed in with a random token.
 */
declare(strict_types=1);

const DATA_DIR = __DIR__ . '/data';
const GUARD = "<?php exit; ?>\n";
const MAX_BODY = 512 * 1024;
const MAX_FAILS = 10;
const LOCK_SECONDS = 900;
const MAX_TOKENS = 10;
const SECTIONS = ['settings', 'progress', 'match'];

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function out(int $code, array $body): void
{
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    out(200, ['ok' => true, 'app' => 'majiang-sync', 'version' => 1]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    out(405, ['error' => 'method_not_allowed']);
}

$raw = file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
if ($raw === false || strlen($raw) > MAX_BODY) {
    out(413, ['error' => 'too_large']);
}
$req = json_decode($raw, true);
if (!is_array($req)) {
    out(400, ['error' => 'bad_json']);
}

$action = (string)($req['action'] ?? '');
$user = strtolower(trim((string)($req['user'] ?? '')));
if (!preg_match('/^[a-z0-9_.-]{2,32}$/', $user)) {
    out(400, ['error' => 'bad_user']);
}

if (!is_dir(DATA_DIR)) {
    if (!@mkdir(DATA_DIR, 0700, true)) {
        out(500, ['error' => 'no_data_dir']);
    }
    @file_put_contents(DATA_DIR . '/index.html', '');
}
$path = DATA_DIR . '/' . hash('sha256', $user) . '.php';

if (!is_file($path) && $action !== 'register') {
    out(404, ['error' => 'no_user']);
}

$fh = @fopen($path, 'c+');
if (!$fh) {
    out(500, ['error' => 'not_writable']);
}
flock($fh, LOCK_EX);
$contents = stream_get_contents($fh);
$rec = null;
if ($contents !== false && strlen($contents) > strlen(GUARD)) {
    $rec = json_decode(substr($contents, strlen(GUARD)), true);
}

function save($fh, array $rec): void
{
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, GUARD . json_encode($rec, JSON_UNESCAPED_UNICODE));
    fflush($fh);
}

function finish($fh, int $code, array $body): void
{
    flock($fh, LOCK_UN);
    fclose($fh);
    out($code, $body);
}

function new_token(array &$rec): string
{
    $token = bin2hex(random_bytes(24));
    $rec['tokens'][] = ['h' => hash('sha256', $token), 'used' => time()];
    usort($rec['tokens'], fn($a, $b) => $b['used'] <=> $a['used']);
    $rec['tokens'] = array_slice($rec['tokens'], 0, MAX_TOKENS);
    return $token;
}

function token_index(array $rec, string $token): int
{
    $h = hash('sha256', $token);
    foreach ($rec['tokens'] as $i => $t) {
        if (hash_equals($t['h'], $h)) {
            return $i;
        }
    }
    return -1;
}

function sections_out(array $rec)
{
    return empty($rec['sections']) ? new stdClass() : $rec['sections'];
}

switch ($action) {
    case 'register':
        if (is_array($rec)) {
            finish($fh, 409, ['error' => 'exists']);
        }
        $pin = (string)($req['pin'] ?? '');
        if (!preg_match('/^\d{4,8}$/', $pin)) {
            fclose($fh);
            @unlink($path);
            out(400, ['error' => 'bad_pin_format']);
        }
        $rec = [
            'pin' => password_hash($pin, PASSWORD_DEFAULT),
            'created' => time(), 'fails' => 0, 'lockedUntil' => 0, 'tokens' => [], 'sections' => [],
        ];
        $token = new_token($rec);
        save($fh, $rec);
        finish($fh, 200, ['token' => $token, 'sections' => new stdClass()]);

    case 'login':
        if (!is_array($rec)) {
            finish($fh, 404, ['error' => 'no_user']);
        }
        if ($rec['lockedUntil'] > time()) {
            finish($fh, 429, ['error' => 'locked', 'retryAfter' => $rec['lockedUntil'] - time()]);
        }
        if (!password_verify((string)($req['pin'] ?? ''), $rec['pin'])) {
            $rec['fails']++;
            if ($rec['fails'] >= MAX_FAILS) {
                $rec['fails'] = 0;
                $rec['lockedUntil'] = time() + LOCK_SECONDS;
            }
            save($fh, $rec);
            finish($fh, 401, ['error' => 'bad_pin']);
        }
        $rec['fails'] = 0;
        $token = new_token($rec);
        save($fh, $rec);
        finish($fh, 200, ['token' => $token, 'sections' => sections_out($rec)]);

    case 'sync':
        if (!is_array($rec)) {
            finish($fh, 404, ['error' => 'no_user']);
        }
        $i = token_index($rec, (string)($req['token'] ?? ''));
        if ($i < 0) {
            finish($fh, 401, ['error' => 'bad_token']);
        }
        $rec['tokens'][$i]['used'] = time();
        $incoming = $req['sections'] ?? [];
        if (is_array($incoming)) {
            foreach (SECTIONS as $name) {
                $s = $incoming[$name] ?? null;
                if (!is_array($s) || !isset($s['t']) || !is_numeric($s['t']) || !array_key_exists('data', $s)) {
                    continue;
                }
                $old = $rec['sections'][$name] ?? null;
                if (!$old || $s['t'] > $old['t']) {
                    $rec['sections'][$name] = ['t' => $s['t'], 'data' => $s['data']];
                }
            }
        }
        save($fh, $rec);
        finish($fh, 200, ['sections' => sections_out($rec)]);

    case 'logout':
        if (is_array($rec)) {
            $i = token_index($rec, (string)($req['token'] ?? ''));
            if ($i >= 0) {
                array_splice($rec['tokens'], $i, 1);
                save($fh, $rec);
            }
        }
        finish($fh, 200, ['ok' => true]);

    default:
        finish($fh, 400, ['error' => 'bad_action']);
}
