/* Progressive enhancement only: every page works without this file except live totals. */
(function () {
  "use strict";

  // Prevent double submits and show a loading state in the pressed button.
  document.addEventListener("submit", function (e) {
    var form = e.target;
    if (!(form instanceof HTMLFormElement) || form.dataset.submitting === "1") {
      if (form && form.dataset && form.dataset.submitting === "1") e.preventDefault();
      return;
    }
    form.dataset.submitting = "1";
    var btn = e.submitter || form.querySelector("button[type=submit]");
    var restore = null;
    if (btn) {
      btn.setAttribute("aria-busy", "true");
      if (btn.dataset.busy) restore = busy(btn);       // the button says what is happening
      else btn.classList.add("is-loading");
    }
    // If the browser comes back via bfcache, unlock the form.
    window.addEventListener("pageshow", function () {
      form.dataset.submitting = "0";
      if (btn) { btn.classList.remove("is-loading"); btn.removeAttribute("aria-busy"); }
      if (restore) restore();
    }, { once: true });
  });

  // Swap the label for the busy wording, easing the width from the old size to the new one.
  function busy(btn) {
    var before = Array.prototype.slice.call(btn.childNodes);
    var from = btn.offsetWidth;
    var label = document.createElement("span");
    label.className = "swap";
    label.textContent = btn.dataset.busy;
    btn.textContent = "";
    btn.appendChild(label);
    btn.classList.add("is-busy");
    if (btn.animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      btn.animate([{ width: from + "px" }, { width: btn.offsetWidth + "px" }], { duration: 260, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
    }
    return function () {
      btn.classList.remove("is-busy");
      btn.textContent = "";
      before.forEach(function (n) { btn.appendChild(n); });
    };
  }

  // Confirm dialog for destructive actions: <button data-confirm="Message" data-confirm-label="Delete">
  var confirmDlg = document.getElementById("confirm-dialog");
  var holdTo = confirmDlg ? holdButton(confirmDlg.querySelector("[data-ok]")) : null;

  // Press-and-hold for actions that remove things (<button data-confirm ... data-hold>). Works with mouse, touch and
  // keyboard; a screen reader's single "activate" (no key or pointer events) confirms directly.
  function holdButton(ok) {
    var HOLD = 1200, timer = 0, byHand = false, action = null;
    function start() {
      if (ok.dataset.hold !== "1" || timer) return;
      ok.classList.add("is-holding");
      timer = setTimeout(function () {
        timer = 0;
        ok.classList.remove("is-holding");
        ok.classList.add("is-held");
        if (action) action();
      }, HOLD);
    }
    function stop() { clearTimeout(timer); timer = 0; ok.classList.remove("is-holding"); }
    ok.addEventListener("pointerdown", function (e) { if (e.button === 0) { byHand = true; start(); } });
    ["pointerup", "pointerleave", "pointercancel", "blur"].forEach(function (n) { ok.addEventListener(n, stop); });
    ok.addEventListener("contextmenu", function (e) { if (ok.dataset.hold === "1") e.preventDefault(); });
    ok.addEventListener("keydown", function (e) {
      if (ok.dataset.hold !== "1" || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      if (!e.repeat) { byHand = true; start(); }
    });
    ok.addEventListener("keyup", function (e) {
      if (ok.dataset.hold !== "1" || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      stop();
    });
    ok.addEventListener("click", function (e) {
      if (ok.dataset.hold !== "1" || (e.detail === 0 && !byHand)) { if (action) action(); }
      byHand = false;
    });
    return function (run, label, hold) {
      stop();
      action = run;
      byHand = false;
      ok.dataset.hold = hold ? "1" : "0";
      ok.classList.toggle("is-hold", hold);
      ok.classList.remove("is-held");
      ok.textContent = hold ? "Hold to " + label.charAt(0).toLowerCase() + label.slice(1) : label;
      var note = confirmDlg.querySelector("[data-hold-note]");
      if (note) note.hidden = !hold;
    };
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-confirm]");
    if (t && confirmDlg && typeof confirmDlg.showModal === "function") {
      e.preventDefault();
      var form = t.form;
      confirmDlg.querySelector("[data-msg]").textContent = t.dataset.confirm;
      holdTo(function () { confirmDlg.close(); if (form) { form.dataset.submitting = "0"; form.requestSubmit(t); } },
             t.dataset.confirmLabel || "Confirm", t.hasAttribute("data-hold"));
      confirmDlg.showModal();
      return;
    }
    var tp = e.target.closest("[data-toggle-password]");
    if (tp) {
      var pw = document.getElementById(tp.dataset.togglePassword);
      var show = pw.type === "password";
      pw.type = show ? "text" : "password";
      tp.textContent = show ? "Hide" : "Show";
      return;
    }
    var open = e.target.closest("[data-open-dialog]");
    if (open) {
      var d = document.getElementById(open.dataset.openDialog);
      if (d && typeof d.showModal === "function") { d.showModal(); var f = d.querySelector("textarea,input"); if (f) f.focus(); }
    }
    var close = e.target.closest("[data-close-dialog]");
    if (close) { var dd = close.closest("dialog"); if (dd) dd.close(); }
  });

  // ---------------------------------------------------------------- order form
  var form = document.getElementById("order-form");
  if (!form) return;

  var linesEl = document.getElementById("lines");
  var tpl = document.getElementById("line-template");
  var plantSel = form.querySelector("[name=plant_id]");
  function plantState() {
    var o = plantSel && plantSel.options[plantSel.selectedIndex];
    return (o && o.dataset.state) || "";
  }
  var MAX = 50;

  function num(v) {
    var n = parseFloat(String(v).replace(/,/g, ""));
    return isFinite(n) ? n : 0;
  }
  function inr(n) {
    return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

  // Unit labels follow the chosen item, and the narration preview is built the same way the server builds it.
  function fmtQty(v) {
    var n = parseFloat(String(v).replace(/,/g, ""));
    return isFinite(n) ? String(parseFloat(n.toFixed(3))) : "";
  }
  function narrate() {
    var box = document.getElementById("narration-preview");
    if (!box) return;
    var partySel = form.querySelector("[name=party_id]");
    var party = partySel && partySel.value ? partySel.options[partySel.selectedIndex].text : "";
    var parts = [];
    linesEl.querySelectorAll(".line").forEach(function (row) {
      var sel = row.querySelector("[name=item_id]");
      var opt = sel.options[sel.selectedIndex];
      var unit = opt && opt.dataset.unit ? opt.dataset.unit : "";
      row.querySelectorAll(".uom").forEach(function (u) { u.textContent = unit || "unit"; });
      var q = fmtQty(row.querySelector("[name=quantity]").value), r = num(row.querySelector("[name=rate]").value);
      if (opt && opt.value && q && r > 0 && party) {
        parts.push("We sold " + q + " " + unit + " of " + opt.dataset.name + " to " + party + " at Rs " + inr(r) + " per " + unit + ".");
      }
    });
    box.textContent = parts.length ? parts.join(" ") : "Choose the customer and add items to see the narration.";
    box.classList.toggle("is-empty", !parts.length);
  }

  function recalc() {
    narrate();
    var bsel = form.querySelector("[name=billing_address_id]");
    var billing = bsel && bsel.selectedIndex > 0 ? (bsel.options[bsel.selectedIndex].dataset.state || "") : "";
    var companyState = plantState();
    var byRate = {}, subtotal = 0;
    linesEl.querySelectorAll(".line").forEach(function (row) {
      var sel = row.querySelector("[name=item_id]");
      var opt = sel.options[sel.selectedIndex];
      var rate = opt && opt.dataset.gst ? num(opt.dataset.gst) : 0;
      var amt = round2(num(row.querySelector("[name=quantity]").value) * num(row.querySelector("[name=rate]").value));
      row.querySelector(".amount").textContent = amt ? inr(amt) : "";
      subtotal += amt;
      byRate[rate] = (byRate[rate] || 0) + amt;
    });
    var mode = !billing ? "" : (billing === companyState ? "cgst" : "igst");
    var cgst = 0, igst = 0;
    Object.keys(byRate).forEach(function (r) {
      var base = round2(byRate[r]);
      if (mode === "cgst") cgst += round2(base * (num(r) / 2) / 100);
      if (mode === "igst") igst += round2(base * num(r) / 100);
    });
    var set = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    set("t-sub", inr(subtotal));
    set("t-cgst", inr(cgst)); set("t-sgst", inr(cgst)); set("t-igst", inr(igst));
    document.getElementById("row-cgst").hidden = mode !== "cgst";
    document.getElementById("row-sgst").hidden = mode !== "cgst";
    document.getElementById("row-igst").hidden = mode !== "igst";
    set("t-total", inr(subtotal + 2 * cgst + igst));
    var note = document.getElementById("tax-note");
    if (note) {
      note.textContent = !companyState ? "Choose the plant to see which tax applies."
        : !billing ? "Choose the billing address to see which tax applies."
        : mode === "cgst" ? "Billing address is in the plant's state: Output CGST and Output SGST apply."
        : "Billing address is outside the plant's state: Output IGST applies.";
    }
  }

  function renumber() {
    var rows = linesEl.querySelectorAll(".line");
    rows.forEach(function (row, i) {
      row.querySelectorAll("[data-for]").forEach(function (el) {
        var base = el.dataset.for;
        el.id = base + "-" + i;
      });
      row.querySelectorAll("label[data-for]").forEach(function (l) { l.htmlFor = l.dataset.for + "-" + i; });
      var rm = row.querySelector(".remove");
      if (rm) rm.hidden = rows.length === 1;
    });
    document.getElementById("add-line").disabled = rows.length >= MAX;
  }

  document.getElementById("add-line").addEventListener("click", function () {
    if (linesEl.querySelectorAll(".line").length >= MAX) return;
    linesEl.appendChild(tpl.content.cloneNode(true));
    renumber();
    var last = linesEl.querySelector(".line:last-child select");
    if (last) last.focus();
  });

  linesEl.addEventListener("click", function (e) {
    var rm = e.target.closest(".remove");
    if (!rm) return;
    var row = rm.closest(".line");
    if (linesEl.querySelectorAll(".line").length > 1) { row.remove(); renumber(); recalc(); }
  });
  form.addEventListener("input", recalc);
  form.addEventListener("change", recalc);

  // Addresses belong to the customer and are never typed on the order: choosing a customer loads that customer's saved
  // addresses into the two pickers, and choosing one shows it read-only underneath.
  var party = form.querySelector("[name=party_id]");
  var billingSel = form.querySelector("[name=billing_address_id]");
  var shippingSel = form.querySelector("[name=shipping_address_id]");
  var shipTouched = !!(shippingSel && shippingSel.value && billingSel && shippingSel.value !== billingSel.value);

  function showAddress(sel) {
    var box = sel.closest("[data-addr-field]").querySelector("[data-addr-preview]");
    var o = sel.options[sel.selectedIndex];
    box.textContent = "";
    if (o && o.value) { box.textContent = o.dataset.text + ", " + o.dataset.stateName; box.classList.remove("is-empty"); }
    else { var s = document.createElement("span"); s.className = "faint"; s.textContent = "The address appears here once you choose it."; box.appendChild(s); }
  }

  function loadAddresses(list, keep) {
    [billingSel, shippingSel].forEach(function (sel) {
      var prev = keep ? sel.value : "";
      sel.textContent = "";
      var first = document.createElement("option");
      first.value = "";
      first.textContent = list.length ? "Choose the address" : "This customer has no address";
      sel.appendChild(first);
      list.forEach(function (a) {
        var op = document.createElement("option");
        op.value = a.id; op.textContent = a.label + (a.default ? " (default)" : "");
        op.dataset.state = a.state; op.dataset.text = a.text; op.dataset.stateName = a.state_name;
        sel.appendChild(op);
      });
      var pick = list.filter(function (a) { return String(a.id) === prev; })[0] || list.filter(function (a) { return a.default; })[0] || (list.length === 1 ? list[0] : null);
      sel.value = pick ? String(pick.id) : "";
      showAddress(sel);
    });
  }

  if (billingSel && shippingSel) {
    billingSel.addEventListener("change", function () {
      if (!shipTouched) { shippingSel.value = billingSel.value; showAddress(shippingSel); }
      showAddress(billingSel);
    });
    shippingSel.addEventListener("change", function () { shipTouched = true; showAddress(shippingSel); });
  }

  party.addEventListener("change", function () {
    var o = party.options[party.selectedIndex];
    shipTouched = false;
    if (!o || !o.value) { loadAddresses([], false); recalc(); return; }
    var list = [];
    try { list = JSON.parse(o.dataset.addresses || "[]"); } catch (e) { list = []; }
    loadAddresses(list, false);
    var term = form.querySelector("[name=payment_term]");
    if (term && o.dataset.term && !term.value.trim()) term.value = o.dataset.term;
    recalc();
  });
  if (billingSel && shippingSel) { showAddress(billingSel); showAddress(shippingSel); }

  renumber();
  recalc();
})();

// Order slip: opens by itself after submitting, or from the "Order slip" button. The animation itself is pure CSS.
(function () {
  var dlg = document.querySelector("[data-receipt]");
  if (!dlg) return;
  var fit = dlg.querySelector("[data-fit]"), pending = 0;
  // Fit the printer and slip into the window at any size or browser zoom; very long orders scroll instead.
  function refit() {
    pending = 0;
    fit.style.setProperty("--rp-scale", "1");
    var h = fit.getBoundingClientRect().height;                 // natural height, in CSS px at the current browser zoom
    var room = window.innerHeight - 28;                          // dialog padding + breathing space
    var scale = h > 0 ? Math.max(0.8, Math.min(1, room / h)) : 1;
    fit.style.setProperty("--rp-scale", scale.toFixed(3));
  }
  function queueFit() { if (!pending) pending = requestAnimationFrame(refit); }
  function open() {
    if (dlg.open) return;
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    refit();
    dlg.scrollTop = 0;   // the browser focuses the first button, which would scroll the printer out of sight
    var firstBtn = dlg.querySelector("[data-receipt-close]");
    if (firstBtn) { try { firstBtn.focus({ preventScroll: true }); } catch (e) { /* older browsers */ } }
    if (window.deskDecode) window.deskDecode(dlg.querySelector("[data-slip-no]"));
    window.addEventListener("resize", queueFit, { passive: true });  // browser zoom and window resize both fire this
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueFit);
  }
  dlg.addEventListener("close", function () { window.removeEventListener("resize", queueFit); });
  document.querySelectorAll("[data-open-slip]").forEach(function (b) { b.addEventListener("click", open); });
  dlg.addEventListener("click", function (e) {
    if (e.target === dlg || (e.target.closest && e.target.closest("[data-receipt-close]"))) {
      if (e.target !== dlg) e.preventDefault();
      dlg.close();
    }
  });
  // Printing: a copy of the paper goes straight under <body>, and print CSS hides everything else.
  var printBtn = dlg.querySelector("[data-slip-print]");
  if (printBtn) printBtn.addEventListener("click", function () {
    var sheet = document.createElement("div");
    sheet.className = "print-sheet";
    sheet.appendChild(dlg.querySelector(".rp-paper").cloneNode(true));
    document.body.appendChild(sheet);
    document.body.classList.add("printing-slip");
    dlg.close();
    window.addEventListener("afterprint", function () {
      sheet.remove();
      document.body.classList.remove("printing-slip");
    }, { once: true });
    window.print();
  });
  if (dlg.hasAttribute("data-auto")) {
    try { history.replaceState(null, "", location.pathname); } catch (e) { /* not essential */ }   // a reload won't replay it
    // craft.js (the number reveal) loads just after this file
    setTimeout(open, 0);
  }
})();

/* Phone layout for tables: copy each column heading onto its cells so CSS can show the row as a card. */
(function () {
  "use strict";
  document.querySelectorAll(".table-wrap table").forEach(function (t) {
    var heads = Array.prototype.map.call(t.querySelectorAll("thead th"), function (th) {
      return th.querySelector(".sr-only") ? "" : th.textContent.trim();
    });
    t.querySelectorAll("tbody tr").forEach(function (tr) {
      Array.prototype.forEach.call(tr.children, function (td, i) {
        if (!heads[i]) return;
        if (!td.textContent.trim() && !td.querySelector("*")) { td.classList.add("cell-empty"); return; }  // nothing to show on a phone
        td.setAttribute("data-label", heads[i]);
        var v = document.createElement("span");   // one value block, so a cell's main and sub lines stay stacked
        v.className = "cell-v";
        while (td.firstChild) v.appendChild(td.firstChild);
        td.appendChild(v);
      });
    });
    t.classList.add("cards-on-phone");
  });
})();

/* Lists: changing "rows per page" applies straight away; everything else waits for Apply. */
(function () {
  "use strict";
  document.addEventListener("change", function (e) {
    var el = e.target;
    if (el && el.matches && el.matches("[data-autosubmit]") && el.form) el.form.requestSubmit();
  });
  // Only one dropdown menu (Download) open at a time; close it when clicking elsewhere.
  document.addEventListener("click", function (e) {
    document.querySelectorAll("details.menu[open]").forEach(function (d) { if (!d.contains(e.target)) d.removeAttribute("open"); });
  });
})();


/* User form: regions only apply to the sales role, so the picker appears only when Sales is chosen. */
(function () {
  "use strict";
  var role = document.getElementById("f-role");
  var box = document.querySelector("[data-sales-only]");
  var note = document.querySelector("[data-region-note]");
  if (!role || !box) return;
  function sync() { var sales = role.value === "sales"; box.hidden = !sales; if (note) note.hidden = sales; }
  role.addEventListener("change", sync);
  sync();
})();


/* Notification bell: keeps the unread badge and the dropdown fresh. It asks the server every 30 seconds while the
   tab is visible. The summary request does not count as activity, so an abandoned tab still signs out on time. */
(function () {
  "use strict";
  var bell = document.querySelector("[data-bell]");
  if (!bell || !window.fetch) return;
  var badge = bell.querySelector("[data-bell-count]");
  var list = bell.querySelector("[data-bell-list]");
  var toasts = document.querySelector("[data-toasts]");
  var base = document.title;
  var lastId = null, stopped = false, timer = null;

  function text(el, cls, value) { var s = document.createElement(el); if (cls) s.className = cls; s.textContent = value; return s; }

  function paint(data) {
    var n = data.unread || 0;
    badge.textContent = n > 99 ? "99+" : String(n);
    badge.hidden = n === 0;
    var side = document.querySelector("[data-nav-unread]");     // the same count in the sidebar
    if (side) { side.textContent = badge.textContent; side.hidden = n === 0; side.setAttribute("aria-label", n + " unread"); }
    bell.querySelector("summary").setAttribute("aria-label", "Notifications" + (n ? ", " + n + " unread" : ""));
    document.title = (n ? "(" + n + ") " : "") + base.replace(/^\(\d+\) /, "");
    list.textContent = "";
    if (!data.items.length) { list.appendChild(text("li", "bell-empty", "You are all caught up.")); return; }
    data.items.forEach(function (it) {
      var li = document.createElement("li");
      if (!it.read) li.className = "unread";
      var a = document.createElement("a");
      a.href = it.href;
      var t = text("span", "t", "");
      t.appendChild(text("i", "lvl lvl-" + it.level, ""));
      t.appendChild(document.createTextNode(it.title));
      a.appendChild(t);
      if (it.body) a.appendChild(text("span", "b", it.body));
      a.appendChild(text("span", "w", it.when));
      li.appendChild(a);
      list.appendChild(li);
    });
  }

  function toast(it) {
    if (!toasts) return;
    var a = document.createElement("a");
    a.className = "toast";
    a.href = it.href;
    a.appendChild(text("b", "", it.title));
    if (it.body) a.appendChild(text("span", "", it.body));
    toasts.appendChild(a);
    setTimeout(function () { a.remove(); }, 8000);
  }

  function refresh() {
    if (stopped) return;
    fetch("/notifications/summary", { credentials: "same-origin", headers: { Accept: "application/json" }, cache: "no-store" })
      .then(function (r) {
        if (r.status === 401) { stopped = true; return null; }     // signed out or idle: stop asking
        if (!r.ok || (r.headers.get("content-type") || "").indexOf("json") < 0) return null;
        return r.json();
      })
      .then(function (data) {
        if (!data) return;
        var newest = data.items.reduce(function (m, it) { return it.id > m ? it.id : m; }, 0);
        if (lastId !== null && newest > lastId) {
          data.items.filter(function (it) { return it.id > lastId && !it.read; }).slice(0, 3).forEach(toast);
        }
        lastId = newest;
        paint(data);
      })
      .catch(function () { /* offline: try again next time */ });
  }

  function schedule() {
    clearInterval(timer);
    timer = setInterval(function () { if (document.visibilityState === "visible") refresh(); }, 30000);
  }
  bell.addEventListener("toggle", function () { if (bell.open) refresh(); });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") refresh(); });
  refresh();
  schedule();
})();
