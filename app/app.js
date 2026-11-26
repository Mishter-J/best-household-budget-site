// HearthLedger application: state, routing and every page of the
// household budget planner. Figures live in memory, are saved to
// localStorage after each change, and every page re-renders from the
// same totals so the numbers always agree.
(function () {
  var STORAGE_KEY = 'hearthledger-v1';
  var seed = window.BUDGET_SEED;
  var charts = window.BudgetCharts;
  var state = loadState();
  var selectedMonth = '2026-11';
  var txFilter = { query: '', category: 'all', kind: 'all' };
  var editingTxId = null;

  function cloneSeed() {
    return JSON.parse(JSON.stringify(seed));
  }

  function loadState() {
    try {
      var saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        var parsed = JSON.parse(saved);
        if (parsed && parsed.transactions && parsed.categories) return parsed;
      }
    } catch (err) {
      // Storage can be unavailable (private mode); the seed still works.
    }
    var fresh = cloneSeed();
    fresh.transactions = fresh.transactions.map(function (row, i) {
      return { id: 't' + (i + 1), date: row[0], merchant: row[1], category: row[2], amount: row[3], account: row[4] };
    });
    return fresh;
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Keep working in memory when storage refuses the write.
    }
  }

  function resetState() {
    try { window.localStorage.removeItem(STORAGE_KEY); } catch (err) { /* in-memory reset below still runs */ }
    state = loadState();
    editingTxId = null;
    renderPage();
  }

  function money(amount) {
    var sign = amount < 0 ? '-' : '';
    return sign + '$' + Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function moneyShort(amount) {
    return '$' + Math.round(amount).toLocaleString('en-US');
  }

  function escapeText(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function categoryById(id) {
    for (var i = 0; i < state.categories.length; i++) {
      if (state.categories[i].id === id) return state.categories[i];
    }
    return { id: id, name: id === 'income' ? 'Income' : 'Other', color: '#64748b', limit: 0 };
  }

  function monthTransactions(month) {
    return state.transactions.filter(function (tx) { return tx.date.slice(0, 7) === month; });
  }

  function monthTotals(month) {
    var income = 0;
    var spending = 0;
    monthTransactions(month).forEach(function (tx) {
      if (tx.amount >= 0) income += tx.amount; else spending += -tx.amount;
    });
    return { income: income, spending: spending };
  }

  function totalSaved() {
    return state.goals.reduce(function (sum, goal) { return sum + goal.saved; }, 0);
  }

  function categorySpending(month) {
    var byId = {};
    monthTransactions(month).forEach(function (tx) {
      if (tx.amount < 0) byId[tx.category] = (byId[tx.category] || 0) + (-tx.amount);
    });
    return state.categories.map(function (cat) {
      return { id: cat.id, name: cat.name, color: cat.color, limit: cat.limit, spent: byId[cat.id] || 0 };
    });
  }

  function topMerchants(month) {
    var byName = {};
    monthTransactions(month).forEach(function (tx) {
      if (tx.amount < 0) byName[tx.merchant] = (byName[tx.merchant] || 0) + (-tx.amount);
    });
    return Object.keys(byName).map(function (name) {
      return { name: name, amount: byName[name] };
    }).sort(function (a, b) { return b.amount - a.amount; }).slice(0, 6);
  }

  function trendMonths() {
    var rows = state.history.slice();
    ['2026-10', '2026-11'].forEach(function (month) {
      var totals = monthTotals(month);
      rows.push({ month: month === '2026-10' ? 'Oct' : 'Nov', income: totals.income, spending: totals.spending });
    });
    return rows;
  }

  function monthName(month) {
    return month === '2026-10' ? 'October 2026' : 'November 2026';
  }

  function statusPill(spent, limit) {
    if (spent > limit) return '<span class="pill pill-over">Over by ' + moneyShort(spent - limit) + '</span>';
    if (limit > 0 && spent / limit >= 0.85) return '<span class="pill pill-near">Near the limit</span>';
    return '<span class="pill pill-ok">On track</span>';
  }

  function budgetRow(row) {
    var remaining = row.limit - row.spent;
    return '<div class="budget-row"><div class="budget-row-head"><span class="swatch" style="background:' + row.color + '"></span>' +
      '<strong>' + escapeText(row.name) + '</strong>' + statusPill(row.spent, row.limit) +
      '<span class="budget-figures">' + moneyShort(row.spent) + ' of ' + moneyShort(row.limit) +
      ' · <span class="' + (remaining < 0 ? 'negative' : '') + '">' + moneyShort(Math.abs(remaining)) +
      (remaining < 0 ? ' over' : ' left') + '</span></span></div>' +
      charts.progressBar(row.spent, row.limit, row.color) + '</div>';
  }

  function upcomingBills() {
    return state.bills.slice().sort(function (a, b) { return a.dueDay - b.dueDay; });
  }

  function billDueLabel(bill) {
    var month = bill.dueDay >= 26 ? 'Nov' : 'Nov';
    return month + ' ' + bill.dueDay;
  }

  function monthInsight(rows, left) {
    var over = rows.filter(function (row) { return row.spent > row.limit; });
    var tightest = rows.slice().sort(function (a, b) {
      return (b.limit > 0 ? b.spent / b.limit : 0) - (a.limit > 0 ? a.spent / a.limit : 0);
    })[0];
    var parts = [];
    if (over.length) {
      parts.push(over.map(function (row) { return row.name; }).join(' and ') +
        (over.length === 1 ? ' is' : ' are') + ' over the monthly limit — the Budgets page shows by how much.');
    } else if (tightest) {
      parts.push(tightest.name + ' is closest to its limit at ' +
        Math.round((tightest.spent / tightest.limit) * 100) + '% of ' + moneyShort(tightest.limit) + '.');
    }
    parts.push(left >= 0
      ? moneyShort(left) + ' is still unassigned; moving some of it to a savings goal keeps it from drifting into small purchases.'
      : 'Spending is ahead of income this month; raising a limit only helps if another category gives the money back.');
    return '<section class="insight-strip" aria-label="Budget insight"><strong>Household check:</strong> ' + parts.join(' ') + '</section>';
  }

  function renderDashboard() {
    var totals = monthTotals(selectedMonth);
    var saved = totalSaved();
    var left = totals.income - totals.spending;
    var rows = categorySpending(selectedMonth).sort(function (a, b) { return b.spent - a.spent; });
    var recent = monthTransactions(selectedMonth).slice().sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 5);
    var bills = upcomingBills().filter(function (bill) { return !bill.paid; });
    var goals = state.goals.slice(0, 3);
    var html = '<section class="page-head"><h1>' + escapeText(state.household) + '</h1>' +
      '<p>' + escapeText(state.members) + ' · ' + monthName(selectedMonth) + ' at a glance. ' +
      'Income, spending, bills and savings in one place — change any figure and the whole page follows.</p></section>';
    html += '<section class="stat-grid" aria-label="Month summary">' +
      statCard('Income', money(totals.income), 'Two salaries plus the market stall') +
      statCard('Spending', money(totals.spending), 'Across ' + monthTransactions(selectedMonth).length + ' transactions') +
      statCard('Left to budget', money(left), left >= 0 ? 'Still unassigned this month' : 'Over income — trim a category') +
      statCard('Saved so far', money(saved), 'Toward ' + state.goals.length + ' household goals') + '</section>';
    html += monthInsight(rows, left);
    html += '<div class="two-column"><section class="panel"><h2>Category budgets</h2>' +
      rows.slice(0, 6).map(budgetRow).join('') +
      '<p class="panel-link"><a href="#budgets">See every category and change a limit →</a></p></section>';
    html += '<section class="panel"><h2>Coming up</h2><ul class="bill-mini">' +
      (bills.length ? bills.map(function (bill) {
        return '<li><span>' + escapeText(bill.name) + '</span><strong>' + money(bill.amount) + '</strong>' +
          '<span class="muted">due ' + billDueLabel(bill) + (bill.autopay ? ' · autopay' : '') + '</span></li>';
      }).join('') : '<li>Every bill this month is paid. Nice work.</li>') + '</ul>' +
      '<p class="panel-link"><a href="#bills">Open the bills page →</a></p>' +
      '<h2 class="panel-subhead">Savings snapshot</h2>' +
      goals.map(function (goal) {
        return '<div class="goal-mini"><div class="budget-row-head"><strong>' + escapeText(goal.name) + '</strong>' +
          '<span class="budget-figures">' + moneyShort(goal.saved) + ' of ' + moneyShort(goal.target) + '</span></div>' +
          charts.progressBar(goal.saved, goal.target, '#0f766e') + '</div>';
      }).join('') +
      '<p class="panel-link"><a href="#savings">Add a contribution →</a></p></section></div>';
    html += '<section class="panel"><h2>Latest transactions</h2>' + transactionTable(recent, false) +
      '<p class="panel-link"><a href="#transactions">Search, add or edit transactions →</a></p></section>';
    return html;
  }

  function statCard(label, value, note) {
    return '<article class="stat-card"><span class="stat-label">' + label + '</span>' +
      '<strong class="stat-value">' + value + '</strong><span class="stat-note">' + note + '</span></article>';
  }

  function transactionTable(rows, withActions) {
    if (!rows.length) return '<p class="empty-note">No transactions match. Try a different search, or add one above.</p>';
    var body = rows.map(function (tx) {
      var cat = categoryById(tx.category);
      var actions = withActions ?
        '<td class="row-actions"><button type="button" class="small-button" data-edit-tx="' + tx.id + '">Edit</button>' +
        '<button type="button" class="small-button danger" data-delete-tx="' + tx.id + '">Delete</button></td>' : '';
      return '<tr><td>' + tx.date.slice(5) + '</td><td><strong>' + escapeText(tx.merchant) + '</strong>' +
        '<span class="tx-account">' + escapeText(tx.account) + '</span></td>' +
        '<td><span class="swatch" style="background:' + cat.color + '"></span>' + escapeText(cat.name) + '</td>' +
        '<td class="amount ' + (tx.amount >= 0 ? 'positive' : '') + '">' + money(tx.amount) + '</td>' + actions + '</tr>';
    }).join('');
    return '<div class="table-wrap"><table class="tx-table"><thead><tr><th>Date</th><th>Merchant</th><th>Category</th><th>Amount</th>' +
      (withActions ? '<th>Actions</th>' : '') + '</tr></thead><tbody>' + body + '</tbody></table></div>';
  }

  function filteredTransactions() {
    return monthTransactions(selectedMonth).filter(function (tx) {
      var queryOk = !txFilter.query || tx.merchant.toLowerCase().indexOf(txFilter.query.toLowerCase()) !== -1;
      var catOk = txFilter.category === 'all' || tx.category === txFilter.category;
      var kindOk = txFilter.kind === 'all' || (txFilter.kind === 'income' ? tx.amount >= 0 : tx.amount < 0);
      return queryOk && catOk && kindOk;
    }).sort(function (a, b) { return b.date.localeCompare(a.date); });
  }

  function renderTransactions() {
    var rows = filteredTransactions();
    var total = rows.reduce(function (sum, tx) { return sum + tx.amount; }, 0);
    var options = state.categories.map(function (cat) {
      return '<option value="' + cat.id + '"' + (txFilter.category === cat.id ? ' selected' : '') + '>' + escapeText(cat.name) + '</option>';
    }).join('');
    var formOptions = state.categories.map(function (cat) {
      return '<option value="' + cat.id + '">' + escapeText(cat.name) + '</option>';
    }).join('');
    var html = '<section class="page-head"><h1>Transactions</h1><p>Every dollar in and out for ' + monthName(selectedMonth) +
      '. Add a purchase, fix a mistake or delete a duplicate — the dashboard, budgets and charts update immediately.</p></section>';
    html += '<section class="panel"><h2>' + (editingTxId ? 'Edit transaction' : 'Add a transaction') + '</h2>' +
      '<form id="tx-form" class="tx-form">' +
      '<label>Date<input type="date" id="tx-date" required value="' + selectedMonth + '-26"></label>' +
      '<label>Merchant<input type="text" id="tx-merchant" required placeholder="Harvest Lane Market"></label>' +
      '<label>Category<select id="tx-category">' + formOptions + '<option value="income">Income</option></select></label>' +
      '<label>Amount $<input type="number" id="tx-amount" required min="0.01" step="0.01" placeholder="42.50"></label>' +
      '<label>Kind<select id="tx-kind"><option value="expense">Expense</option><option value="income">Income</option></select></label>' +
      '<button type="submit" class="primary-button">' + (editingTxId ? 'Save changes' : 'Add transaction') + '</button>' +
      (editingTxId ? '<button type="button" class="ghost-button" id="tx-cancel-edit">Cancel edit</button>' : '') +
      '</form><p class="form-note">Expenses count against their category budget. Choose Income for pay, refunds and other money in.</p></section>';
    html += '<section class="panel"><div class="filter-row">' +
      '<label>Search<input type="search" id="tx-search" value="' + escapeText(txFilter.query) + '" placeholder="Merchant name"></label>' +
      '<label>Category<select id="tx-filter-category"><option value="all">All categories</option>' + options + '</select></label>' +
      '<label>Kind<select id="tx-filter-kind"><option value="all"' + (txFilter.kind === 'all' ? ' selected' : '') + '>All</option>' +
      '<option value="expense"' + (txFilter.kind === 'expense' ? ' selected' : '') + '>Expenses</option>' +
      '<option value="income"' + (txFilter.kind === 'income' ? ' selected' : '') + '>Income</option></select></label>' +
      '<button type="button" class="ghost-button" id="export-csv">Download CSV</button></div>' +
      '<p class="filter-summary">Showing ' + rows.length + ' transactions · net ' + money(total) + '</p>' +
      transactionTable(rows, true) + '</section>';
    return html;
  }

  function renderBudgets() {
    var rows = categorySpending(selectedMonth);
    var totals = monthTotals(selectedMonth);
    var budgeted = rows.reduce(function (sum, row) { return sum + row.limit; }, 0);
    var html = '<section class="page-head"><h1>Category budgets</h1><p>Limits for ' + monthName(selectedMonth) +
      '. Type a new limit and press Set — progress, remaining money and the dashboard follow.</p></section>';
    html += '<section class="stat-grid">' +
      statCard('Total budgeted', money(budgeted), 'Planned across ' + rows.length + ' categories') +
      statCard('Income', money(totals.income), 'What the plan is built on') +
      statCard('Unassigned', money(totals.income - budgeted), 'Income minus every category limit') +
      statCard('Spent so far', money(totals.spending), 'From this month’s transactions') + '</section>';
    html += '<section class="budget-grid">' + rows.map(function (row) {
      var remaining = row.limit - row.spent;
      return '<article class="panel budget-card"><div class="budget-row-head"><span class="swatch" style="background:' + row.color + '"></span>' +
        '<h2>' + escapeText(row.name) + '</h2>' + statusPill(row.spent, row.limit) + '</div>' +
        charts.progressBar(row.spent, row.limit, row.color) +
        '<p class="budget-detail"><strong>' + money(row.spent) + '</strong> spent · <strong>' + money(Math.abs(remaining)) + '</strong> ' +
        (remaining < 0 ? 'over the limit' : 'remaining') + '</p>' +
        '<label class="limit-editor">Monthly limit $<input type="number" min="0" step="5" value="' + row.limit +
        '" data-limit-input="' + row.id + '"></label>' +
        '<button type="button" class="primary-button" data-set-limit="' + row.id + '">Set limit</button></article>';
    }).join('') + '</section>';
    return html;
  }

  function renderSavings() {
    var saved = totalSaved();
    var target = state.goals.reduce(function (sum, goal) { return sum + goal.target; }, 0);
    var html = '<section class="page-head"><h1>Savings goals</h1><p>Money set aside on purpose. Add a contribution and watch each goal move — contributions come out of what is left to budget.</p></section>';
    html += '<section class="stat-grid">' +
      statCard('Saved in total', money(saved), 'Across ' + state.goals.length + ' goals') +
      statCard('Combined target', money(target), 'What the household is aiming for') +
      statCard('Still to go', money(target - saved), 'At $450 a month, about ' + Math.max(1, Math.round((target - saved) / 450)) + ' months') +
      statCard('Monthly habit', '$450', 'Moved on payday, before spending starts') + '</section>';
    html += '<section class="goal-grid">' + state.goals.map(function (goal) {
      var pct = Math.round((goal.saved / goal.target) * 100);
      return '<article class="panel goal-card"><h2>' + escapeText(goal.name) + '</h2>' +
        '<p class="goal-figures"><strong>' + money(goal.saved) + '</strong> of ' + money(goal.target) + ' · ' + pct + '%</p>' +
        charts.progressBar(goal.saved, goal.target, '#0f766e') +
        '<p class="muted">' + escapeText(goal.note) + '</p>' +
        '<label class="limit-editor">Add $<input type="number" min="1" step="5" value="25" data-contrib-input="' + goal.id + '"></label>' +
        '<button type="button" class="primary-button" data-add-contrib="' + goal.id + '">Add contribution</button></article>';
    }).join('') + '</section>';
    return html;
  }

  function renderBills() {
    var unpaid = state.bills.filter(function (bill) { return !bill.paid; });
    var unpaidTotal = unpaid.reduce(function (sum, bill) { return sum + bill.amount; }, 0);
    var monthlyTotal = state.bills.reduce(function (sum, bill) { return sum + bill.amount; }, 0);
    var html = '<section class="page-head"><h1>Recurring bills</h1><p>The fixed costs that arrive every month. Tick a bill when it is paid — the dashboard reminder clears with it.</p></section>';
    html += '<section class="stat-grid">' +
      statCard('Still to pay', money(unpaidTotal), unpaid.length + ' bills unpaid this month') +
      statCard('All recurring bills', money(monthlyTotal), state.bills.length + ' bills on the calendar') +
      statCard('On autopay', state.bills.filter(function (b) { return b.autopay; }).length + ' of ' + state.bills.length, 'The rest get a manual tick') +
      statCard('Next due', unpaid.length ? billDueLabel(unpaid.slice().sort(function (a, b) { return a.dueDay - b.dueDay; })[0]) : 'All paid', unpaid.length ? 'Keep the checking account above this' : 'Nothing left this month') + '</section>';
    html += '<section class="panel"><div class="table-wrap"><table class="tx-table"><thead><tr><th>Bill</th><th>Due</th><th>Category</th><th>Amount</th><th>Paid</th></tr></thead><tbody>' +
      upcomingBills().map(function (bill) {
        var cat = categoryById(bill.category);
        return '<tr><td><strong>' + escapeText(bill.name) + '</strong>' + (bill.autopay ? '<span class="tx-account">autopay</span>' : '<span class="tx-account">manual</span>') + '</td>' +
          '<td>' + billDueLabel(bill) + '</td><td><span class="swatch" style="background:' + cat.color + '"></span>' + escapeText(cat.name) + '</td>' +
          '<td class="amount">' + money(bill.amount) + '</td>' +
          '<td><label class="paid-toggle"><input type="checkbox" data-paid-toggle="' + bill.id + '"' + (bill.paid ? ' checked' : '') + '> Paid</label></td></tr>';
      }).join('') + '</tbody></table></div></section>';
    return html;
  }

  function renderReports() {
    var totals = monthTotals(selectedMonth);
    var rows = categorySpending(selectedMonth).filter(function (row) { return row.spent > 0; })
      .sort(function (a, b) { return b.spent - a.spent; });
    var donutRows = rows.map(function (row) { return { name: row.name, color: row.color, amount: row.spent }; });
    var html = '<section class="page-head"><h1>Reports</h1><p>Where the money went in ' + monthName(selectedMonth) +
      ', and how the last six months compare. Every chart is drawn from the same transactions you can edit.</p></section>';
    html += '<div class="two-column"><section class="panel"><h2>Spending by category</h2>' +
      charts.renderSpendingDonut(donutRows, totals.spending) + '</section>' +
      '<section class="panel"><h2>Top merchants</h2>' + charts.renderMerchantBars(topMerchants(selectedMonth)) +
      '<p class="muted">Rent is the largest single payment each month; groceries come next because one market feeds four people.</p></section></div>';
    html += '<section class="panel"><h2>Income against spending — six months</h2>' +
      charts.renderTrendBars(trendMonths()) +
      '<p class="muted">The household kept money back every month. November is still open, so its bar grows as transactions are added.</p></section>';
    html += '<section class="panel"><h2>Category detail</h2><div class="table-wrap"><table class="tx-table">' +
      '<thead><tr><th>Category</th><th>Spent</th><th>Share</th><th>Limit</th><th>Status</th></tr></thead><tbody>' +
      rows.map(function (row) {
        var share = totals.spending > 0 ? Math.round((row.spent / totals.spending) * 100) : 0;
        return '<tr><td><span class="swatch" style="background:' + row.color + '"></span>' + escapeText(row.name) + '</td>' +
          '<td class="amount">' + money(row.spent) + '</td><td>' + share + '%</td><td>' + money(row.limit) + '</td>' +
          '<td>' + statusPill(row.spent, row.limit) + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
    return html;
  }

  function currentRoute() {
    var hash = window.location.hash.replace('#', '');
    var known = ['dashboard', 'transactions', 'budgets', 'savings', 'bills', 'reports'];
    return known.indexOf(hash) !== -1 ? hash : 'dashboard';
  }

  function renderPage() {
    var route = currentRoute();
    var view = document.getElementById('view');
    var pages = {
      dashboard: renderDashboard,
      transactions: renderTransactions,
      budgets: renderBudgets,
      savings: renderSavings,
      bills: renderBills,
      reports: renderReports
    };
    view.innerHTML = pages[route]();
    document.querySelectorAll('.main-nav a').forEach(function (link) {
      link.classList.toggle('is-active', link.getAttribute('data-route') === route);
    });
    bindPageControls();
  }

  function bindPageControls() {
    var form = document.getElementById('tx-form');
    if (form) form.addEventListener('submit', submitTransactionForm);
    var cancel = document.getElementById('tx-cancel-edit');
    if (cancel) cancel.addEventListener('click', function () { editingTxId = null; renderPage(); });
    var search = document.getElementById('tx-search');
    if (search) search.addEventListener('input', function () { txFilter.query = search.value; refreshTransactionList(); });
    var catFilter = document.getElementById('tx-filter-category');
    if (catFilter) catFilter.addEventListener('change', function () { txFilter.category = catFilter.value; refreshTransactionList(); });
    var kindFilter = document.getElementById('tx-filter-kind');
    if (kindFilter) kindFilter.addEventListener('change', function () { txFilter.kind = kindFilter.value; refreshTransactionList(); });
    var exportButton = document.getElementById('export-csv');
    if (exportButton) exportButton.addEventListener('click', downloadCsv);
    document.querySelectorAll('[data-edit-tx]').forEach(function (button) {
      button.addEventListener('click', function () { startEditingTransaction(button.getAttribute('data-edit-tx')); });
    });
    document.querySelectorAll('[data-delete-tx]').forEach(function (button) {
      button.addEventListener('click', function () { deleteTransaction(button.getAttribute('data-delete-tx')); });
    });
    document.querySelectorAll('[data-set-limit]').forEach(function (button) {
      button.addEventListener('click', function () { setCategoryLimit(button.getAttribute('data-set-limit')); });
    });
    document.querySelectorAll('[data-add-contrib]').forEach(function (button) {
      button.addEventListener('click', function () { addGoalContribution(button.getAttribute('data-add-contrib')); });
    });
    document.querySelectorAll('[data-paid-toggle]').forEach(function (box) {
      box.addEventListener('change', function () { toggleBillPaid(box.getAttribute('data-paid-toggle'), box.checked); });
    });
  }

  function refreshTransactionList() {
    var view = document.getElementById('view');
    var searchValue = txFilter.query;
    view.innerHTML = renderTransactions();
    bindPageControls();
    var search = document.getElementById('tx-search');
    if (search && document.activeElement !== search) {
      search.focus();
      search.setSelectionRange(searchValue.length, searchValue.length);
    }
  }

  function submitTransactionForm(event) {
    event.preventDefault();
    var date = document.getElementById('tx-date').value;
    var merchant = document.getElementById('tx-merchant').value.trim();
    var category = document.getElementById('tx-category').value;
    var amount = parseFloat(document.getElementById('tx-amount').value);
    var kind = document.getElementById('tx-kind').value;
    if (!date || !merchant || !(amount > 0)) return;
    var signed = kind === 'income' ? amount : -amount;
    if (kind === 'income') category = 'income';
    if (editingTxId) {
      state.transactions.forEach(function (tx) {
        if (tx.id === editingTxId) {
          tx.date = date; tx.merchant = merchant; tx.category = category; tx.amount = signed;
        }
      });
      editingTxId = null;
    } else {
      state.transactions.push({
        id: 't' + Date.now().toString(36), date: date, merchant: merchant,
        category: category, amount: signed, account: 'Joint checking'
      });
    }
    saveState();
    renderPage();
  }

  function startEditingTransaction(id) {
    var tx = null;
    state.transactions.forEach(function (row) { if (row.id === id) tx = row; });
    if (!tx) return;
    editingTxId = id;
    renderPage();
    document.getElementById('tx-date').value = tx.date;
    document.getElementById('tx-merchant').value = tx.merchant;
    document.getElementById('tx-category').value = tx.category === 'income' ? 'other' : tx.category;
    document.getElementById('tx-amount').value = Math.abs(tx.amount).toFixed(2);
    document.getElementById('tx-kind').value = tx.amount >= 0 ? 'income' : 'expense';
    document.getElementById('tx-merchant').focus();
  }

  function deleteTransaction(id) {
    state.transactions = state.transactions.filter(function (tx) { return tx.id !== id; });
    if (editingTxId === id) editingTxId = null;
    saveState();
    renderPage();
  }

  function setCategoryLimit(id) {
    var input = document.querySelector('[data-limit-input="' + id + '"]');
    var value = parseFloat(input.value);
    if (!(value >= 0)) return;
    state.categories.forEach(function (cat) { if (cat.id === id) cat.limit = value; });
    saveState();
    renderPage();
  }

  function addGoalContribution(id) {
    var input = document.querySelector('[data-contrib-input="' + id + '"]');
    var value = parseFloat(input.value);
    if (!(value > 0)) return;
    state.goals.forEach(function (goal) {
      if (goal.id === id) goal.saved = Math.min(goal.saved + value, goal.target);
    });
    saveState();
    renderPage();
  }

  function toggleBillPaid(id, paid) {
    state.bills.forEach(function (bill) { if (bill.id === id) bill.paid = paid; });
    saveState();
    renderPage();
  }

  function downloadCsv() {
    var lines = ['date,merchant,category,amount,account'];
    filteredTransactions().forEach(function (tx) {
      lines.push([tx.date, '"' + tx.merchant.replace(/"/g, '""') + '"', categoryById(tx.category).name, tx.amount.toFixed(2), tx.account].join(','));
    });
    var blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'hearthledger-' + selectedMonth + '.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  document.getElementById('month-select').addEventListener('change', function (event) {
    selectedMonth = event.target.value;
    editingTxId = null;
    renderPage();
  });
  document.getElementById('reset-data').addEventListener('click', resetState);
  window.addEventListener('hashchange', renderPage);
  renderPage();
})();
