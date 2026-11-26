// Hand-drawn SVG charts. Every chart is built from the live figures,
// so editing a transaction redraws the reports page at once.
window.BudgetCharts = (function () {
  function escapeText(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function moneyLabel(amount) {
    return '$' + Math.round(amount).toLocaleString('en-US');
  }

  function renderSpendingDonut(rows, total) {
    var radius = 84;
    var circumference = 2 * Math.PI * radius;
    var offset = 0;
    var arcs = rows.map(function (row) {
      var share = total > 0 ? row.amount / total : 0;
      var dash = Math.max(share * circumference - 2, 0);
      var arc = '<circle cx="110" cy="110" r="' + radius + '" fill="none" stroke="' + row.color +
        '" stroke-width="30" stroke-dasharray="' + dash.toFixed(1) + ' ' + circumference.toFixed(1) +
        '" stroke-dashoffset="' + (-offset).toFixed(1) + '" transform="rotate(-90 110 110)"><title>' +
        escapeText(row.name) + ': ' + moneyLabel(row.amount) + '</title></circle>';
      offset += share * circumference;
      return arc;
    }).join('');
    var legend = rows.map(function (row) {
      var pct = total > 0 ? Math.round((row.amount / total) * 100) : 0;
      return '<li><span class="swatch" style="background:' + row.color + '"></span>' +
        escapeText(row.name) + ' <strong>' + moneyLabel(row.amount) + '</strong> <span class="muted">' + pct + '%</span></li>';
    }).join('');
    return '<div class="donut-wrap"><svg viewBox="0 0 220 220" role="img" aria-label="Spending by category chart">' +
      arcs + '<text x="110" y="104" text-anchor="middle" class="donut-total">' + moneyLabel(total) + '</text>' +
      '<text x="110" y="126" text-anchor="middle" class="donut-caption">spent this month</text></svg>' +
      '<ul class="donut-legend">' + legend + '</ul></div>';
  }

  function renderTrendBars(months) {
    var max = 0;
    months.forEach(function (m) { max = Math.max(max, m.income, m.spending); });
    var width = 640;
    var height = 250;
    var baseline = 205;
    var slot = width / months.length;
    var parts = ['<line x1="8" y1="' + baseline + '" x2="' + (width - 8) + '" y2="' + baseline + '" class="axis-line"></line>'];
    months.forEach(function (m, i) {
      var x = i * slot + slot / 2;
      var incomeH = max > 0 ? (m.income / max) * 165 : 0;
      var spendH = max > 0 ? (m.spending / max) * 165 : 0;
      parts.push('<rect x="' + (x - 30) + '" y="' + (baseline - incomeH) + '" width="26" height="' + incomeH +
        '" rx="4" class="bar-income"><title>' + m.month + ' income ' + moneyLabel(m.income) + '</title></rect>');
      parts.push('<rect x="' + (x + 4) + '" y="' + (baseline - spendH) + '" width="26" height="' + spendH +
        '" rx="4" class="bar-spending"><title>' + m.month + ' spending ' + moneyLabel(m.spending) + '</title></rect>');
      parts.push('<text x="' + x + '" y="' + (baseline + 22) + '" text-anchor="middle" class="axis-label">' + m.month + '</text>');
      parts.push('<text x="' + x + '" y="' + (baseline - Math.max(incomeH, spendH) - 8) + '" text-anchor="middle" class="axis-value">' +
        moneyLabel(m.income - m.spending) + ' left</text>');
    });
    return '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Six month income against spending chart" class="trend-chart">' +
      parts.join('') + '</svg><p class="chart-key"><span class="swatch income-swatch"></span>Income' +
      '<span class="swatch spending-swatch"></span>Spending</p>';
  }

  function renderMerchantBars(rows) {
    var max = rows.length ? rows[0].amount : 0;
    return '<ol class="merchant-bars">' + rows.map(function (row) {
      var pct = max > 0 ? Math.round((row.amount / max) * 100) : 0;
      return '<li><span class="merchant-name">' + escapeText(row.name) + '</span>' +
        '<span class="merchant-track"><span class="merchant-fill" style="width:' + pct + '%"></span></span>' +
        '<strong>' + moneyLabel(row.amount) + '</strong></li>';
    }).join('') + '</ol>';
  }

  function progressBar(spent, limit, color) {
    var pct = limit > 0 ? Math.min(Math.round((spent / limit) * 100), 100) : 0;
    var over = spent > limit;
    return '<div class="progress" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100">' +
      '<span class="progress-fill' + (over ? ' is-over' : '') + '" style="width:' + pct + '%;background:' + color + '"></span></div>';
  }

  return {
    renderSpendingDonut: renderSpendingDonut,
    renderTrendBars: renderTrendBars,
    renderMerchantBars: renderMerchantBars,
    progressBar: progressBar
  };
})();
