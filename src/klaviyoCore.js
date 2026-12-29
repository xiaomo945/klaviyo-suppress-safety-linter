(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.KlaviyoCutterCore = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BOT_DOMAINS = [
    'mailinator.com', 'tempmail.com', '10minutemail.com', 'guerrillamail.com',
    'yopmail.com', 'trashmail.com', 'sharklasers.com', 'dispostable.com',
    'fakeinbox.com', 'throwawaymail.com'
  ];

  var TYPO_DOMAINS = ['gmial.com', 'gmai.com', 'gnail.com', 'yaho.com', 'hotmial.com', 'outlok.com'];
  var ROLE_PREFIXES = ['noreply', 'no-reply', 'abuse', 'postmaster', 'mailer-daemon', 'admin', 'donotreply'];
  var APPLE_MPP_DOMAINS = ['icloud.com', 'me.com', 'mac.com', 'privaterelay.appleid.com'];

  // Approximate published Klaviyo Email plan brackets (conservative estimates)
  var TIERS = [
    { max: 250, usd: 0 },
    { max: 500, usd: 20 },
    { max: 1000, usd: 30 },
    { max: 1500, usd: 45 },
    { max: 2500, usd: 60 },
    { max: 5000, usd: 100 },
    { max: 10000, usd: 150 },
    { max: 15000, usd: 250 },
    { max: 20000, usd: 350 },
    { max: 25000, usd: 400 },
    { max: 35000, usd: 500 },
    { max: 50000, usd: 700 },
    { max: 75000, usd: 1050 },
    { max: 100000, usd: 1380 },
    { max: 150000, usd: 1950 }
  ];

  function estimateMonthlyUsd(activeCount) {
    if (activeCount <= 0) return 0;
    for (var i = 0; i < TIERS.length; i++) {
      if (activeCount <= TIERS[i].max) return TIERS[i].usd;
    }
    return Math.round(activeCount * 0.013);
  }

  function parseCsv(text) {
    var src = String(text || '').replace(/^\uFEFF/, '');
    var rows = [], row = [], field = '', inQ = false;
    for (var i = 0; i < src.length; i++) {
      var ch = src[i];
      if (inQ) {
        if (ch === '"') {
          if (src[i + 1] === '"') { field += '"'; i++; }
          else inQ = false;
        } else field += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',') { row.push(field); field = ''; }
        else if (ch === '\r' || ch === '\n') {
          if (ch === '\r' && src[i + 1] === '\n') i++;
          row.push(field);
          if (row.some(function (c) { return c.trim() !== ''; })) rows.push(row);
          row = []; field = '';
        } else field += ch;
      }
    }
    row.push(field);
    if (row.some(function (c) { return c.trim() !== ''; })) rows.push(row);
    return rows;
  }

  function findCol(headers, aliases) {
    for (var i = 0; i < headers.length; i++) {
      var h = String(headers[i] || '').toLowerCase().trim();
      if (aliases.indexOf(h) !== -1) return i;
    }
    for (var j = 0; j < headers.length; j++) {
      var hj = String(headers[j] || '').toLowerCase().trim();
      for (var k = 0; k < aliases.length; k++) {
        if (hj.indexOf(aliases[k]) !== -1) return j;
      }
    }
    return -1;
  }

  function daysSince(dateStr, refMs) {
    if (!dateStr) return null;
    var t = Date.parse(String(dateStr).trim());
    if (isNaN(t)) return null;
    return Math.floor((refMs - t) / 86400000);
  }

  function analyzeProfiles(csvText, options) {
    var opts = options || {};
    var refMs = opts.nowMs || Date.parse('2026-12-29T00:00:00Z');
    var protectBuyerDays = Number(opts.protectBuyerDays || 365);
    var unengagedDays = Number(opts.unengagedDays || 180);
    var scaleFactor = Number(opts.scaleFactor || 1);

    var parsed = parseCsv(csvText);
    if (parsed.length < 2) {
      return {
        rows: [],
        suppressList: [],
        summary: {
          total: 0, suppressCount: 0, protectedBuyers: 0, botInvalid: 0,
          unengaged: 0, mppReview: 0, keepActive: 0,
          beforeMonthlyUsd: 0, afterMonthlyUsd: 0, savingsMonthlyUsd: 0, savingsAnnualUsd: 0
        }
      };
    }

    var h = parsed[0];
    var iEmail = findCol(h, ['email', 'email address']);
    var iOrderDate = findCol(h, ['last order date', 'last purchase date', 'last_order_date', 'last active order']);
    var iOrders = findCol(h, ['total orders', 'orders', 'historic orders', 'all-time orders', 'placed order count']);
    var iClick = findCol(h, ['last click date', 'last clicked', 'last_click_date', 'last click']);
    var iOpen = findCol(h, ['last open date', 'last opened', 'last_open_date', 'last open']);
    var iBounce = findCol(h, ['bounced', 'hard bounce', 'email suppressed', 'status']);
    var iMpp = findCol(h, ['apple mpp', 'mpp open', 'is_mpp']);

    var rows = [];
    var suppressList = [];
    var protectedBuyers = 0, botInvalid = 0, unengaged = 0, mppReview = 0, keepActive = 0;

    for (var r = 1; r < parsed.length; r++) {
      var raw = parsed[r];
      var email = String(iEmail >= 0 ? raw[iEmail] : raw[0] || '').trim().toLowerCase();
      if (!email) continue;
      var parts = email.split('@');
      var validSyntax = parts.length === 2 && parts[0].length > 0 && parts[1].indexOf('.') !== -1;
      var local = parts[0] || '';
      var domain = parts[1] || '';

      var orderCount = iOrders >= 0 ? Number(String(raw[iOrders] || '0').replace(/[^\d.]/g, '')) || 0 : 0;
      var dOrder = iOrderDate >= 0 ? daysSince(raw[iOrderDate], refMs) : null;
      var dClick = iClick >= 0 ? daysSince(raw[iClick], refMs) : null;
      var dOpen = iOpen >= 0 ? daysSince(raw[iOpen], refMs) : null;
      var bounceFlag = iBounce >= 0 ? /bounce|invalid|spam|suppressed/i.test(String(raw[iBounce] || '')) : false;
      var mppFlag = iMpp >= 0 ? /^(true|yes|1|y)$/i.test(String(raw[iMpp] || '').trim()) : false;

      var isRecentBuyer = (dOrder !== null && dOrder <= protectBuyerDays && dOrder >= -7);
      var isBotOrInvalid = !validSyntax || BOT_DOMAINS.indexOf(domain) !== -1 || TYPO_DOMAINS.indexOf(domain) !== -1 || ROLE_PREFIXES.indexOf(local) !== -1 || bounceFlag;
      var hasRecentClick = dClick !== null && dClick <= unengagedDays;
      var hasRecentOpen = dOpen !== null && dOpen <= unengagedDays;
      var likelyAppleMpp = mppFlag || (!hasRecentClick && hasRecentOpen && APPLE_MPP_DOMAINS.indexOf(domain) !== -1);

      var verdict = 'KEEP_ACTIVE';
      var reason = 'Recent real engagement';

      if (isRecentBuyer && !bounceFlag && validSyntax) {
        verdict = 'PROTECT_BUYER';
        reason = 'Purchased within ' + protectBuyerDays + 'd (keep active)';
        protectedBuyers++;
      } else if (isBotOrInvalid) {
        verdict = 'SUPPRESS_BOT_INVALID';
        reason = bounceFlag ? 'Hard bounce / spam flag' : (!validSyntax ? 'Invalid email syntax' : 'Disposable / typo / role bot');
        botInvalid++;
        suppressList.push({ email: email, reason: reason });
      } else if (likelyAppleMpp) {
        verdict = 'REVIEW_MPP_OPEN';
        reason = 'Open-only Apple MPP signal (0 clicks/orders)';
        mppReview++;
      } else if (!hasRecentClick && !hasRecentOpen) {
        verdict = 'SUPPRESS_UNENGAGED';
        reason = 'No open/click/order in ' + unengagedDays + 'd+';
        unengaged++;
        suppressList.push({ email: email, reason: reason });
      } else {
        keepActive++;
        if (orderCount > 0 && dOrder !== null) reason = 'Past buyer (' + orderCount + ' orders)';
      }

      rows.push({ rowNum: r + 1, email: email, verdict: verdict, reason: reason });
    }

    var totalScaled = Math.round(rows.length * scaleFactor);
    var suppressScaled = Math.round(suppressList.length * scaleFactor);
    var afterActive = Math.max(0, totalScaled - suppressScaled);
    var beforeUsd = estimateMonthlyUsd(totalScaled);
    var afterUsd = estimateMonthlyUsd(afterActive);
    var diff = Math.max(0, beforeUsd - afterUsd);

    return {
      rows: rows,
      suppressList: suppressList,
      summary: {
        total: totalScaled,
        suppressCount: suppressScaled,
        protectedBuyers: Math.round(protectedBuyers * scaleFactor),
        botInvalid: Math.round(botInvalid * scaleFactor),
        unengaged: Math.round(unengaged * scaleFactor),
        mppReview: Math.round(mppReview * scaleFactor),
        keepActive: Math.round(keepActive * scaleFactor),
        beforeMonthlyUsd: beforeUsd,
        afterMonthlyUsd: afterUsd,
        savingsMonthlyUsd: diff,
        savingsAnnualUsd: diff * 12
      }
    };
  }

  function buildSuppressCsv(analysis) {
    var lines = ['Email'];
    analysis.suppressList.forEach(function (item) {
      lines.push(item.email);
    });
    return lines.join('\r\n') + '\r\n';
  }

  return {
    parseCsv: parseCsv,
    estimateMonthlyUsd: estimateMonthlyUsd,
    analyzeProfiles: analyzeProfiles,
    buildSuppressCsv: buildSuppressCsv
  };
}));
