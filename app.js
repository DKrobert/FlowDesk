
const STORAGE_KEYS = {
    transactions: "flowdesk_transactions",
    tasks: "flowdesk_tasks",
    budget: "flowdesk_budget"
};

let transactions = loadData(STORAGE_KEYS.transactions, []);
let tasks = loadData(STORAGE_KEYS.tasks, []);
let budget = loadData(STORAGE_KEYS.budget, 0);

function loadData(key, fallback) {
    try {
        const stored = localStorage.getItem(key);
        return stored === null ? fallback : JSON.parse(stored);
    } catch {
        return fallback;
    }
}

function saveData() {
    localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(transactions));
    localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(tasks));
    localStorage.setItem(STORAGE_KEYS.budget, JSON.stringify(budget));
}

function money(amount) {
    return new Intl.NumberFormat("en-KE", {
        style: "currency",
        currency: "KES",
        minimumFractionDigits: 2
    }).format(Number(amount) || 0);
}

function todayString() {
    const date = new Date();
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function formatDate(value) {
    if (!value) return "No due date";

    return new Date(value + "T00:00:00").toLocaleDateString("en-KE", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });
}

function currentMonthTransactions() {
    const month = todayString().slice(0, 7);
    return transactions.filter(item => item.date && item.date.slice(0, 7) === month);
}

function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2500);
}

// NAVIGATION

const pageDetails = {
    dashboard: ["Dashboard", "Your personal overview at a glance."],
    finance: ["Finance", "Track your income, expenses and monthly budget."],
    tasks: ["Tasks", "Organize your work and stay productive."]
};

function navigate(view) {
    document.querySelectorAll(".view").forEach(section => {
        section.classList.remove("active");
    });

    document.querySelectorAll(".nav-link").forEach(button => {
        button.classList.toggle("active", button.dataset.view === view);
    });

    document.getElementById(`${view}-view`).classList.add("active");

    document.getElementById("page-title").textContent = pageDetails[view][0];
    document.getElementById("page-subtitle").textContent = pageDetails[view][1];

    window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll(".nav-link").forEach(button => {
    button.addEventListener("click", () => navigate(button.dataset.view));
});

document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => navigate(button.dataset.go));
});

document.getElementById("quick-add-btn").addEventListener("click", () => {
    navigate("finance");
    document.getElementById("transaction-description").focus();
});

// FINANCE CALCULATIONS

function calculateFinance(items = transactions) {
    const income = items
        .filter(item => item.type === "income")
        .reduce((sum, item) => sum + Number(item.amount), 0);

    const expenses = items
        .filter(item => item.type === "expense")
        .reduce((sum, item) => sum + Number(item.amount), 0);

    return {
        income,
        expenses,
        balance: income - expenses
    };
}

// ADD TRANSACTION

document.getElementById("transaction-date").value = todayString();

document.getElementById("transaction-form").addEventListener("submit", event => {
    event.preventDefault();

    const type = document.querySelector('input[name="type"]:checked').value;
    const description = document.getElementById("transaction-description").value.trim();
    const amount = Number(document.getElementById("transaction-amount").value);
    const category = document.getElementById("transaction-category").value;
    const date = document.getElementById("transaction-date").value;

    if (!description || !Number.isFinite(amount) || amount <= 0 || !date) {
        showToast("Please enter valid transaction details.");
        return;
    }

    transactions.unshift({
        id: crypto.randomUUID(),
        type,
        description,
        amount,
        category,
        date,
        createdAt: new Date().toISOString()
    });

    saveData();
    event.target.reset();
    document.getElementById("transaction-date").value = todayString();

    renderAll();
    showToast("Transaction saved successfully.");
});

// DELETE TRANSACTION

document.getElementById("transaction-list").addEventListener("click", event => {
    const button = event.target.closest("[data-delete-transaction]");
    if (!button) return;

    const id = button.dataset.deleteTransaction;

    if (!confirm("Delete this transaction?")) return;

    transactions = transactions.filter(item => item.id !== id);
    saveData();
    renderAll();
    showToast("Transaction deleted.");
});

// TRANSACTION SEARCH

document.getElementById("transaction-search").addEventListener("input", renderTransactions);

// BUDGET

document.getElementById("budget-amount").value = budget || "";

document.getElementById("save-budget").addEventListener("click", () => {
    const value = Number(document.getElementById("budget-amount").value);

    if (!Number.isFinite(value) || value < 0) {
        showToast("Enter a valid budget amount.");
        return;
    }

    budget = value;
    saveData();
    renderFinance();
    showToast("Budget saved.");
});

function renderBudget() {
    const spent = currentMonthTransactions()
        .filter(item => item.type === "expense")
        .reduce((sum, item) => sum + Number(item.amount), 0);

    const remaining = budget - spent;
    const percentage = budget > 0 ? Math.min((spent / budget) * 100, 100) : 0;

    document.getElementById("budget-spent").textContent = money(spent);
    document.getElementById("budget-remaining").textContent = money(remaining);
    document.getElementById("budget-progress").style.width = `${percentage}%`;

    const message = document.getElementById("budget-message");

    if (budget <= 0) {
        message.textContent = "Set a budget to start tracking your spending.";
    } else if (spent > budget) {
        message.textContent = `You have exceeded your budget by ${money(spent - budget)}.`;
    } else {
        message.textContent = `${percentage.toFixed(1)}% of your monthly budget used.`;
    }

    document.getElementById("budget-remaining").classList.toggle("negative", remaining < 0);
}

// RENDER TRANSACTIONS

function renderTransactions() {
    const search = document.getElementById("transaction-search").value.toLowerCase();

    const filtered = transactions.filter(item => {
        return (
            item.description.toLowerCase().includes(search) ||
            item.category.toLowerCase().includes(search) ||
            item.type.toLowerCase().includes(search)
        );
    });

    const list = document.getElementById("transaction-list");

    if (!filtered.length) {
        list.innerHTML = `<tr><td colspan="6"><div class="empty-state">No transactions found.</div></td></tr>`;
        return;
    }

    list.innerHTML = filtered.map(item => `
        <tr>
            <td>${escapeHTML(item.description)}</td>
            <td>${escapeHTML(item.category)}</td>
            <td>${formatDate(item.date)}</td>
            <td>
                <span class="pill ${item.type === "income" ? "income-pill" : "expense-pill"}">
                    ${item.type}
                </span>
            </td>
            <td class="${item.type === "income" ? "positive" : "negative"}">
                ${item.type === "income" ? "+" : "-"}${money(item.amount)}
            </td>
            <td>
                <button class="delete-btn" data-delete-transaction="${item.id}">Delete</button>
            </td>
        </tr>
    `).join("");
}

function renderFinance() {
    const totals = calculateFinance();
    const monthly = calculateFinance(currentMonthTransactions());

    document.getElementById("finance-balance").textContent = money(totals.balance);
    document.getElementById("finance-income").textContent = money(totals.income);
    document.getElementById("finance-expenses").textContent = money(totals.expenses);

    document.getElementById("budget-amount").value = budget || "";
    renderBudget();
    renderTransactions();
}

// TASKS

document.getElementById("task-form").addEventListener("submit", event => {
    event.preventDefault();

    const title = document.getElementById("task-title").value.trim();
    const notes = document.getElementById("task-notes").value.trim();
    const dueDate = document.getElementById("task-date").value;
    const priority = document.getElementById("task-priority").value;
    const project = document.getElementById("task-project").value;

    if (!title) {
        showToast("Please enter a task title.");
        return;
    }

    tasks.unshift({
        id: crypto.randomUUID(),
        title,
        notes,
        dueDate,
        priority,
        project,
        completed: false,
        createdAt: new Date().toISOString()
    });

    saveData();
    event.target.reset();

    renderAll();
    showToast("Task created successfully.");
});

// TASK FILTERS AND SEARCH

document.getElementById("task-filter").addEventListener("change", renderTasks);
document.getElementById("task-search").addEventListener("input", renderTasks);

// TASK ACTIONS

document.getElementById("task-list").addEventListener("click", event => {
    const checkbox = event.target.closest("[data-toggle-task]");
    const deleteButton = event.target.closest("[data-delete-task]");

    if (checkbox) {
        const task = tasks.find(item => item.id === checkbox.dataset.toggleTask);

        if (task) {
            task.completed = checkbox.checked;
            saveData();
            renderAll();
            showToast(task.completed ? "Task completed." : "Task marked as pending.");
        }
    }

    if (deleteButton) {
        const id = deleteButton.dataset.deleteTask;

        if (!confirm("Delete this task?")) return;

        tasks = tasks.filter(item => item.id !== id);
        saveData();
        renderAll();
        showToast("Task deleted.");
    }
});

function isOverdue(task) {
    return !task.completed && task.dueDate && task.dueDate < todayString();
}

function renderTasks() {
    const filter = document.getElementById("task-filter").value;
    const search = document.getElementById("task-search").value.toLowerCase();

    let filtered = tasks.filter(task => {
        const matchesSearch =
            task.title.toLowerCase().includes(search) ||
            task.project.toLowerCase().includes(search) ||
            task.notes.toLowerCase().includes(search);

        if (!matchesSearch) return false;

        if (filter === "pending") return !task.completed;
        if (filter === "completed") return task.completed;
        if (filter === "today") return !task.completed && task.dueDate === todayString();
        if (filter === "overdue") return isOverdue(task);

        return true;
    });

    filtered.sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;

        const dateA = a.dueDate || "9999-12-31";
        const dateB = b.dueDate || "9999-12-31";

        return dateA.localeCompare(dateB);
    });

    const list = document.getElementById("task-list");

    if (!filtered.length) {
        list.innerHTML = `<div class="empty-state">No tasks found. Add a task to get started.</div>`;
        return;
    }

    list.innerHTML = filtered.map(task => `
        <div class="task-item ${task.completed ? "done" : ""}">
            <input
                class="task-check"
                type="checkbox"
                data-toggle-task="${task.id}"
                ${task.completed ? "checked" : ""}
                aria-label="Mark ${escapeHTML(task.title)} as complete"
            >

            <div class="task-info">
                <strong>${escapeHTML(task.title)}</strong>
                ${task.notes ? `<p>${escapeHTML(task.notes)}</p>` : ""}
                <div class="task-meta">
                    <span class="priority ${task.priority}">${task.priority} priority</span>
                    <span class="priority">${escapeHTML(task.project)}</span>
                    <span class="task-date">${formatDate(task.dueDate)}</span>
                    ${isOverdue(task) ? `<span class="priority High">Overdue</span>` : ""}
                </div>
            </div>

            <div class="task-actions">
                <button class="task-delete" data-delete-task="${task.id}" aria-label="Delete task">×</button>
            </div>
        </div>
    `).join("");
}

function renderTaskStats() {
    const completed = tasks.filter(task => task.completed).length;
    const pending = tasks.length - completed;
    const overdue = tasks.filter(isOverdue).length;

    document.getElementById("task-total").textContent = tasks.length;
    document.getElementById("task-completed").textContent = completed;
    document.getElementById("task-pending").textContent = pending;
    document.getElementById("task-overdue").textContent = overdue;
}

// DASHBOARD

function renderDashboard() {
    const totals = calculateFinance();
    const monthly = calculateFinance(currentMonthTransactions());

    document.getElementById("dash-balance").textContent = money(totals.balance);
    document.getElementById("dash-income").textContent = money(monthly.income);
    document.getElementById("dash-expenses").textContent = money(monthly.expenses);

    const completed = tasks.filter(task => task.completed).length;
    const pending = tasks.length - completed;
    const percentage = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;

    document.getElementById("dash-pending").textContent = pending;
    document.getElementById("completed-count").textContent = completed;
    document.getElementById("pending-count").textContent = pending;
    document.getElementById("progress-percent").textContent = `${percentage}%`;

    document.getElementById("progress-circle").style.background =
        `conic-gradient(var(--primary) ${percentage * 3.6}deg, #ececf5 ${percentage * 3.6}deg)`;

    renderSpendingChart();
    renderRecentTransactions();
    renderUpcomingTasks();
}

function renderSpendingChart() {
    const chart = document.getElementById("spending-chart");
    const months = [];

    for (let i = 5; i >= 0; i--) {
        const date = new Date();
        date.setDate(1);
        date.setMonth(date.getMonth() - i);

        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

        months.push({
            key,
            label: date.toLocaleDateString("en-KE", { month: "short" })
        });
    }

    const values = months.map(month => {
        return transactions
            .filter(item => item.type === "expense" && item.date.startsWith(month.key))
            .reduce((sum, item) => sum + Number(item.amount), 0);
    });

    const maximum = Math.max(...values, 1);

    chart.innerHTML = months.map((month, index) => {
        const height = Math.max((values[index] / maximum) * 100, 2);

        return `
            <div class="chart-column" title="${money(values[index])}">
                <div class="chart-bar" style="height:${height}%"></div>
                <small>${month.label}</small>
            </div>
        `;
    }).join("");
}

function renderRecentTransactions() {
    const container = document.getElementById("recent-transactions");
    const recent = [...transactions]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 5);

    if (!recent.length) {
        container.innerHTML = `<div class="empty-state">No transactions recorded yet.</div>`;
        return;
    }

    container.innerHTML = recent.map(item => `
        <div class="activity-item">
            <div class="activity-main">
                <strong>${escapeHTML(item.description)}</strong>
                <small>${escapeHTML(item.category)} · ${formatDate(item.date)}</small>
            </div>
            <strong class="${item.type === "income" ? "positive" : "negative"}">
                ${item.type === "income" ? "+" : "-"}${money(item.amount)}
            </strong>
        </div>
    `).join("");
}

function renderUpcomingTasks() {
    const container = document.getElementById("upcoming-tasks");

    const upcoming = tasks
        .filter(task => !task.completed)
        .sort((a, b) => {
            return (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31");
        })
        .slice(0, 5);

    if (!upcoming.length) {
        container.innerHTML = `<div class="empty-state">No pending tasks. You're all caught up!</div>`;
        return;
    }

    container.innerHTML = upcoming.map(task => `
        <div class="activity-item">
            <div class="activity-main">
                <strong>${escapeHTML(task.title)}</strong>
                <small>${escapeHTML(task.project)} · ${formatDate(task.dueDate)}</small>
            </div>
            <span class="priority ${task.priority}">${task.priority}</span>
        </div>
    `).join("");
}

// SECURITY: ESCAPE USER-ENTERED TEXT

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

// UPDATE ALL MODULES

function renderAll() {
    renderDashboard();
    renderFinance();
    renderTasks();
    renderTaskStats();
}

// INITIALIZE APPLICATION

document.getElementById("current-date").textContent =
    new Date().toLocaleDateString("en-KE", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric"
    });

renderAll();
