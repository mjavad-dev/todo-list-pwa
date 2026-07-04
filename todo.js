'use strict';

let todos = [];
let currentFilter = 'all';
let deferredInstallPrompt = null;

// ─── Persistence ────────────────────────────────────────────────────────────

function loadTodos() {
    try {
        const saved = localStorage.getItem('todos');
        todos = saved ? JSON.parse(saved) : [];
    } catch {
        todos = [];
    }
    renderTodos();
}

function saveTodos() {
    localStorage.setItem('todos', JSON.stringify(todos));
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function escapeHtml(text) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return String(text ?? '').replace(/[&<>"']/g, ch => map[ch]);
}

function showToast(message) {
    const region = document.getElementById('toastRegion');
    if (!region) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    region.appendChild(toast);

    window.setTimeout(() => {
        toast.remove();
    }, 2800);
}

function updateConnectionStatus() {
    const status = document.getElementById('connectionStatus');
    if (!status) return;

    const isOnline = navigator.onLine;
    status.textContent = isOnline ? 'آنلاین' : 'آفلاین';
    status.classList.toggle('offline', !isOnline);
    document.body.classList.toggle('offline', !isOnline);
}

function initInstallPrompt() {
    const installBtn = document.getElementById('installBtn');
    if (!installBtn) return;

    window.addEventListener('beforeinstallprompt', event => {
        event.preventDefault();
        deferredInstallPrompt = event;
        installBtn.hidden = false;
        showToast('اپلیکیشن آماده نصب است.');
    });

    installBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;

        deferredInstallPrompt.prompt();
        const result = await deferredInstallPrompt.userChoice;
        installBtn.hidden = true;

        if (result.outcome === 'accepted') {
            showToast('نصب اپلیکیشن تایید شد.');
        } else {
            showToast('نصب اپلیکیشن لغو شد.');
        }

        deferredInstallPrompt = null;
    });

    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        installBtn.hidden = true;
        showToast('اپلیکیشن با موفقیت نصب شد.');
    });
}

function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;

    window.addEventListener('load', async () => {
        try {
            await navigator.serviceWorker.register('./sw.js', { scope: './' });
        } catch (error) {
            console.error('Service worker registration failed:', error);
        }
    });
}

// ─── CRUD ────────────────────────────────────────────────────────────────────

function addTodo() {
    const input = document.getElementById('todoInput');
    const text = input.value.trim();
    if (!text) {
        input.focus();
        return;
    }

    todos.unshift({
        id: generateId(),
        text,
        completed: false,
        createdAt: new Date().toLocaleDateString('fa-IR')
    });

    saveTodos();
    renderTodos();
    input.value = '';
    input.focus();
}

function toggleTodo(id) {
    const todo = todos.find(t => t.id === id);
    if (todo) {
        todo.completed = !todo.completed;
        saveTodos();
        renderTodos();
    }
}

function deleteTodo(id) {
    todos = todos.filter(t => t.id !== id);
    saveTodos();
    renderTodos();
}

function editTodo(id) {
    const li = document.querySelector(`[data-id="${id}"]`);
    if (!li) return;

    const todo = todos.find(t => t.id === id);
    if (!todo) return;

    const content = li.querySelector('.todo-content');
    const editBtn = li.querySelector('.edit-btn');

    // Build inline edit input
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'edit-input';
    input.value = todo.text;

    content.replaceWith(input);
    input.focus();
    input.select();

    // Change edit button to save
    editBtn.textContent = '💾';
    editBtn.title = 'ذخیره';

    function saveEdit() {
        const newText = input.value.trim();
        if (newText) todo.text = newText;
        saveTodos();
        renderTodos();
    }

    editBtn.onclick = saveEdit;

    input.addEventListener('keydown', e => {
        if (e.key === 'Enter') saveEdit();
        if (e.key === 'Escape') renderTodos(); // cancel
    });

    input.addEventListener('blur', () => {
        // Small delay so click on save button fires first
        setTimeout(() => {
            const activeInput = li.querySelector('.edit-input');
            if (activeInput) saveEdit();
        }, 150);
    });
}

function clearCompleted() {
    todos = todos.filter(t => !t.completed);
    saveTodos();
    renderTodos();
}

// ─── Filter ───────────────────────────────────────────────────────────────────

function setFilter(filter, btn) {
    currentFilter = filter;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderTodos();
}

// ─── Render ───────────────────────────────────────────────────────────────────

function getFiltered() {
    if (currentFilter === 'active')    return todos.filter(t => !t.completed);
    if (currentFilter === 'completed') return todos.filter(t =>  t.completed);
    return todos;
}

function renderTodos() {
    const list = document.getElementById('todoList');
    const filtered = getFiltered();

    list.innerHTML = filtered.map(t => `
        <li class="todo-item ${t.completed ? 'completed' : ''}" data-id="${t.id}">
            <input type="checkbox" ${t.completed ? 'checked' : ''}
                   onchange="toggleTodo('${t.id}')">
            <div class="todo-content">
                <span class="todo-text">${escapeHtml(t.text)}</span>
                <span class="todo-meta">ثبت شده در ${escapeHtml(t.createdAt || 'امروز')}</span>
            </div>
            <div class="action-btns">
                <button class="edit-btn" type="button" onclick="editTodo('${t.id}')" title="ویرایش">✏️</button>
                <button class="delete-btn" type="button" onclick="deleteTodo('${t.id}')" title="حذف">🗑️</button>
            </div>
        </li>
    `).join('');

    updateStats();
}

function updateStats() {
    const total     = todos.length;
    const completed = todos.filter(t => t.completed).length;
    const active    = total - completed;

    const statsDiv = document.getElementById('stats');

    if (total === 0) {
        statsDiv.innerHTML = '';
        return;
    }

    statsDiv.innerHTML = `
        <span>کل: <strong>${total}</strong></span>
        <span>باقیمانده: <strong>${active}</strong></span>
        <span>انجام‌شده: <strong>${completed}</strong></span>
        ${completed > 0
            ? `<button class="clear-btn" onclick="clearCompleted()">پاک کردن انجام‌شده‌ها</button>`
            : ''}
    `;
}

// ─── Init ─────────────────────────────────────────────────────────────────────

document.getElementById('todoInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') addTodo();
});

window.addEventListener('online', () => {
    updateConnectionStatus();
    showToast('اتصال اینترنت برقرار شد.');
});

window.addEventListener('offline', () => {
    updateConnectionStatus();
    showToast('حالت آفلاین فعال است. داده ها همچنان محلی ذخیره می شوند.');
});

updateConnectionStatus();
registerServiceWorker();
initInstallPrompt();
loadTodos();
