-- À importer dans phpMyAdmin (XAMPP) pour le mode 'php'
CREATE DATABASE IF NOT EXISTS bomber_game CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE bomber_game;

CREATE TABLE IF NOT EXISTS contacts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  pseudo VARCHAR(20) NOT NULL,
  email VARCHAR(120) NOT NULL,
  message TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
