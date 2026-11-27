-- Table des joueurs (version MySQL du profil, DÉSACTIVÉE par défaut).
-- À importer dans phpMyAdmin (XAMPP) uniquement si tu passes du localStorage à MySQL.
CREATE DATABASE IF NOT EXISTS bomber_game CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE bomber_game;

CREATE TABLE IF NOT EXISTS joueurs (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  -- Identité
  pseudo          VARCHAR(15)  NOT NULL UNIQUE,
  email           VARCHAR(120) NOT NULL UNIQUE,
  mot_de_passe    VARCHAR(255) NULL,                 -- hash password_hash() si tu ajoutes un vrai login
  heros_equipe    VARCHAR(24)  NOT NULL DEFAULT 'recruit',  -- héros incarné (clé étrangère logique vers heros.id)
  pieces          INT UNSIGNED NOT NULL DEFAULT 0,          -- monnaie VIRTUELLE gagnée en jouant (aucun argent réel)
  coffres_ouverts INT UNSIGNED NOT NULL DEFAULT 0,
  pieces_gagnees  INT UNSIGNED NOT NULL DEFAULT 0,
  pays            CHAR(2)      NULL,                 -- code ISO (FR, BE, ...)
  bio             VARCHAR(120) NOT NULL DEFAULT '',
  -- Préférences
  touches         ENUM('both','arrows','zqsd') NOT NULL DEFAULT 'both',
  son_actif       TINYINT(1)   NOT NULL DEFAULT 1,
  musique_active  TINYINT(1)   NOT NULL DEFAULT 1,
  volume          TINYINT UNSIGNED NOT NULL DEFAULT 70,   -- 0..100
  difficulte      ENUM('easy','normal','hard') NOT NULL DEFAULT 'normal',
  theme           ENUM('dark','light','neon')  NOT NULL DEFAULT 'dark',
  -- Statistiques
  meilleur_score  INT UNSIGNED NOT NULL DEFAULT 0,
  parties_jouees  INT UNSIGNED NOT NULL DEFAULT 0,
  niveau_max      INT UNSIGNED NOT NULL DEFAULT 0,
  ennemis_tues    INT UNSIGNED NOT NULL DEFAULT 0,
  -- Dates
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- Catalogue des héros (équivalent de js/heroes.js) et héros possédés
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS heros (
  id        VARCHAR(24) PRIMARY KEY,                       -- 'recruit', 'dragon', ...
  nom       VARCHAR(40) NOT NULL,
  rarete    ENUM('common','rare','epic','legendary') NOT NULL,
  bombes    TINYINT UNSIGNED NOT NULL,                     -- bombes de départ
  portee    TINYINT UNSIGNED NOT NULL,                     -- portée de départ
  vitesse   DECIMAL(3,2) NOT NULL,                         -- multiplicateur de vitesse
  pv        TINYINT UNSIGNED NOT NULL,                     -- points de vie (1 à 3)
  de_depart TINYINT(1) NOT NULL DEFAULT 0                  -- héros offert à l'inscription
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS joueur_heros (
  joueur_id  INT UNSIGNED NOT NULL,
  heros_id   VARCHAR(24) NOT NULL,
  obtenu_le  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (joueur_id, heros_id),
  FOREIGN KEY (joueur_id) REFERENCES joueurs(id) ON DELETE CASCADE,
  FOREIGN KEY (heros_id)  REFERENCES heros(id)
) ENGINE=InnoDB;

INSERT IGNORE INTO heros (id, nom, rarete, bombes, portee, vitesse, pv, de_depart) VALUES
 ('recruit', 'Recrue',          'common',    1, 2, 1.00, 1, 1),
 ('scout',   'Éclaireur',       'common',    1, 2, 1.12, 1, 0),
 ('miner',   'Mineur',          'common',    2, 2, 1.00, 1, 0),
 ('novice',  'Novice',          'common',    1, 3, 1.00, 1, 0),
 ('knight',  'Chevalier',       'rare',      2, 2, 1.05, 2, 0),
 ('pyro',    'Pyromane',        'rare',      2, 3, 1.05, 1, 0),
 ('ranger',  'Rôdeuse',         'rare',      2, 2, 1.22, 1, 0),
 ('mage',    'Mage',            'epic',      3, 3, 1.05, 2, 0),
 ('shadow',  'Lame d''ombre',   'epic',      2, 3, 1.28, 2, 0),
 ('dragon',  'Dragon',          'legendary', 3, 4, 1.15, 3, 0),
 ('king',    'Roi des Flammes', 'legendary', 4, 3, 1.20, 3, 0);
