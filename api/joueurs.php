<?php
/**
 * api/joueurs.php — VERSION MYSQL DU PROFIL (DÉSACTIVÉE).
 *
 * Tout le code est en commentaire : tant que tu ne l'actives pas, ce fichier ne
 * fait que répondre 501. Le jeu utilise le localStorage (js/profile.js).
 *
 * Pour l'activer (XAMPP) :
 *   1. Importer api/joueurs.sql dans phpMyAdmin.
 *   2. Supprimer le bloc "DÉSACTIVÉ" juste en dessous (les 4 lignes http_response_code/echo/exit).
 *   3. Retirer les deux marqueurs de commentaire "ACTIVER" (ouvrant et fermant) qui entourent le code.
 *   4. Dans js/profile.js, remplacer les fonctions par les appels fetch() indiqués en bas du fichier.
 */
header('Content-Type: application/json; charset=utf-8');

// --- DÉSACTIVÉ ---------------------------------------------------------------
http_response_code(501);
echo json_encode(['ok' => false, 'error' => 'API désactivée : voir api/joueurs.php']);
exit;
// -----------------------------------------------------------------------------

/*ACTIVER
session_start();

const DB_HOST = '127.0.0.1';
const DB_NAME = 'bomber_game';
const DB_USER = 'root';
const DB_PASS = '';

$pdo = new PDO(
    'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
    DB_USER, DB_PASS,
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]
);

function out(array $data, int $code = 200): never {
    http_response_code($code);
    echo json_encode($data);
    exit;
}

// Colonnes SQL <-> champs du profil JS
function toProfile(array $r): array {
    return [
        'id' => (int)$r['id'], 'pseudo' => $r['pseudo'], 'email' => $r['email'],
        'hero' => $r['heros_equipe'], 'coins' => (int)$r['pieces'], 'country' => $r['pays'] ?? '', 'bio' => $r['bio'],
        'createdAt' => strtotime($r['created_at']) * 1000,
        'settings' => [
            'keys' => $r['touches'], 'sound' => (bool)$r['son_actif'], 'music' => (bool)$r['musique_active'],
            'volume' => (int)$r['volume'], 'difficulty' => $r['difficulte'], 'theme' => $r['theme'],
        ],
        'stats' => [
            'bestScore' => (int)$r['meilleur_score'], 'games' => (int)$r['parties_jouees'],
            'maxLevel' => (int)$r['niveau_max'], 'kills' => (int)$r['ennemis_tues'],
            'coinsEarned' => (int)$r['pieces_gagnees'], 'chests' => (int)$r['coffres_ouverts'],
        ],
    ];
}

function current(PDO $pdo): ?array {
    if (empty($_SESSION['joueur_id'])) return null;
    $st = $pdo->prepare('SELECT * FROM joueurs WHERE id = :id');
    $st->execute([':id' => $_SESSION['joueur_id']]);
    return $st->fetch(PDO::FETCH_ASSOC) ?: null;
}

$in = json_decode(file_get_contents('php://input'), true) ?? [];
$action = $in['action'] ?? '';

switch ($action) {
    case 'login': // pseudo + email : connexion ou inscription
        $pseudo = trim($in['pseudo'] ?? '');
        $email  = trim($in['email'] ?? '');
        if (!preg_match('/^[\p{L}\p{N} _.\-]{2,15}$/u', $pseudo)) out(['ok' => false, 'errors' => ['pseudo' => 'Pseudo invalide']], 422);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) out(['ok' => false, 'errors' => ['email' => 'Email invalide']], 422);
        $st = $pdo->prepare('SELECT * FROM joueurs WHERE pseudo = :p');
        $st->execute([':p' => $pseudo]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if ($row) {
            if (strcasecmp($row['email'], $email) !== 0) out(['ok' => false, 'errors' => ['email' => 'Email incorrect pour ce pseudo.']], 401);
            $created = false;
        } else {
            $pdo->prepare('INSERT INTO joueurs (pseudo, email) VALUES (:p, :e)')->execute([':p' => $pseudo, ':e' => $email]);
            $row = ['id' => $pdo->lastInsertId()];
            $created = true;
        }
        $_SESSION['joueur_id'] = (int)$row['id'];
        out(['ok' => true, 'created' => $created, 'profile' => toProfile(current($pdo))]);

    case 'update':
        $me = current($pdo) ?? out(['ok' => false, 'error' => 'Non connecté'], 401);
        $s = $in['settings'] ?? [];
        $pdo->prepare(
            'UPDATE joueurs SET pseudo=:pseudo, email=:email, pays=:pays, bio=:bio,
             touches=:touches, son_actif=:son, musique_active=:musique, volume=:volume, difficulte=:diff, theme=:theme
             WHERE id=:id'
        )->execute([
            ':pseudo' => trim($in['pseudo'] ?? $me['pseudo']), ':email' => trim($in['email'] ?? $me['email']),
            ':pays' => ($in['country'] ?? '') ?: null,
            ':bio' => mb_substr(trim($in['bio'] ?? ''), 0, 120),
            ':touches' => $s['keys'] ?? 'both', ':son' => (int)($s['sound'] ?? 1), ':musique' => (int)($s['music'] ?? 1),
            ':volume' => max(0, min(100, (int)($s['volume'] ?? 70))), ':diff' => $s['difficulty'] ?? 'normal',
            ':theme' => $s['theme'] ?? 'dark', ':id' => $me['id'],
        ]);
        out(['ok' => true, 'profile' => toProfile(current($pdo))]);

    case 'record': // fin de partie : met à jour les statistiques
        $me = current($pdo) ?? out(['ok' => false, 'error' => 'Non connecté'], 401);
        $pdo->prepare(
            'UPDATE joueurs SET parties_jouees = parties_jouees + 1, meilleur_score = GREATEST(meilleur_score, :s),
             niveau_max = GREATEST(niveau_max, :l), ennemis_tues = ennemis_tues + :k,
             pieces = pieces + :c, pieces_gagnees = pieces_gagnees + :c WHERE id = :id'
        )->execute([':s' => (int)$in['score'], ':l' => (int)$in['level'], ':k' => (int)$in['kills'],
            ':c' => intdiv((int)$in['score'], 50) + 3 * (int)$in['kills'] + 40 * (int)($in['levelsCleared'] ?? 0), ':id' => $me['id']]);
        out(['ok' => true, 'profile' => toProfile(current($pdo))]);

    case 'reset_stats':
        $me = current($pdo) ?? out(['ok' => false, 'error' => 'Non connecté'], 401);
        $pdo->prepare('UPDATE joueurs SET meilleur_score=0, parties_jouees=0, niveau_max=0, ennemis_tues=0, pieces_gagnees=0, coffres_ouverts=0 WHERE id=:id')->execute([':id' => $me['id']]);
        out(['ok' => true, 'profile' => toProfile(current($pdo))]);

    case 'open_chest': // achat + tirage d'un héros, dans une transaction (aucun argent réel : pièces virtuelles)
        $me = current($pdo) ?? out(['ok' => false, 'error' => 'Non connecté'], 401);
        $chests = ['bronze' => [100, ['common' => 70, 'rare' => 25, 'epic' => 5, 'legendary' => 0]],
                   'silver' => [300, ['common' => 35, 'rare' => 45, 'epic' => 17, 'legendary' => 3]],
                   'gold'   => [800, ['common' => 10, 'rare' => 40, 'epic' => 35, 'legendary' => 15]]];
        $refund = ['common' => 30, 'rare' => 80, 'epic' => 200, 'legendary' => 500];
        $type = $in['type'] ?? '';
        if (!isset($chests[$type])) out(['ok' => false, 'error' => 'Coffre inconnu'], 422);
        [$price, $odds] = $chests[$type];
        $pdo->beginTransaction();
        $st = $pdo->prepare('SELECT pieces FROM joueurs WHERE id = :id FOR UPDATE'); // verrou : pas de double dépense
        $st->execute([':id' => $me['id']]);
        if ((int)$st->fetchColumn() < $price) { $pdo->rollBack(); out(['ok' => false, 'error' => 'Pas assez de pièces'], 402); }
        // Tirage pondéré de la rareté puis d'un héros (hors héros de départ)
        $roll = mt_rand() / mt_getrandmax() * array_sum($odds); $rarity = 'common';
        foreach ($odds as $r => $w) { $roll -= $w; if ($roll < 0) { $rarity = $r; break; } }
        $pool = $pdo->prepare('SELECT id FROM heros WHERE rarete = :r AND de_depart = 0');
        $pool->execute([':r' => $rarity]);
        $ids = $pool->fetchAll(PDO::FETCH_COLUMN);
        $heroId = $ids[random_int(0, count($ids) - 1)];
        $own = $pdo->prepare('SELECT COUNT(*) FROM joueur_heros WHERE joueur_id = :j AND heros_id = :h');
        $own->execute([':j' => $me['id'], ':h' => $heroId]);
        $duplicate = (int)$own->fetchColumn() > 0;
        if (!$duplicate) $pdo->prepare('INSERT INTO joueur_heros (joueur_id, heros_id) VALUES (:j, :h)')->execute([':j' => $me['id'], ':h' => $heroId]);
        $gain = $duplicate ? $refund[$rarity] : 0; // doublon converti en pièces
        $pdo->prepare('UPDATE joueurs SET pieces = pieces - :p + :g, coffres_ouverts = coffres_ouverts + 1 WHERE id = :id')
            ->execute([':p' => $price, ':g' => $gain, ':id' => $me['id']]);
        $pdo->commit();
        out(['ok' => true, 'hero' => $heroId, 'rarity' => $rarity, 'duplicate' => $duplicate, 'refund' => $gain]);

    case 'set_hero':
        $me = current($pdo) ?? out(['ok' => false, 'error' => 'Non connecté'], 401);
        $st = $pdo->prepare('SELECT COUNT(*) FROM joueur_heros WHERE joueur_id = :j AND heros_id = :h');
        $st->execute([':j' => $me['id'], ':h' => $in['heroId'] ?? '']);
        if ((int)$st->fetchColumn() === 0 && ($in['heroId'] ?? '') !== 'recruit') out(['ok' => false, 'error' => 'Héros non possédé'], 403);
        $pdo->prepare('UPDATE joueurs SET heros_equipe = :h WHERE id = :id')->execute([':h' => $in['heroId'], ':id' => $me['id']]);
        out(['ok' => true]);

    case 'delete':
        $me = current($pdo) ?? out(['ok' => false, 'error' => 'Non connecté'], 401);
        $pdo->prepare('DELETE FROM joueurs WHERE id=:id')->execute([':id' => $me['id']]);
        session_destroy();
        out(['ok' => true]);

    case 'logout':
        session_destroy();
        out(['ok' => true]);

    default:
        out(['ok' => false, 'error' => 'Action inconnue'], 400);
}
ACTIVER*/
