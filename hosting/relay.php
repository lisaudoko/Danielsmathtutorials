<?php
// Passes /pep/api/... on to the Daniel Tutorial PEP function on Supabase, so the browser only ever talks to this website.
// Accounts, progress and every check stay on the server. Nothing is saved here.
$server = 'https://ilyflfplqonsiifcreph.supabase.co/functions/v1/pep';

$uri = parse_url($_SERVER['REQUEST_URI']);
$at = strpos($uri['path'], '/api/');
$path = $at === false ? '' : substr($uri['path'], $at);
$method = $_SERVER['REQUEST_METHOD'];
if (!preg_match('#^/api/[A-Za-z0-9_./-]+$#', $path) || strpos($path, '..') !== false || !in_array($method, ['GET', 'POST', 'PATCH', 'DELETE'], true)) {
  http_response_code(404);
  exit;
}

// Only this site's own sign-in cookie are passed on, never the rest of the website's.
$cookies = [];
foreach (explode(';', $_SERVER['HTTP_COOKIE'] ?? '') as $c) {
  $c = trim($c);
  if (strncmp($c, '__Host-dt=', 10) === 0) $cookies[] = $c;
}

$send = ['Expect:'];
if ($cookies) $send[] = 'Cookie: ' . implode('; ', $cookies);
if (!empty($_SERVER['CONTENT_TYPE'])) $send[] = 'Content-Type: ' . $_SERVER['CONTENT_TYPE'];
if (!empty($_SERVER['HTTP_ORIGIN'])) $send[] = 'Origin: ' . $_SERVER['HTTP_ORIGIN'];
// Tells the server who is really asking, so one person's wrong guesses do not slow down everyone.
if (is_file(__DIR__ . '/relay-key.php')) {
  $send[] = 'X-Relay-Key: ' . require __DIR__ . '/relay-key.php';
  $send[] = 'X-Relay-IP: ' . $_SERVER['REMOTE_ADDR'];
}

header('Cache-Control: private, no-store');
header('X-LiteSpeed-Cache-Control: no-cache');
header('X-Content-Type-Options: nosniff');
header('X-Accel-Buffering: no'); // the AI assistant's answer arrives a piece at a time

$curl = curl_init($server . $path . (isset($uri['query']) ? '?' . $uri['query'] : ''));
curl_setopt_array($curl, [
  CURLOPT_CUSTOMREQUEST => $method,
  CURLOPT_HTTPHEADER => $send,
  CURLOPT_FOLLOWLOCATION => false,
  CURLOPT_CONNECTTIMEOUT => 30,
  CURLOPT_TIMEOUT => 120,
  CURLOPT_HEADERFUNCTION => function ($curl, $line) {
    if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m)) http_response_code((int)$m[1]);
    elseif (preg_match('#^(content-type|set-cookie):#i', $line)) header(trim($line), false);
    return strlen($line);
  },
  CURLOPT_WRITEFUNCTION => function ($curl, $part) {
    echo $part;
    if (ob_get_level()) ob_flush();
    flush();
    return strlen($part);
  },
]);
if ($method !== 'GET') curl_setopt($curl, CURLOPT_POSTFIELDS, file_get_contents('php://input'));
@set_time_limit(150);
if (curl_exec($curl) === false && !headers_sent()) {
  http_response_code(502);
  header('Content-Type: application/json');
  echo '{"error":"Daniel Tutorial PEP could not be reached. Please try again."}';
}
