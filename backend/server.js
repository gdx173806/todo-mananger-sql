// server.js - Twój backend API w Node.js (SQLite)

const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./database'); // Importujemy Twoją bazę

const app = express();
const PORT = 3000;
const SECRET_KEY = "twoj_super_tajny_klucz_jwt"; // W prawdziwym projekcie trzymamy to w .env

// Middleware (Obsługa zapytań)
app.use(cors()); // Pozwala Twojej stronie (frontendowi) łączyć się z serwerem
app.use(bodyParser.json()); // Pozwala serwerowi czytać JSON wysyłany przez stronę

// --- FUNKCJE POMOCNICZE (MIDDLEWARE AUTORYZACJI) ---

// To jest "bramkarz". Sprawdza, czy użytkownik wysłał poprawny token.
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    // Token przychodzi jako: "Bearer f83j2f..." - bierzemy drugą część po spacji
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ error: "No token provided" });

    jwt.verify(token, SECRET_KEY, (err, user) => {
        if (err) return res.status(403).json({ error: "Invalid token" });
        req.user = user; // Zapisujemy dane użytkownika (id, role) w żądaniu
        next(); // Przepuszczamy dalej
    });
}

// --- ENDPOINTY: AUTH (Logowanie i Rejestracja) ---

// 1. Rejestracja (POST /auth/register)
app.post('/auth/register', (req, res) => {
    const { email, password } = req.body;
    
    if (!email || !password) {
        return res.status(400).json({ error: "Email and password required" });
    }

    const salt = bcrypt.genSaltSync(10);
    const hash = bcrypt.hashSync(password, salt);
    const userId = uuidv4(); // Generujemy UUID zgodnie ze specyfikacją

    const sql = 'INSERT INTO users (id, email, password_hash, role) VALUES (?,?,?,?)';
    const params = [userId, email, hash, 'user'];

    db.run(sql, params, function(err) {
        if (err) {
            return res.status(400).json({ error: "User already exists or error occurred" });
        }
        res.status(201).json({
            message: "User created",
            user: { id: userId, email, role: 'user' }
        });
    });
});

// 2. Logowanie (POST /auth/login)
app.post('/auth/login', (req, res) => {
    const { email, password } = req.body;

    const sql = 'SELECT * FROM users WHERE email = ?';
    db.get(sql, [email], (err, user) => {
        if (err) return res.status(500).json({ error: "Server error" });
        if (!user) return res.status(401).json({ error: "Invalid credentials" });

        // Sprawdzenie hasła
        const validPassword = bcrypt.compareSync(password, user.password_hash);
        if (!validPassword) return res.status(401).json({ error: "Invalid credentials" });

        // Generowanie tokena JWT (tutaj "udajemy" custom claims z Supabase)
        const token = jwt.sign(
            { id: user.id, email: user.email, user_role: user.role }, // Payload
            SECRET_KEY,
            { expiresIn: '1h' }
        );

        res.json({
            token: token,
            user: { id: user.id, email: user.email, role: user.role }
        });
    });
});

// --- ENDPOINTY: TASKS (Zadania) ---

// 3. Pobierz zadania (GET /tasks)
app.get('/tasks', authenticateToken, (req, res) => {
    let sql = 'SELECT * FROM tasks';
    let params = [];

    // RLS (Row Level Security) w kodzie JS:
    // Jeśli nie jesteś adminem, widzisz TYLKO swoje zadania.
    if (req.user.user_role !== 'admin') {
        sql += ' WHERE user_id = ?';
        params.push(req.user.id);
    }

    db.all(sql, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        // SQLite trzyma boolean jako 0/1, zamieniamy na true/false dla JSONa
        const tasks = rows.map(t => ({ ...t, completed: !!t.completed }));
        res.json(tasks);
    });
});

// 4. Utwórz zadanie (POST /tasks)
app.post('/tasks', authenticateToken, (req, res) => {
    const { title } = req.body;
    if (!title) return res.status(400).json({ error: "Title is required" });

    const taskId = uuidv4();
    const userId = req.user.id; // ID bierzemy z tokena (bezpiecznie)

    const sql = 'INSERT INTO tasks (id, title, user_id) VALUES (?,?,?)';
    db.run(sql, [taskId, title, userId], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        
        // Zwracamy utworzony obiekt
        res.status(201).json({
            id: taskId,
            title: title,
            completed: false,
            user_id: userId
        });
    });
});

// 5. Aktualizuj zadanie (PATCH /tasks/:id)
app.patch('/tasks/:id', authenticateToken, (req, res) => {
    const { completed } = req.body;
    const taskId = req.params.id;
    const userId = req.user.id;
    const isAdmin = req.user.user_role === 'admin';

    // Budujemy zapytanie zależnie od roli
    let sql = 'UPDATE tasks SET completed = ? WHERE id = ?';
    let params = [completed ? 1 : 0, taskId];

    // Jeśli to zwykły user, musi być właścicielem
    if (!isAdmin) {
        sql += ' AND user_id = ?';
        params.push(userId);
    }

    db.run(sql, params, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ error: "Task not found or access denied" });
        
        res.json({ message: "Updated", id: taskId, completed: completed });
    });
});

// 6. Usuń zadanie (DELETE /tasks/:id)
app.delete('/tasks/:id', authenticateToken, (req, res) => {
    const taskId = req.params.id;
    const userId = req.user.id;
    const isAdmin = req.user.user_role === 'admin';

    let sql = 'DELETE FROM tasks WHERE id = ?';
    let params = [taskId];

    if (!isAdmin) {
        sql += ' AND user_id = ?';
        params.push(userId);
    }

    db.run(sql, params, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ error: "Task not found or access denied" });
        
        res.status(204).send(); // 204 No Content
    });
});

// 7. (Opcjonalne) Endpoint Admina - Lista userów
app.get('/admin/users', authenticateToken, (req, res) => {
    if (req.user.user_role !== 'admin') {
        return res.status(403).json({ error: "Admin access required" });
    }

    db.all('SELECT id, email, role, created_at FROM users', [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// Start serwera
app.listen(PORT, () => {
    console.log(`Serwer działa na http://localhost:${PORT}`);
    console.log(`Endpointy gotowe: /auth/register, /auth/login, /tasks`);
});