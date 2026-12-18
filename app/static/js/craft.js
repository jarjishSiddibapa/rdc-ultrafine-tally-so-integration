/* Ultrafine "craft" layer. Progressive enhancement only: every form still works with this file missing.
   Sections: code reveal, copy button, scroll shading, pointer light and stub tilt, page tracer, search picker. */
(function () {
  "use strict";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------------------------------------------------------------- code reveal (order numbers, one-time passwords)
  var GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789#%&*+=?";
  function decode(el) {
    if (!el || el.dataset.decoding) return;
    var text = el.dataset.final || el.textContent.trim();
    el.dataset.final = text;                                   // the real value: copying never reads the scramble
    if (reduce || !text) { el.textContent = text; return; }
    el.dataset.decoding = "1";
    el.setAttribute("aria-busy", "true");                      // screen readers wait for the real value
    function settle() { el.textContent = text; delete el.dataset.decoding; el.removeAttribute("aria-busy"); }
    var start = null, total = Math.min(1500, 450 + text.length * 70);
    function frame(ts) {
      if (start === null) start = ts;
      var done = Math.floor(Math.min(1, (ts - start) / total) * text.length);
      var out = text.slice(0, done);
      for (var i = done; i < text.length; i++) {
        out += /[\s\-\/]/.test(text[i]) ? text[i] : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      el.textContent = out;
      if (done < text.length) requestAnimationFrame(frame);
      else settle();
    }
    requestAnimationFrame(frame);
    setTimeout(settle, total + 250);                           // never left scrambled
  }
  window.deskDecode = decode;
  document.querySelectorAll("[data-decode='load']").forEach(function (el) { setTimeout(function () { decode(el); }, 250); });

  // ---------------------------------------------------------------- copy button, label swaps to "Copied"
  function swapLabel(btn, label) {
    var from = btn.offsetWidth;
    btn.textContent = "";
    var s = document.createElement("span");
    s.className = "swap";
    s.textContent = label;
    btn.appendChild(s);
    if (!reduce && btn.animate) btn.animate([{ width: from + "px" }, { width: btn.offsetWidth + "px" }], { duration: 260, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
  }
  function fallbackCopy(value) {                               // plain http on the office network has no clipboard API
    var t = document.createElement("textarea");
    t.value = value;
    t.className = "sr-only";
    document.body.appendChild(t);
    t.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    t.remove();
    return ok;
  }
  document.addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-copy]") : null;
    if (!btn) return;
    var src = document.getElementById(btn.dataset.copy);
    if (!src) return;
    var value = src.dataset.final || src.textContent.trim();
    var label = btn.dataset.label || btn.textContent.trim();
    btn.dataset.label = label;
    function done(ok) {
      swapLabel(btn, ok ? "Copied" : "Select and copy it");
      clearTimeout(btn._t);
      btn._t = setTimeout(function () { swapLabel(btn, label); }, 2200);
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(value).then(function () { done(true); }, function () { done(fallbackCopy(value)); });
    else done(fallbackCopy(value));
  });

  // ---------------------------------------------------------------- scroll shading
  var shaded = [];
  function shade(el) {
    var x = el.scrollWidth - el.clientWidth, y = el.scrollHeight - el.clientHeight;
    var sideways = x > 2 && getComputedStyle(el).overflowX !== "visible";
    var updown = !sideways && y > 2 && getComputedStyle(el).overflowY !== "visible";
    el.classList.toggle("shade-l", sideways && el.scrollLeft > 2);
    el.classList.toggle("shade-r", sideways && el.scrollLeft < x - 2);
    el.classList.toggle("shade-t", updown && el.scrollTop > 2);
    el.classList.toggle("shade-b", updown && el.scrollTop < y - 2);
  }
  function shadeAll() { shaded.forEach(shade); }
  var ro = "ResizeObserver" in window ? new ResizeObserver(shadeAll) : null;
  document.querySelectorAll(".table-wrap, .bell-list, .nav, .col-grid").forEach(function (el) {
    shaded.push(el);
    el.addEventListener("scroll", function () { shade(el); }, { passive: true });
    if (ro) { ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild); }
    if ("MutationObserver" in window) new MutationObserver(function () { shade(el); }).observe(el, { childList: true });
    shade(el);
  });
  document.addEventListener("toggle", shadeAll, true);
  window.addEventListener("resize", shadeAll, { passive: true });

  // ---------------------------------------------------------------- pointer light and stub tilt
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.addEventListener("pointermove", function (e) {
      var t = e.target.closest ? e.target.closest("[data-sheen], .stub") : null;
      if (!t) return;
      var r = t.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      t.style.setProperty("--sx", (px * 100).toFixed(1) + "%");
      if (!reduce && t.classList.contains("stub")) {
        t.style.setProperty("--ry", ((px - 0.5) * 7).toFixed(2) + "deg");
        t.style.setProperty("--rx", ((0.5 - py) * 9).toFixed(2) + "deg");
      }
    }, { passive: true });
    document.addEventListener("pointerout", function (e) {
      var t = e.target.closest ? e.target.closest(".stub") : null;
      if (t && !t.contains(e.relatedTarget)) { t.style.removeProperty("--rx"); t.style.removeProperty("--ry"); }
    }, { passive: true });
  }

  // ---------------------------------------------------------------- page tracer (only when a page takes a while)
  var NS = "http://www.w3.org/2000/svg", tracer = null, wait = 0, giveUp = 0;
  function hideTracer() {
    clearTimeout(wait); clearTimeout(giveUp);
    if (tracer) { tracer.remove(); tracer = null; }
  }
  function showTracer() {
    tracer = document.createElement("div");
    tracer.className = "tracer";
    tracer.setAttribute("role", "status");
    var svg = document.createElementNS(NS, "svg");             // the app's own mark, drawn line by line
    svg.setAttribute("viewBox", "0 0 32 32");
    svg.setAttribute("aria-hidden", "true");
    var box = document.createElementNS(NS, "rect");
    [["x", 2], ["y", 2], ["width", 28], ["height", 28], ["rx", 7], ["pathLength", 100]].forEach(function (a) { box.setAttribute(a[0], a[1]); });
    svg.appendChild(box);
    ["M9 11h14", "M9 16h14", "M9 21h8"].forEach(function (d) {
      var p = document.createElementNS(NS, "path");
      p.setAttribute("d", d);
      p.setAttribute("pathLength", "100");
      svg.appendChild(p);
    });
    tracer.appendChild(svg);
    var label = document.createElement("span");
    label.textContent = "Loading";
    tracer.appendChild(label);
    document.body.appendChild(tracer);
    giveUp = setTimeout(hideTracer, 12000);
  }
  function armTracer() { hideTracer(); wait = setTimeout(showTracer, 600); }
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || a.hasAttribute("download") || a.target || a.origin !== location.origin || a.getAttribute("href").charAt(0) === "#") return;
    armTracer();
  });
  document.addEventListener("submit", function (e) {
    var f = e.target;
    setTimeout(function () { if (!e.defaultPrevented && f.getAttribute("method") !== "dialog") armTracer(); }, 0);
  });
  window.addEventListener("pageshow", hideTracer);

  // ---------------------------------------------------------------- search picker over a native <select>
  var seq = 0;
  function metaFor(option, kind) {
    var d = option.dataset, bits = [];
    if (kind === "item_id") {
      if (d.unit) bits.push("Sold per " + d.unit);
      if (d.gst) bits.push("GST " + d.gst + "%");
      if (d.hsn) bits.push("HSN " + d.hsn);
    } else {
      var list = [];
      try { list = JSON.parse(d.addresses || "[]"); } catch (e) { list = []; }
      var main = list.filter(function (a) { return a["default"]; })[0] || list[0];
      bits.push(list.length ? list.length + (list.length === 1 ? " address" : " addresses") : "No address on file");
      if (main && main.state_name) bits.push(main.state_name);
      if (d.gstin) bits.push("GSTIN " + d.gstin);
      if (d.term) bits.push(d.term);
    }
    return bits.join(" · ");
  }

  function enhance(select) {
    if (select.dataset.picker) return;
    select.dataset.picker = "1";
    var kind = select.name, n = ++seq;
    var field = select.closest(".field");
    var label = field.querySelector("label");
    var hadFocus = document.activeElement === select;          // "Add another item" focuses the new select; moving it blurs it
    var wrap = document.createElement("div");
    wrap.className = "picker";
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add("picker-native");
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "picker-btn";
    btn.id = "pk-btn-" + n;
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    var val = document.createElement("span");
    val.className = "picker-val";
    val.id = "pk-val-" + n;
    btn.appendChild(val);
    btn.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>');
    if (label) { label.id = label.id || "pk-lbl-" + n; btn.setAttribute("aria-labelledby", label.id + " " + val.id); }
    if (select.getAttribute("aria-invalid")) btn.setAttribute("aria-invalid", "true");
    if (select.getAttribute("aria-describedby")) btn.setAttribute("aria-describedby", select.getAttribute("aria-describedby"));
    wrap.appendChild(btn);

    var pop = document.createElement("div");
    pop.className = "picker-pop";
    pop.hidden = true;
    var search = document.createElement("input");
    search.type = "text";
    search.autocomplete = "off";
    search.placeholder = kind === "item_id" ? "Search items" : "Search customers";
    search.setAttribute("role", "combobox");
    search.setAttribute("aria-label", search.placeholder);
    search.setAttribute("aria-expanded", "true");
    search.setAttribute("aria-autocomplete", "list");
    search.setAttribute("aria-controls", "pk-list-" + n);
    var list = document.createElement("ul");
    list.className = "picker-list";
    list.id = "pk-list-" + n;
    list.setAttribute("role", "listbox");
    var none = document.createElement("p");
    none.className = "picker-empty";
    none.setAttribute("role", "status");
    pop.appendChild(search); pop.appendChild(list); pop.appendChild(none);
    wrap.appendChild(pop);

    var shown = [], active = -1;
    function current() { return select.options[select.selectedIndex]; }
    function paintButton() {
      var o = current();
      var blank = !o || !o.value;
      val.textContent = blank ? (kind === "item_id" ? "Choose an item" : "Choose a customer") : (o.dataset.name || o.text);
      val.classList.toggle("is-blank", blank);
    }
    function mark(i) {
      active = i;
      Array.prototype.forEach.call(list.children, function (li, j) { li.classList.toggle("is-active", j === i); });
      if (i >= 0 && list.children[i]) {
        search.setAttribute("aria-activedescendant", list.children[i].id);
        list.children[i].scrollIntoView({ block: "nearest" });
      } else search.removeAttribute("aria-activedescendant");
    }
    function fill() {
      var q = search.value.trim().toLowerCase();
      list.textContent = "";
      shown = Array.prototype.filter.call(select.options, function (o) {
        return o.value && (!q || ((o.dataset.name || o.text) + " " + metaFor(o, kind)).toLowerCase().indexOf(q) >= 0);
      });
      shown.forEach(function (o, i) {
        var li = document.createElement("li");
        li.id = "pk-" + n + "-" + i;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", o.selected ? "true" : "false");
        var name = document.createElement("span");
        name.className = "picker-name";
        name.textContent = o.dataset.name || o.text;
        var meta = document.createElement("span");
        meta.className = "picker-meta";
        meta.textContent = metaFor(o, kind);
        li.appendChild(name); li.appendChild(meta);
        li.addEventListener("pointermove", function () { if (active !== i) mark(i); });
        li.addEventListener("click", function () { choose(o); });
        list.appendChild(li);
      });
      none.textContent = shown.length ? "" : "Nothing matches. Accounts can add it under Master data.";
      none.hidden = !!shown.length;
      var sel = shown.indexOf(current());
      mark(shown.length ? Math.max(0, sel) : -1);
    }
    function open(typed) {
      search.value = typed || "";
      pop.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      fill();
      search.focus();
    }
    function close(refocus) {
      if (pop.hidden) return;
      pop.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      if (refocus) btn.focus();
    }
    function choose(o) {
      select.value = o.value;
      select.dispatchEvent(new Event("input", { bubbles: true }));    // totals and addresses react as before
      select.dispatchEvent(new Event("change", { bubbles: true }));
      btn.removeAttribute("aria-invalid");
      close(true);
    }

    btn.addEventListener("click", function () { if (pop.hidden) open(); else close(true); });
    btn.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(); }
      else if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); open(e.key); }
    });
    search.addEventListener("input", function (e) { e.stopPropagation(); fill(); });
    search.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); mark(Math.min(shown.length - 1, active + 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); mark(Math.max(0, active - 1)); }
      else if (e.key === "Home") { e.preventDefault(); mark(0); }
      else if (e.key === "End") { e.preventDefault(); mark(shown.length - 1); }
      else if (e.key === "Enter") { e.preventDefault(); if (shown[active]) choose(shown[active]); }
      else if (e.key === "Escape") { e.preventDefault(); close(true); }
      else if (e.key === "Tab") close(false);
    });
    wrap.addEventListener("focusout", function (e) { if (!wrap.contains(e.relatedTarget)) close(false); });
    pop.addEventListener("pointerdown", function (e) { if (e.target !== search) e.preventDefault(); });   // keep focus while picking
    if (label) label.addEventListener("click", function (e) { e.preventDefault(); btn.focus(); });
    select.addEventListener("focus", function () { btn.focus(); });
    select.addEventListener("change", paintButton);
    paintButton();
    if (hadFocus) btn.focus();
  }

  var orderForm = document.getElementById("order-form");
  if (orderForm) {
    var enhanceAll = function () { orderForm.querySelectorAll("select[name=party_id], select[name=item_id]").forEach(enhance); };
    enhanceAll();
    var lines = document.getElementById("lines");
    if (lines && "MutationObserver" in window) new MutationObserver(enhanceAll).observe(lines, { childList: true });
  }
})();
