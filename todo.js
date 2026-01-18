const API_URL = 'http://localhost:3000';
let authToken = localStorage.getItem('token'); // Pobierz token, jeśli jest zapisany
let currentUser = null;
let currentFilter = 'all';

// --- 1. Obsługa Autoryzacji (Auth Service) ---

const authService = {
    async login(email, password) {
        try {
            const response = await fetch(`${API_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            
            const data = await response.json();
            if (!response.ok) throw new Error(data.error);

            // SUKCES: Zapisz token i przełącz widok
            authToken = data.token;
            localStorage.setItem('token', authToken); // Zapamiętaj mnie
            localStorage.setItem('userEmail', data.user.email);
            showAppView(data.user.email);
            
        } catch (err) {
            document.getElementById('auth-error').innerText = "Błąd: " + err.message;
        }
    },

    async register(email, password) {
        try {
            const response = await fetch(`${API_URL}/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error);

            alert("Konto założone! Możesz się teraz zalogować.");
            
        } catch (err) {
            document.getElementById('auth-error').innerText = "Błąd: " + err.message;
        }
    }
};

// --- 2. Obsługa Zadań (Todo Service - API) ---

const todoService = {
    // Helper do nagłówków (zawsze dodaje token)
    getHeaders() {
        return {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}` // KLUCZ DO SUKCESU
        };
    },

    async fetchTasks() {
        try {
            const res = await fetch(`${API_URL}/tasks`, { headers: this.getHeaders() });
            if (res.status === 401 || res.status === 403) return logout(); // Token wygasł
            return await res.json();
        } catch (err) {
            console.error("Błąd pobierania:", err);
            return [];
        }
    },

    async addTask(title) {
        await fetch(`${API_URL}/tasks`, {
            method: 'POST',
            headers: this.getHeaders(),
            body: JSON.stringify({ title })
        });
    },

    async toggleTask(id, currentStatus) {
        await fetch(`${API_URL}/tasks/${id}`, {
            method: 'PATCH',
            headers: this.getHeaders(),
            body: JSON.stringify({ completed: !currentStatus })
        });
    },

    async deleteTask(id) {
        await fetch(`${API_URL}/tasks/${id}`, {
            method: 'DELETE',
            headers: this.getHeaders()
        });
    }
};

// --- 3. Zarządzanie Widokiem (UI) ---

const authView = document.getElementById('auth-view');
const appView = document.getElementById('app-view');
const listElement = document.getElementById('todo-list');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');

function showAppView(email) {
    authView.style.display = 'none';
    appView.style.display = 'block';
    document.getElementById('user-display').innerText = `Zalogowano jako: ${email}`;
    refreshTasks(); // Pobierz zadania z serwera
}

function logout() {
    authToken = null;
    localStorage.removeItem('token');
    localStorage.removeItem('userEmail');
    authView.style.display = 'block';
    appView.style.display = 'none';
    emailInput.value = '';
    passwordInput.value = '';
}

// Sprawdź na starcie, czy użytkownik jest już zalogowany
if (authToken) {
    showAppView(localStorage.getItem('userEmail') || 'Użytkownik');
}

// --- 4. Renderowanie i Filtry (bez zmian logicznych) ---

async function refreshTasks() {
    const todos = await todoService.fetchTasks();
    render(todos);
}

function render(todos) {
    listElement.innerHTML = '';
    
    const filteredTodos = todos.filter(task => {
        if (currentFilter === 'active') return !task.completed;
        if (currentFilter === 'completed') return task.completed;
        return true;
    });

    filteredTodos.forEach(task => {
        const li = document.createElement('li');
        if (task.completed) li.classList.add('completed');
        
        const checkIcon = task.completed ? '↺' : '✓';
        
        li.innerHTML = `
            <span>${task.title}</span> <div class="actions">
                <button class="check-btn" onclick="toggleTask('${task.id}', ${task.completed})">${checkIcon}</button>
                <button class="delete-btn" onclick="removeTask('${task.id}')">🗑️</button>
            </div>
        `;
        listElement.appendChild(li);
    });
}

// --- Event Listeners ---

// Logowanie
document.getElementById('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    await authService.login(emailInput.value, passwordInput.value);
});

// Rejestracja
document.getElementById('register-btn').addEventListener('click', async () => {
    if(!emailInput.value || !passwordInput.value) {
        alert("Wpisz email i hasło, aby utworzyć konto.");
        return;
    }
    await authService.register(emailInput.value, passwordInput.value);
});

// Dodawanie zadania
document.getElementById('add-btn').addEventListener('click', async () => {
    const input = document.getElementById('task-input');
    if (!input.value) return;
    await todoService.addTask(input.value);
    input.value = '';
    refreshTasks();
});

// Filtry i akcje (Globalne)
window.setFilter = (filter) => {
    currentFilter = filter;
    document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`button[onclick="setFilter('${filter}')"]`).classList.add('active');
    refreshTasks();
};

window.toggleTask = async (id, status) => {
    await todoService.toggleTask(id, status);
    refreshTasks();
};

window.removeTask = async (id) => {
    await todoService.deleteTask(id);
    refreshTasks();
};

// Globalny logout dostępny w HTML
window.logout = logout;