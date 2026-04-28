/**
 * NeoBank — script.js
 * Modern Bank Account Management System
 * All functionality: auth, navigation, transactions, validation
 */

'use strict';

/* ============================================================
   STATE — Application Data
   ============================================================ */
let state = {
    /** Currently logged-in user object (null if logged out) */
    user: null,

    /** Registered accounts: { username -> { name, email, username, password, accountNo, balance } } */
    accounts: {},

    /** Current user balance */
    balance: 0,

    /** Cumulative totals */
    totalDeposits: 0,
    totalWithdrawals: 0,

    /**
     * Transaction history array
     * Each entry: { id, type, amount, description, balanceAfter, timestamp }
     */
    transactions: [],

    /** Active navigation page in the app */
    currentPage: 'dashboard',
};

/* ============================================================
   UTILITY HELPERS
   ============================================================ */

/**
 * Format a number as Indian Rupees currency string
 * @param {number} amount
 * @returns {string}  e.g. "₹1,25,000.00"
 */
function formatCurrency(amount) {
    return '₹' + Number(amount).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

/**
 * Generate a random 12-digit account number
 * @returns {string}
 */
function generateAccountNumber() {
    let num = '';
    for (let i = 0; i < 12; i++) {
        num += Math.floor(Math.random() * 10);
    }
    return num;
}

/**
 * Format a Date object to a human-readable string
 * @param {Date} date
 * @returns {string}
 */
function formatDate(date) {
    return date.toLocaleString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
    });
}

/**
 * Get initials from a full name (first letter, uppercase)
 * @param {string} name
 * @returns {string}
 */
function getInitial(name) {
    return (name || '?').charAt(0).toUpperCase();
}

/* ============================================================
   TOAST NOTIFICATIONS
   ============================================================ */
let toastTimer = null;

/**
 * Show a toast notification
 * @param {string} message   Text to display
 * @param {'success'|'error'|'info'} type
 */
function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    // Icon map
    const icons = {
        success: '<i class="fa-solid fa-circle-check"></i>',
        error: '<i class="fa-solid fa-circle-xmark"></i>',
        info: '<i class="fa-solid fa-circle-info"></i>',
    };

    toast.innerHTML = (icons[type] || icons.info) + message;
    toast.className = `toast toast-${type} show`;

    // Auto-hide after 3 s
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

/* ============================================================
   VALIDATION HELPERS
   ============================================================ */

/**
 * Display or clear an inline field error
 * @param {string} errorId  ID of the <span> element
 * @param {string} message  Error text (empty string = clear)
 */
function setError(errorId, message) {
    const el = document.getElementById(errorId);
    if (el) el.textContent = message;
}

/** Clear all field errors for a given list of error-span IDs */
function clearErrors(ids) {
    ids.forEach(id => setError(id, ''));
}

/** Validate that a string is not empty */
function isRequired(value) {
    return value.trim() !== '';
}

/** Validate email format */
function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** Validate that a numeric value is positive */
function isPositiveNumber(value) {
    const num = parseFloat(value);
    return !isNaN(num) && num > 0;
}

/* ============================================================
   PAGE / VIEW ROUTING
   ============================================================ */

/**
 * Show one of the top-level pages: 'login' | 'register' | 'app'
 * @param {'login'|'register'|'app'} pageName
 */
function showPage(pageName) {
    document.getElementById('page-login').classList.remove('active');
    document.getElementById('page-register').classList.remove('active');
    document.getElementById('app').classList.add('hidden');

    if (pageName === 'login') {
        document.getElementById('page-login').classList.add('active');
    } else if (pageName === 'register') {
        document.getElementById('page-register').classList.add('active');
    } else if (pageName === 'app') {
        document.getElementById('app').classList.remove('hidden');
    }
}

/**
 * Navigate inside the logged-in app to a named section
 * @param {'dashboard'|'account'|'transactions'} page
 */
function navigateTo(page) {
    state.currentPage = page;

    // Page titles
    const titles = {
        dashboard: 'Dashboard',
        account: 'Account Details',
        transactions: 'Transactions',
    };

    // Update top bar title
    document.getElementById('topbar-title').textContent = titles[page] || page;

    // Show / hide app pages
    document.querySelectorAll('.app-page').forEach(el => el.classList.remove('active'));
    const target = document.getElementById(`app-${page}`);
    if (target) target.classList.add('active');

    // Update sidebar nav active state
    document.querySelectorAll('.nav-item').forEach(el => {
        el.classList.toggle('active', el.dataset.page === page);
    });

    // Refresh page-specific data
    if (page === 'dashboard') refreshDashboard();
    if (page === 'account') refreshAccount();
    if (page === 'transactions') refreshTransactionPreviews();

    // Close mobile sidebar
    closeSidebar();
}

/* ============================================================
   SIDEBAR TOGGLE (Mobile)
   ============================================================ */
function openSidebar() {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebar-overlay').classList.add('active');
}
function closeSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-overlay').classList.remove('active');
}

/* ============================================================
   AUTH — LOGIN
   ============================================================ */
function handleLogin(e) {
    e.preventDefault();

    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;

    // Clear previous errors
    clearErrors(['err-username', 'err-password']);
    let valid = true;

    // Validate username
    if (!isRequired(username)) {
        setError('err-username', 'Username is required.');
        valid = false;
    }

    // Validate password
    if (!isRequired(password)) {
        setError('err-password', 'Password is required.');
        valid = false;
    }

    if (!valid) return;

    // Check if account exists; if not, create a demo one automatically
    if (!state.accounts[username]) {
        // Auto-create demo account for quick demo access
        state.accounts[username] = {
            name: username.charAt(0).toUpperCase() + username.slice(1),
            email: `${username}@neobank.com`,
            username,
            password,
            accountNo: generateAccountNumber(),
            balance: 50000, // starter demo balance
        };
    }

    const account = state.accounts[username];

    // Password check
    if (account.password !== password) {
        setError('err-password', 'Incorrect password. Please try again.');
        return;
    }

    // ✅ Login successful
    state.user = account;
    state.balance = account.balance;
    state.transactions = account.transactions || [];
    state.totalDeposits = account.totalDeposits || 0;
    state.totalWithdrawals = account.totalWithdrawals || 0;

    // Update UI with user info
    const initial = getInitial(account.name);
    document.getElementById('user-avatar').textContent = initial;
    document.getElementById('user-name-short').textContent = account.name.split(' ')[0];
    document.getElementById('acc-avatar').textContent = initial;
    document.getElementById('welcome-name').textContent = account.name;

    showPage('app');
    navigateTo('dashboard');
    showToast(`Welcome back, ${account.name.split(' ')[0]}! 👋`, 'success');
}

/* ============================================================
   AUTH — REGISTER
   ============================================================ */
function handleRegister(e) {
    e.preventDefault();

    const name = document.getElementById('reg-name').value;
    const email = document.getElementById('reg-email').value;
    const username = document.getElementById('reg-username').value;
    const password = document.getElementById('reg-password').value;

    clearErrors(['err-reg-name', 'err-reg-email', 'err-reg-username', 'err-reg-password']);
    let valid = true;

    if (!isRequired(name)) {
        setError('err-reg-name', 'Full name is required.');
        valid = false;
    }
    if (!isRequired(email) || !isValidEmail(email)) {
        setError('err-reg-email', 'Enter a valid email address.');
        valid = false;
    }
    if (!isRequired(username) || username.trim().length < 3) {
        setError('err-reg-username', 'Username must be at least 3 characters.');
        valid = false;
    }
    if (password.length < 6) {
        setError('err-reg-password', 'Password must be at least 6 characters.');
        valid = false;
    }

    if (!valid) return;

    // Check for duplicate username
    if (state.accounts[username.trim()]) {
        setError('err-reg-username', 'Username already exists. Please choose another.');
        return;
    }

    // Create account
    state.accounts[username.trim()] = {
        name: name.trim(),
        email: email.trim(),
        username: username.trim(),
        password,
        accountNo: generateAccountNumber(),
        balance: 0,
        transactions: [],
        totalDeposits: 0,
        totalWithdrawals: 0,
    };

    showToast('Account created! You can now sign in.', 'success');
    showPage('login');

    // Pre-fill login username
    document.getElementById('login-username').value = username.trim();
    document.getElementById('login-password').value = '';
}

/* ============================================================
   LOGOUT
   ============================================================ */
function handleLogout() {
    // Persist data back to account store
    if (state.user) {
        state.accounts[state.user.username].balance = state.balance;
        state.accounts[state.user.username].transactions = state.transactions;
        state.accounts[state.user.username].totalDeposits = state.totalDeposits;
        state.accounts[state.user.username].totalWithdrawals = state.totalWithdrawals;
    }

    // Reset state
    state.user = null;
    state.balance = 0;
    state.transactions = [];
    state.totalDeposits = 0;
    state.totalWithdrawals = 0;
    state.currentPage = 'dashboard';

    showPage('login');
    // Clear login form
    document.getElementById('login-form').reset();
    showToast('You have been logged out.', 'info');
}

/* ============================================================
   TRANSACTIONS — Core Logic
   ============================================================ */

/**
 * Add a transaction to history and update balance/totals
 * @param {'deposit'|'withdraw'|'transfer'} type
 * @param {number} amount
 * @param {string} description
 */
function addTransaction(type, amount, description) {
    const id = `TXN${Date.now()}`;
    const balanceAfter = state.balance;

    const txn = {
        id,
        type,
        amount,
        description: description || (type.charAt(0).toUpperCase() + type.slice(1)),
        balanceAfter,
        timestamp: new Date(),
    };

    // Prepend (newest first)
    state.transactions.unshift(txn);
}

/* ---- DEPOSIT ---- */
function handleDeposit(e) {
    e.preventDefault();

    const amountVal = document.getElementById('dep-amount').value;
    const desc = document.getElementById('dep-desc').value.trim();

    clearErrors(['err-dep-amount']);

    if (!isPositiveNumber(amountVal)) {
        setError('err-dep-amount', 'Please enter a valid positive amount.');
        return;
    }

    const amount = parseFloat(amountVal);
    state.balance += amount;
    state.totalDeposits += amount;

    addTransaction('deposit', amount, desc || 'Deposit');
    refreshAfterTransaction();

    showToast(`₹${amount.toLocaleString('en-IN')} deposited successfully!`, 'success');
    document.getElementById('deposit-form').reset();
    deselectAllChips();
    refreshTransactionPreviews();
}

/* ---- WITHDRAW ---- */
function handleWithdraw(e) {
    e.preventDefault();

    const amountVal = document.getElementById('wd-amount').value;
    const desc = document.getElementById('wd-desc').value.trim();

    clearErrors(['err-wd-amount']);

    if (!isPositiveNumber(amountVal)) {
        setError('err-wd-amount', 'Please enter a valid positive amount.');
        return;
    }

    const amount = parseFloat(amountVal);

    if (amount > state.balance) {
        setError('err-wd-amount', 'Insufficient balance for this withdrawal.');
        showToast('Insufficient balance!', 'error');
        return;
    }

    state.balance -= amount;
    state.totalWithdrawals += amount;

    addTransaction('withdraw', amount, desc || 'Withdrawal');
    refreshAfterTransaction();

    showToast(`₹${amount.toLocaleString('en-IN')} withdrawn successfully!`, 'success');
    document.getElementById('withdraw-form').reset();
    refreshTransactionPreviews();
}

/* ---- TRANSFER ---- */
function handleTransfer(e) {
    e.preventDefault();

    const recipient = document.getElementById('tr-recipient').value;
    const accNo = document.getElementById('tr-account').value;
    const amountVal = document.getElementById('tr-amount').value;
    const note = document.getElementById('tr-note').value.trim();

    clearErrors(['err-tr-recipient', 'err-tr-account', 'err-tr-amount']);
    let valid = true;

    if (!isRequired(recipient)) {
        setError('err-tr-recipient', 'Recipient name is required.');
        valid = false;
    }
    if (!isRequired(accNo) || accNo.trim().length < 8) {
        setError('err-tr-account', 'Enter a valid account number (min 8 digits).');
        valid = false;
    }
    if (!isPositiveNumber(amountVal)) {
        setError('err-tr-amount', 'Please enter a valid positive amount.');
        valid = false;
    }

    if (!valid) return;

    const amount = parseFloat(amountVal);

    if (amount > state.balance) {
        setError('err-tr-amount', 'Insufficient balance for this transfer.');
        showToast('Insufficient balance!', 'error');
        return;
    }

    state.balance -= amount;
    state.totalWithdrawals += amount;

    const desc = `Transfer to ${recipient.trim()}${note ? ` (${note})` : ''}`;
    addTransaction('transfer', amount, desc);
    refreshAfterTransaction();

    showToast(`₹${amount.toLocaleString('en-IN')} sent to ${recipient.trim()}!`, 'success');
    document.getElementById('transfer-form').reset();
    refreshTransactionPreviews();
}

/* ============================================================
   UI REFRESH FUNCTIONS
   ============================================================ */

/** Called after every transaction to sync all UI elements */
function refreshAfterTransaction() {
    refreshDashboard();
    refreshAccount();
    renderRecentTransactions();
    renderTransactionTable();
}

/** Update Dashboard stats and balance */
function refreshDashboard() {
    document.getElementById('dash-balance').textContent = formatCurrency(state.balance);
    document.getElementById('dash-deposits').textContent = formatCurrency(state.totalDeposits);
    document.getElementById('dash-withdrawals').textContent = formatCurrency(state.totalWithdrawals);
    renderRecentTransactions();
}

/** Update Account Details page */
function refreshAccount() {
    if (!state.user) return;
    document.getElementById('acc-holder').textContent = state.user.name;
    document.getElementById('acc-number').textContent = state.user.accountNo;
    document.getElementById('acc-email').textContent = state.user.email;
    document.getElementById('acc-balance').textContent = formatCurrency(state.balance);
    renderTransactionTable();
}

/** Update balance preview labels in transaction forms */
function refreshTransactionPreviews() {
    const bal = formatCurrency(state.balance);
    const elIds = ['dep-preview-bal', 'wd-preview-bal', 'tr-preview-bal'];
    elIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = bal;
    });
}

/** Render the last 5 transactions in the dashboard compact list */
function renderRecentTransactions() {
    const container = document.getElementById('recent-txns-list');
    if (!container) return;

    if (state.transactions.length === 0) {
        container.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-receipt"></i>
        <p>No transactions yet</p>
      </div>`;
        return;
    }

    const recent = state.transactions.slice(0, 5);
    container.innerHTML = recent.map(txn => {
        const isCredit = txn.type === 'deposit';
        const iconClass = txn.type === 'deposit' ? 'deposit'
            : txn.type === 'withdraw' ? 'withdraw'
                : 'transfer';
        const iconName = txn.type === 'deposit' ? 'fa-arrow-down-to-bracket'
            : txn.type === 'withdraw' ? 'fa-arrow-up-from-bracket'
                : 'fa-right-left';
        const sign = isCredit ? '+' : '-';
        const amountClass = isCredit ? 'credit' : 'debit';

        return `
      <div class="txn-item">
        <div class="txn-icon ${iconClass}"><i class="fa-solid ${iconName}"></i></div>
        <div class="txn-info">
          <div class="txn-type">${capitalize(txn.type)}</div>
          <div class="txn-desc">${escapeHtml(txn.description)}</div>
        </div>
        <div class="txn-meta">
          <div class="txn-amount ${amountClass}">${sign}${formatCurrency(txn.amount)}</div>
          <div class="txn-date">${formatDate(new Date(txn.timestamp))}</div>
        </div>
      </div>`;
    }).join('');
}

/** Render full transaction history table on Account Details page */
function renderTransactionTable() {
    const tbody = document.getElementById('txn-table-body');
    const countEl = document.getElementById('txn-count');
    if (!tbody) return;

    countEl.textContent = `${state.transactions.length} record${state.transactions.length !== 1 ? 's' : ''}`;

    if (state.transactions.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="table-empty">No transactions found</td></tr>`;
        return;
    }

    tbody.innerHTML = state.transactions.map((txn, idx) => {
        const isCredit = txn.type === 'deposit';
        const sign = isCredit ? '+' : '-';
        const amountClass = isCredit ? 'credit' : 'debit';
        const typeClass = `type-${txn.type}`;
        const typeIcon = txn.type === 'deposit' ? 'fa-arrow-down-to-bracket'
            : txn.type === 'withdraw' ? 'fa-arrow-up-from-bracket'
                : 'fa-right-left';

        return `
      <tr>
        <td>${state.transactions.length - idx}</td>
        <td>${formatDate(new Date(txn.timestamp))}</td>
        <td>
          <span class="type-badge ${typeClass}">
            <i class="fa-solid ${typeIcon}"></i>
            ${capitalize(txn.type)}
          </span>
        </td>
        <td>${escapeHtml(txn.description)}</td>
        <td class="txn-amount ${amountClass}" style="font-weight:700">
          ${sign}${formatCurrency(txn.amount)}
        </td>
        <td>${formatCurrency(txn.balanceAfter)}</td>
      </tr>`;
    }).join('');
}

/* ============================================================
   MISC HELPERS
   ============================================================ */

/** Capitalize first letter */
function capitalize(str) {
    return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

/** Escape HTML special characters to prevent XSS */
function escapeHtml(str) {
    const div = document.createElement('div');
    div.appendChild(document.createTextNode(str || ''));
    return div.innerHTML;
}

/** Deselect all quick-amount chips */
function deselectAllChips() {
    document.querySelectorAll('.qa-chip').forEach(c => c.classList.remove('selected'));
}

/* ============================================================
   EVENT LISTENERS — Registered on DOMContentLoaded
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {

    /* ---- Login / Register navigation ---- */
    document.getElementById('link-create-account')
        .addEventListener('click', e => { e.preventDefault(); showPage('register'); });

    document.getElementById('link-back-login')
        .addEventListener('click', e => { e.preventDefault(); showPage('login'); });

    /* ---- Auth forms ---- */
    document.getElementById('login-form').addEventListener('submit', handleLogin);
    document.getElementById('register-form').addEventListener('submit', handleRegister);

    /* ---- Logout ---- */
    document.getElementById('btn-logout').addEventListener('click', handleLogout);

    /* ---- Password toggle ---- */
    document.getElementById('toggle-pwd').addEventListener('click', () => {
        const input = document.getElementById('login-password');
        const icon = document.querySelector('#toggle-pwd i');
        if (input.type === 'password') {
            input.type = 'text';
            icon.classList.replace('fa-eye', 'fa-eye-slash');
        } else {
            input.type = 'password';
            icon.classList.replace('fa-eye-slash', 'fa-eye');
        }
    });

    /* ---- Sidebar toggle (mobile) ---- */
    document.getElementById('hamburger')
        .addEventListener('click', openSidebar);

    document.getElementById('sidebar-close')
        .addEventListener('click', closeSidebar);

    document.getElementById('sidebar-overlay')
        .addEventListener('click', closeSidebar);

    /* ---- Sidebar nav items ---- */
    document.querySelectorAll('.nav-item[data-page]').forEach(item => {
        item.addEventListener('click', e => {
            e.preventDefault();
            navigateTo(item.dataset.page);
        });
    });

    /* ---- Quick Actions (Dashboard) ---- */
    document.querySelectorAll('.action-card[data-action]').forEach(card => {
        card.addEventListener('click', () => {
            const action = card.dataset.action;
            if (action === 'history') {
                navigateTo('account');
            } else {
                // Go to transactions page and open the correct tab
                navigateTo('transactions');
                switchTab(`tab-${action}`);
            }
        });
    });

    /* ---- "View All" link on dashboard ---- */
    document.getElementById('view-all-txns').addEventListener('click', e => {
        e.preventDefault();
        navigateTo('account');
    });

    /* ---- Transaction forms ---- */
    document.getElementById('deposit-form').addEventListener('submit', handleDeposit);
    document.getElementById('withdraw-form').addEventListener('submit', handleWithdraw);
    document.getElementById('transfer-form').addEventListener('submit', handleTransfer);

    /* ---- Tab switcher (Transactions page) ---- */
    document.querySelectorAll('.tab-btn[data-tab]').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    /* ---- Quick amount chips ---- */
    document.querySelectorAll('.qa-chip[data-amt]').forEach(chip => {
        chip.addEventListener('click', () => {
            const amt = chip.dataset.amt;
            // Determine which form this chip belongs to
            const form = chip.closest('form');
            if (!form) return;

            const amountInput = form.querySelector('input[type="number"]');
            if (amountInput) amountInput.value = amt;

            // Toggle selected class (only within same form's chips)
            form.querySelectorAll('.qa-chip').forEach(c => c.classList.remove('selected'));
            chip.classList.add('selected');
        });
    });

    /* ---- Live balance preview on amount input ---- */
    ['dep-amount', 'wd-amount', 'tr-amount'].forEach(id => {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('input', () => {
                // Clear chip selection when user types manually
                const form = input.closest('form');
                if (form) form.querySelectorAll('.qa-chip').forEach(c => c.classList.remove('selected'));
            });
        }
    });

    /* ---- Initial page ---- */
    showPage('login');
});

/* ============================================================
   TAB SWITCHER
   ============================================================ */

/**
 * Switch active tab on the Transactions page
 * @param {string} tabId  e.g. 'tab-deposit'
 */
function switchTab(tabId) {
    // Update tab buttons
    document.querySelectorAll('.tab-btn').forEach(btn => {
        const isActive = btn.dataset.tab === tabId;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', String(isActive));
    });

    // Show correct tab panel
    document.querySelectorAll('.tab-content').forEach(panel => {
        panel.classList.toggle('active', panel.id === tabId);
    });

    // Refresh balance preview for the newly visible form
    refreshTransactionPreviews();
}