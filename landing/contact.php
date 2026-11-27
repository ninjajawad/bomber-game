<?php
/**
 * contact.php — OPTIONNEL (mode 'php' dans landing.js).
 * Insère le formulaire dans MySQL avec PDO + requêtes préparées. Nécessite XAMPP (Apache + MySQL).
 *
 * Mise en place :
 *   1. Démarrer Apache et MySQL dans XAMPP.
 *   2. Importer landing/schema.sql dans phpMyAdmin (crée la base `bomber_game` et la table `contacts`).
 *   3. Dans landing.js, mettre mode: 'php'.
 *   4. Ouvrir http://localhost/bomber-game/landing/
 * Ajuste les identifiants ci-dessous si besoin (XAMPP : root sans mot de passe par défaut).
 */
header('Content-Type: application/json; charset=utf-8');

const DB_HOST = '127.0.0.1';
const DB_NAME = 'bomber_game';
const DB_USER = 'root';
const DB_PASS = '';

function fail(int $code, string $msg): never {
    http_response_code($code);
    echo json_encode(['ok' => false, 'error' => $msg]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail(405, 'Méthode non autorisée');

$pseudo  = trim($_POST['pseudo'] ?? '');
$email   = trim($_POST['email'] ?? '');
$message = trim($_POST['message'] ?? '');

// Validation côté serveur (ne jamais se fier au JS seul)
if (mb_strlen($pseudo) < 2 || mb_strlen($pseudo) > 20) fail(422, 'Pseudo invalide');
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 120) fail(422, 'Email invalide');
if (mb_strlen($message) > 500) fail(422, 'Message trop long');

try {
    $pdo = new PDO(
        'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
        DB_USER,
        DB_PASS,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]
    );
    // Requête préparée : protège contre l'injection SQL
    $stmt = $pdo->prepare('INSERT INTO contacts (pseudo, email, message) VALUES (:pseudo, :email, :message)');
    $stmt->execute([':pseudo' => $pseudo, ':email' => $email, ':message' => $message]);
    echo json_encode(['ok' => true]);
} catch (PDOException $e) {
    error_log('contact.php : ' . $e->getMessage());
    fail(500, 'Erreur base de données');
}
