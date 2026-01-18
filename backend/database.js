const sqlite3 = require('sqlite3').verbose();
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');

// 1. Połączenie z plikiem bazy (stworzy go, jeśli nie istnieje)
const DBSOURCE = "todo.db";

const db = new sqlite3.Database(DBSOURCE, (err) => {
    if (err) {
        console.error(err.message);
        throw err;
    } else {
        console.log('Połączono z bazą danych SQLite.');

        // 2. Włączenie kluczy obcych (foreign keys)
        db.run('PRAGMA foreign_keys = ON');

        // 3. Tabela Users
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE,
            password_hash TEXT,
            role TEXT DEFAULT 'user',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`, (err) => {
            if (err) {
                // Tabela już istnieje
            } else {
                console.log('Tabela "users" gotowa.');
                // Opcjonalnie: Dodaj admina na start (hasło: admin123)
                const adminId = uuidv4();
                const adminPass = bcrypt.hashSync('admin123', 8);
                const insert = 'INSERT OR IGNORE INTO users (id, email, password_hash, role) VALUES (?,?,?,?)';
                db.run(insert, [adminId, "admin@test.com", adminPass, "admin"]);
            }
        });

        // 4. Tabela Tasks
        db.run(`CREATE TABLE IF NOT EXISTS tasks (
            id TEXT PRIMARY KEY,
            title TEXT,
            completed INTEGER DEFAULT 0,
            user_id TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )`, (err) => {
            if (err) {
                // Tabela już istnieje
            } else {
                console.log('Tabela "tasks" gotowa.');
            }
        });
    }
});

module.exports = db;