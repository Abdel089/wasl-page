/* Agent Studio landing — chat player, reveal, media studio.
   No dependencies. Works from file:// and from any static host. */
(function () {
  "use strict";

  var DATA = {};
  try { DATA = JSON.parse(document.getElementById("site-data").textContent); } catch (e) { DATA = {}; }

  var LANG = (document.documentElement.lang || "ar").slice(0, 2);
  if (["ar", "en", "fr"].indexOf(LANG) < 0) LANG = "ar";
  var RTL = document.documentElement.dir === "rtl";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------------ reveal */
  var revealables = [].slice.call(document.querySelectorAll(".reveal"));
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    revealables.forEach(function (el) { io.observe(el); });
  } else {
    revealables.forEach(function (el) { el.classList.add("in"); });
  }

  /* ------------------------------------------------------------------ chat */
  var thread = document.getElementById("thread");
  var tabs = [].slice.call(document.querySelectorAll(".tab"));
  var chats = (DATA && DATA.chats) || {};
  /* the phone plays a short, real highlight that fits the screen: greeting,
     service, staff, time with price, discount, confirmation */
  var HERO = [0, 1, 4, 10, 11, 13, 19];
  var fullChats = chats;
  chats = {};
  Object.keys(fullChats).forEach(function (k) {
    chats[k] = HERO.map(function (i) { return fullChats[k][i]; }).filter(Boolean);
  });
  var map = (DATA && DATA.map) || {};
  var labels = (DATA && DATA.labels) || {};

  var run = null;         /* {lang, timers:[]} */
  var current = null;

  function clearTimers(state) {
    (state.timers || []).forEach(clearTimeout);
    state.timers = [];
  }

  function bubble(msg, lang) {
    var wrap = document.createElement("div");
    wrap.className = "msg " + (msg.r === "u" ? "u" : "a");
    wrap.textContent = msg.t;
    if (msg.card === "booked") {
      var card = document.createElement("span");
      card.className = "card";
      var lab = labels[lang] || {};
      var addr = document.createElement("span");
      addr.className = "row";
      addr.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>';
      var t = document.createElement("span");
      t.textContent = (lab.address || "Address") + ": " + (map["address_" + lang] || map.address_en || "");
      addr.appendChild(t);
      card.appendChild(addr);
      [["google", "M9 3 3 21l18-9-12-9Z"], ["waze", "M4 12h16M14 6l6 6-6 6"]].forEach(function (pair) {
        var row = document.createElement("span");
        row.className = "row";
        row.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + pair[1] + '"/></svg>';
        var s = document.createElement("span");
        s.textContent = (lab[pair[0]] || pair[0]);
        row.appendChild(s);
        card.appendChild(row);
      });
      wrap.appendChild(card);
    }
    return wrap;
  }

  function typing() {
    var d = document.createElement("div");
    d.className = "typing";
    d.innerHTML = "<i></i><i></i><i></i>";
    return d;
  }

  function scrollDown() {
    if (thread) thread.scrollTop = 0;
  }

  function play(lang) {
    if (!thread || !chats[lang] || !chats[lang].length) return;
    if (run) { clearTimers(run); run = null; }
    var lab0 = labels[lang] || {};
    var nameEl = document.querySelector(".phone-top .who b");
    var statEl = document.querySelector(".phone-top .who span");
    if (nameEl && lab0.salon) nameEl.textContent = lab0.salon;
    if (statEl && lab0.status) statEl.textContent = lab0.status;
    thread.innerHTML = "";
    var state = { lang: lang, timers: [], i: 0 };
    run = state;
    current = lang;

    function step() {
      if (run !== state) return;
      var list = chats[lang];
      if (state.i >= list.length) {
        return;
      }
      var msg = list[state.i++];
      var wait = reduce ? 0 : (msg.r === "u" ? 420 : 780);
      if (!reduce && msg.r !== "u") {
        var dots = typing();
        thread.appendChild(dots);
        scrollDown();
        state.timers.push(setTimeout(function () {
          if (run !== state) return;
          if (dots.parentNode) dots.parentNode.removeChild(dots);
          thread.appendChild(bubble(msg, lang));
          scrollDown();
          state.timers.push(setTimeout(step, 260));
        }, wait));
      } else {
        thread.appendChild(bubble(msg, lang));
        scrollDown();
        state.timers.push(setTimeout(step, wait));
      }
    }

    if (reduce) {
      chats[lang].forEach(function (m) { thread.appendChild(bubble(m, lang)); });
      scrollDown();
    } else {
      state.timers.push(setTimeout(step, 260));
    }
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      var lang = tab.getAttribute("data-chat");
      tabs.forEach(function (t) { t.setAttribute("aria-selected", String(t === tab)); });
      play(lang);
    });
  });

  if (thread) {
    var startLang = chats[LANG] ? LANG : "ar";
    tabs.forEach(function (t) { t.setAttribute("aria-selected", String(t.getAttribute("data-chat") === startLang)); });
    play(startLang);
  }

  /* ------------------------------------------------------------------ media studio */
  var DB_NAME = "agent-studio-media";
  var STORE = "files";
  var SAFE_MARGIN = 8 * 1024 * 1024;
  var fallbackFree = null;
  function quota() {
    if (!navigator.storage || !navigator.storage.estimate) {
      if (fallbackFree === null) fallbackFree = 200 * 1024 * 1024;
      return Promise.resolve(fallbackFree);
    }
    return navigator.storage.estimate().then(function (e) {
      return Math.max(0, (e.quota || 0) - (e.usage || 0) - SAFE_MARGIN);
    }).catch(function () {
      if (fallbackFree === null) fallbackFree = 200 * 1024 * 1024;
      return fallbackFree;
    });
  }
  var memory = [];      /* fallback when IndexedDB is not available */
  var dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      if (!window.indexedDB) { resolve(null); return; }
      var req;
      try { req = indexedDB.open(DB_NAME, 1); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
    });
    return dbPromise;
  }

  function idbAll(db) {
    return new Promise(function (resolve) {
      if (!db) { resolve(memory.slice()); return; }
      var tx = db.transaction(STORE, "readonly");
      var rq = tx.objectStore(STORE).getAll();
      rq.onsuccess = function () { resolve(rq.result || []); };
      rq.onerror = function () { resolve(memory.slice()); };
    });
  }

  function idbPut(db, item) {
    return new Promise(function (resolve) {
      if (!db) { memory.push(item); resolve(); return; }
      var tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(item);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { memory.push(item); resolve(); };
    });
  }

  function idbDel(db, id) {
    return new Promise(function (resolve) {
      if (!db) { memory = memory.filter(function (m) { return m.id !== id; }); resolve(); return; }
      var tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  }

  function idbClear(db) {
    return new Promise(function (resolve) {
      if (!db) { memory = []; resolve(); return; }
      var tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).clear();
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  }

  function human(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1048576) return (bytes / 1024).toFixed(0) + " KB";
    return (bytes / 1048576).toFixed(1) + " MB";
  }

  var drop = document.getElementById("drop");
  var input = document.getElementById("file");
  var gallery = document.getElementById("gallery");
  var total = document.getElementById("total");
  var clearBtn = document.getElementById("clear");
  var pickBtn = document.getElementById("pick");
  var ui = (DATA.ui && DATA.ui[LANG]) || { empty: "No media yet", total: "Stored" };

  function kindOf(type, name) {
    if ((type || "").indexOf("image/") === 0) return "IMG";
    if ((type || "").indexOf("video/") === 0) return "VID";
    if ((type || "") === "application/pdf" || /\.(pdf|docx?|xlsx?|pptx?|txt|csv)$/i.test(name || "")) return "DOC";
    return "FILE";
  }

  function render(items) {
    if (!gallery) return;
    [].slice.call(gallery.querySelectorAll("[data-user]")).forEach(function (n) { n.parentNode.removeChild(n); });
    var bytes = 0;
    items.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    items.forEach(function (it) {
      bytes += it.size || 0;
      var tile = document.createElement("div");
      tile.className = "tile";
      tile.setAttribute("data-user", "1");
      var url = URL.createObjectURL(it.blob);
      if (kindOf(it.type, it.name) === "IMG") {
        var img = document.createElement("img");
        img.src = url; img.alt = it.name; img.loading = "lazy";
        tile.appendChild(img);
      } else if (kindOf(it.type, it.name) === "VID") {
        var v = document.createElement("video");
        v.src = url; v.muted = true; v.playsInline = true; v.preload = "metadata";
        tile.appendChild(v);
      } else {
        var ph = document.createElement("div");
        ph.style.cssText = "padding:18px;text-align:center;color:var(--muted);font-size:12px";
        ph.textContent = it.name;
        tile.appendChild(ph);
      }
      var k = document.createElement("span");
      k.className = "kind"; k.textContent = kindOf(it.type, it.name);
      var meta = document.createElement("div");
      meta.className = "meta";
      var nm = document.createElement("span"); nm.textContent = it.name;
      var sz = document.createElement("span"); sz.textContent = human(it.size || 0);
      meta.appendChild(nm); meta.appendChild(sz);
      var del = document.createElement("button");
      del.className = "del"; del.type = "button"; del.textContent = "×";
      del.setAttribute("aria-label", "remove " + it.name);
      del.addEventListener("click", function () {
        openDB().then(function (db) { return idbDel(db, it.id); }).then(refresh);
      });
      tile.appendChild(k); tile.appendChild(meta); tile.appendChild(del);
      gallery.appendChild(tile);
    });
    if (total) {
      total.textContent = ui.total + ": " + human(bytes) + " · " + items.length;
    }
    var sp = document.getElementById("up-space");
    if (!sp) {
      sp = document.createElement("p");
      sp.id = "up-space";
      sp.className = "up-space";
      if (total && total.parentNode) total.parentNode.insertBefore(sp, total.nextSibling);
    }
    quota().then(function (free) {
      var tpl = free ? (ui.space || "{u} used, {f} free") : (ui.spaceUnknown || "{u} used");
      sp.textContent = tpl.replace("{u}", human(bytes)).replace("{f}", human(free));
    });
  }

  function refresh() {
    return openDB().then(idbAll).then(render);
  }

  function upNote(html) {
    var box = document.getElementById("up-note");
    if (!box) {
      box = document.createElement("div");
      box.id = "up-note";
      box.className = "up-note";
      (drop && drop.parentNode ? drop.parentNode : document.body).appendChild(box);
    }
    box.innerHTML = html;
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function addFiles(files) {
    var list = [].slice.call(files || []);
    if (!list.length) return;
    var refused = [];
    quota().then(function (free) {
      return openDB().then(function (db) {
        return idbAll(db).then(function (existing) {
          var room = free;
          var chain = Promise.resolve();
          list.forEach(function (f) {
            if (f.size > room) { refused.push({ name: f.name, size: f.size, room: room }); return; }
            room -= f.size;
            chain = chain.then(function () {
              return idbPut(db, {
                id: "m-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
                name: f.name, type: f.type, size: f.size, blob: f, ts: Date.now()
              });
            });
          });
          return chain;
        });
      });
    }).then(function () {
      if (refused.length) {
        var tpl = ui.nofit || "Not saved: {n} needs {s}, and {f} is free.";
        upNote(refused.map(function (r) {
          return "<p>" + esc(tpl.replace("{n}", r.name).replace("{s}", human(r.size)).replace("{f}", human(r.room))) + "</p>";
        }).join(""));
      } else { upNote(""); }
      return refresh();
    });
  }

  if (drop && input) {
    drop.addEventListener("click", function () { input.click(); });
    drop.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); input.click(); }
    });
    if (pickBtn) pickBtn.addEventListener("click", function () { input.click(); });
    input.addEventListener("change", function () { addFiles(input.files); input.value = ""; });
    ["dragenter", "dragover"].forEach(function (evt) {
      drop.addEventListener(evt, function (ev) { ev.preventDefault(); drop.classList.add("over"); });
    });
    ["dragleave", "drop"].forEach(function (evt) {
      drop.addEventListener(evt, function (ev) { ev.preventDefault(); drop.classList.remove("over"); });
    });
    drop.addEventListener("drop", function (ev) {
      if (ev.dataTransfer && ev.dataTransfer.files) addFiles(ev.dataTransfer.files);
    });
    if (clearBtn) clearBtn.addEventListener("click", function () {
      openDB().then(function (db) { return idbClear(db); }).then(refresh);
    });
    refresh();
  }

  /* keep the page honest about what the gallery holds */
  if (total) total.setAttribute("title", ui.empty || "");

  /* ------------------------------------------------------------------ order form */
  var form = document.getElementById("order-form");
  if (form) {
    var co = (DATA && DATA.checkout) || {};
    var orders = [];
    var KEY = "agent-studio-orders-v1";
    var sumPlan = document.getElementById("sum-plan");
    var sumPrice = document.getElementById("sum-price");
    var sumTotal = document.getElementById("sum-total");
    var sumFeat = document.getElementById("sum-features");
    var payState = document.getElementById("pay-state");
    var done = document.getElementById("order-done");
    var doneRef = document.getElementById("done-ref");
    var payLink = document.getElementById("o-pay");
    var mailLink = document.getElementById("o-mail");
    var countEl = document.getElementById("o-count");
    var L = (DATA.orderLabels && DATA.orderLabels[LANG]) || {};

    function readOrders() {
      try { orders = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { orders = []; }
      if (!Array.isArray(orders)) orders = [];
    }
    function writeOrders() {
      try { localStorage.setItem(KEY, JSON.stringify(orders)); } catch (e) {}
    }
    function paintCount() {
      if (countEl) {
        var n = orders.length;
        countEl.textContent = n ? n + " " + (n === 1 ? (L.savedOne || L.saved || "") : (L.savedMany || L.saved || "")) : "";
      }
    }

    function selected() {
      var r = form.querySelector('input[name="plan"]:checked');
      return r || form.querySelector('input[name="plan"]');
    }

    function syncSummary() {
      var r = selected();
      if (!r) return;
      var feats = (r.getAttribute("data-features") || "").split("|").filter(Boolean);
      if (sumPlan) sumPlan.textContent = r.getAttribute("data-name");
      if (sumPrice) sumPrice.textContent = r.getAttribute("data-price");
      if (sumTotal) sumTotal.textContent = r.getAttribute("data-price");
      if (sumFeat) {
        sumFeat.innerHTML = "";
        feats.forEach(function (f) {
          var li = document.createElement("li"); li.textContent = f; sumFeat.appendChild(li);
        });
      }
    }

    function checkoutUrl(plan, name, email) {
      var link = "";
      if (co.provider === "gumroad") {
        link = plan === "bundle" ? (co.gumroad_bundle || co.gumroad_single || "") : (co.gumroad_single || "");
        if (link) {
          var q = ["wanted=true"];
          if (email) q.push("email=" + encodeURIComponent(email));
          if (name) q.push("full_name=" + encodeURIComponent(name));
          link += (link.indexOf("?") >= 0 ? "&" : "?") + q.join("&");
        }
      } else if (co.provider === "link") {
        link = co.generic_link || "";
      }
      return link;
    }

    function paintState() {
      if (!payState) return;
      var live = !!checkoutUrl(selected() ? selected().value : "single", "", "");
      var title = live ? (L.stateOnTitle || "") : (L.stateOffTitle || "");
      var body = live ? (L.stateOnBody || "") : (L.stateOffBody || "");
      if (!title && !body) { payState.hidden = true; }
      payState.innerHTML = "";
      var b = document.createElement("b"); b.textContent = title;
      payState.appendChild(b);
      payState.appendChild(document.createTextNode(" " + body));
    }

    function setErr(id, msg) {
      var box = form.querySelector('.err[data-for="' + id + '"]');
      var field = document.getElementById(id);
      if (box) box.textContent = msg || "";
      if (field && field.parentNode) field.parentNode.classList.toggle("bad", !!msg);
    }

    function validate() {
      var ok = true;
      var name = document.getElementById("o-name");
      var email = document.getElementById("o-email");
      var phone = document.getElementById("o-phone");
      setErr("o-name", "");
      setErr("o-email", "");
      setErr("o-phone", "");
      if (!name.value.trim()) { setErr("o-name", L.required || "required"); ok = false; }
      if (!email.value.trim()) { setErr("o-email", L.required || "required"); ok = false; }
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) {
        setErr("o-email", L.badEmail || "email"); ok = false;
      }
      if (phone.value.replace(/\D/g, "").length < 6) { setErr("o-phone", L.required || "required"); ok = false; }
      return ok;
    }

    form.addEventListener("change", function (ev) {
      if (ev.target && ev.target.name === "plan") { syncSummary(); paintState(); }
    });

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (!validate()) return;
      var r = selected();
      var order = {
        ref: "ORD-" + Date.now().toString(36).toUpperCase(),
        plan: r.value,
        planName: r.getAttribute("data-name"),
        total: r.getAttribute("data-price"),
        name: document.getElementById("o-name").value.trim(),
        email: document.getElementById("o-email").value.trim(),
        phone: document.getElementById("o-phone").value.trim(),
        business: document.getElementById("o-business").value.trim(),
        notes: document.getElementById("o-notes").value.trim(),
        lang: LANG,
        ts: new Date().toISOString()
      };
      orders.push(order);
      writeOrders();
      paintCount();

      if (co.form_endpoint) {
        try {
          fetch(co.form_endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Accept": "application/json" },
            body: JSON.stringify(order)
          }).catch(function () {});
        } catch (e) {}
      }

      var url = checkoutUrl(order.plan, order.name, order.email);
      if (payLink) {
        if (url) { payLink.href = url; payLink.hidden = false; }
        else { payLink.hidden = true; }
      }
      if (mailLink) {
        var body = [order.ref, order.planName, order.total, order.name, order.email, order.phone,
                    order.business, order.notes].join("\n");
        mailLink.href = "mailto:" + (co.seller_email || "") + "?subject=" +
          encodeURIComponent(order.ref + " · " + order.planName) + "&body=" + encodeURIComponent(body);
        mailLink.hidden = !co.seller_email;
      }
      if (doneRef) doneRef.textContent = order.ref;
      if (done) { done.hidden = false; done.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" }); }
      if (url) window.open(url, "_blank", "noopener");
    });

    var copyBtn = document.getElementById("o-copy");
    if (copyBtn) copyBtn.addEventListener("click", function () {
      var last = orders[orders.length - 1];
      if (!last) return;
      var text = [last.ref, last.planName, last.total, last.name, last.email, last.phone,
                  last.business, last.notes].join("\n");
      if (navigator.clipboard) navigator.clipboard.writeText(text);
    });

    var csvBtn = document.getElementById("o-csv");
    if (csvBtn) csvBtn.addEventListener("click", function () {
      var head = ["ref", "ts", "plan", "planName", "total", "name", "email", "phone", "business", "notes", "lang"];
      var rows = [head.join(",")].concat(orders.map(function (o) {
        return head.map(function (k) {
          var v = (o[k] === undefined || o[k] === null) ? "" : String(o[k]);
          return '"' + v.replace(/"/g, '""') + '"';
        }).join(",");
      }));
      var blob = new Blob(["\ufeff" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "orders-" + new Date().toISOString().slice(0, 10) + ".csv";
      a.click();
    });

    var again = document.getElementById("o-again");
    if (again) again.addEventListener("click", function () { if (done) done.hidden = true; });

    readOrders();
    paintCount();
    syncSummary();
    paintState();
  }

  /* ------------------------------------------------------- sticky order bar */
  var sticky = document.getElementById("sticky-bar");
  if (sticky) {
    var hero = document.querySelector(".hero");
    var pricing = document.getElementById("pricing");
    var onScroll = function () {
      var y = window.scrollY || window.pageYOffset;
      var heroEnd = hero ? hero.offsetTop + hero.offsetHeight - 120 : 700;
      var priceTop = pricing ? pricing.offsetTop - 400 : 1e9;
      sticky.hidden = !(y > heroEnd && y < priceTop);
    };
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { onScroll(); ticking = false; });
    }, { passive: true });
    onScroll();
  }

  /* ---------------------------------------------------- remember the language */
  [].slice.call(document.querySelectorAll(".lang a")).forEach(function (a) {
    a.addEventListener("click", function () {
      try { localStorage.setItem("wasl-lang", a.getAttribute("href")); } catch (e) {}
    });
  });

  /* -------------------------------------------------------------- live demo */
  var DEMO = (DATA && DATA.demo) || {};
  var UI = (DATA && DATA.ui) || {};
  var dThread = document.getElementById("demo-thread");
  var dForm = document.getElementById("demo-form");
  var dInput = document.getElementById("demo-input");
  var dBook = document.getElementById("demo-book");
  var dTabs = [].slice.call(document.querySelectorAll(".dtab"));
  var dLang = LANG;
  var dTimers = [];
  var dBusy = false;

  function dStop() { dTimers.forEach(clearTimeout); dTimers = []; dBusy = false; }
  function dScroll() { if (dThread) dThread.scrollTop = dThread.scrollHeight; }
  function dBubble(role, text) {
    var el = document.createElement("div");
    el.className = "msg " + role;
    el.textContent = text;
    dThread.appendChild(el);
    dScroll();
    return el;
  }
  function dTyping() {
    var el = document.createElement("div");
    el.className = "msg a typing-msg";
    el.innerHTML = "<i></i><i></i><i></i>";
    dThread.appendChild(el);
    dScroll();
    return el;
  }
  function dNote(text) {
    var el = document.createElement("p");
    el.className = "demo-nomatch";
    el.textContent = text;
    dThread.appendChild(el);
    dScroll();
  }
  function dUi(key) {
    var pack = UI[dLang] || UI.en || {};
    return (pack.demo || {})[key] || "";
  }
  function dIntent(id) {
    var pack = DEMO[dLang];
    if (!pack) return null;
    var hit = (pack.intents || []).filter(function (x) { return x.id === id; })[0];
    return hit || null;
  }
  function dNorm(str) {
    var t = String(str || "").toLowerCase();
    try { t = t.replace(/[^\p{L}\p{N}]+/gu, " "); } catch (e) { t = t.replace(/[^a-z0-9\u0600-\u06FF]+/g, " "); }
    return " " + t.trim() + " ";
  }
  function dWords(str) {
    var n = dNorm(str).trim();
    return n ? n.split(/\s+/) : [];
  }
  function dMatch(text) {
    var q = dNorm(text);
    if (q.trim() === "") return null;
    var wc = dWords(text).length;
    var packs = [DEMO[dLang], DEMO.en, DEMO.ar, DEMO.fr].filter(Boolean);
    var best = null, bestScore = 0;
    for (var i = 0; i < packs.length; i++) {
      var kw = packs[i].kw || {};
      for (var id in kw) {
        if (!kw.hasOwnProperty(id)) continue;
        if (id === "greeting" && wc > 4) continue;
        var score = 0;
        for (var k = 0; k < kw[id].length; k++) {
          var word = dNorm(kw[id][k]).trim();
          if (!word) continue;
          if (word.replace(/\s/g, "").length < 3) continue;
          if (q.indexOf(" " + word + " ") >= 0) score += word.length;
        }
        if (score > bestScore) { bestScore = score; best = id; }
      }
    }
    return bestScore >= 3 ? best : null;
  }
  function dAsk(intentId, spoken) {
    var hit = dIntent(intentId);
    if (!hit) { dNote(dUi("nomatch")); return; }
    dStop();
    dBusy = true;
    dBubble("u", spoken || hit.q);
    var t = dTyping();
    dTimers.push(setTimeout(function () {
      if (t.parentNode) t.parentNode.removeChild(t);
      dBubble("a", hit.a);
      dBusy = false;
    }, reduce ? 0 : 420));
  }
  function dRunBooking() {
    var pack = DEMO[dLang];
    if (!pack || !(pack.booking || []).length) return;
    dStop();
    dBusy = true;
    var steps = pack.booking;
    var i = 0;
    (function next() {
      if (i >= steps.length) { dBusy = false; return; }
      var st = steps[i++];
      dBubble("u", st.q);
      var t = dTyping();
      dTimers.push(setTimeout(function () {
        if (t.parentNode) t.parentNode.removeChild(t);
        dBubble("a", st.a);
        dTimers.push(setTimeout(next, reduce ? 0 : 620));
      }, reduce ? 0 : 520));
    })();
  }

  if (dThread && DEMO[dLang]) {
    [].slice.call(document.querySelectorAll(".dchip")).forEach(function (b) {
      b.addEventListener("click", function () { if (!dBusy) dAsk(b.getAttribute("data-intent")); });
    });
    dTabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        dLang = tab.getAttribute("data-demo-lang") || LANG;
        dTabs.forEach(function (t) { t.setAttribute("aria-selected", String(t === tab)); });
        dStop();
        dThread.innerHTML = "";
        var pack = DEMO[dLang];
        if (pack && pack.intents && pack.intents[0]) dBubble("a", pack.intents[0].a);
      });
    });
    if (dForm) dForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (dBusy) return;
      var text = (dInput.value || "").trim();
      if (!text) return;
      var id = dMatch(text);
      dInput.value = "";
      if (id) { dAsk(id, text); return; }
      dBubble("u", text);
      /* only a real keyword of a recorded intent counts, never a shared common word */
      var best = null, bestScore = 0, bestHits = 0;
      var qwords = " " + dWords(text).join(" ") + " ";
      var packs = [DEMO[dLang], DEMO.en].filter(Boolean);
      for (var pi = 0; pi < packs.length; pi++) {
        var kwset = packs[pi].kw || {};
        for (var kid in kwset) {
          if (!kwset.hasOwnProperty(kid) || kid === "greeting") continue;
          var hits = 0, score = 0;
          for (var kk = 0; kk < kwset[kid].length; kk++) {
            var kwd = dNorm(kwset[kid][kk]).trim();
            if (!kwd || kwd.replace(/\s/g, "").length < 4) continue;
            if (qwords.indexOf(" " + kwd + " ") >= 0) { hits++; score += kwd.length; }
          }
          if (hits && (score > bestScore || (score === bestScore && hits > bestHits))) {
            bestScore = score; bestHits = hits; best = kid;
          }
        }
      }
      var closest = best && bestHits >= 1 && bestScore >= 4 ? dIntent(best) : null;
      if (closest) { dNote(dUi("closest") || ""); dBubble("a", closest.a); }
      else { dNote(dUi("nomatch")); }
      if (dUi("local")) dNote(dUi("local"));
    });
    if (dBook) dBook.addEventListener("click", function () { if (!dBusy) dRunBooking(); });
    var first = DEMO[dLang].intents[0];
    if (first) dBubble("a", first.a);
  }

  /* ------------------------------------------------------------ ROI calculator */
  var roiForm = document.getElementById("roi-form");
  if (roiForm) {
    var elEnq = document.getElementById("roi-enq");
    var elPrice = document.getElementById("roi-price");
    var elMissed = document.getElementById("roi-missed");
    var elCur = document.getElementById("roi-cur");
    var outB = document.getElementById("roi-bookings");
    var outM = document.getElementById("roi-money");
    var outY = document.getElementById("roi-year");
    var line1 = document.getElementById("roi-line1");
    var line2 = document.getElementById("roi-line2");
    var roiUi = (UI[LANG] || {}).roi || {};
    var WEEKS = 4.33;
    var LOCALE = { ar: "ar-MA", en: "en-GB", fr: "fr-FR" }[LANG] || "en-GB";
    var SYM = { MAD: "MAD", EUR: "€", USD: "$", GBP: "£", SAR: "SAR", AED: "AED" };

    function money(v, cur) {
      var n = Math.round(v);
      var s = n.toLocaleString(LOCALE);
      var sym = SYM[cur] || cur;
      return cur === "MAD" || cur === "SAR" || cur === "AED" ? s + " " + sym : sym + " " + s;
    }
    function clampField(el, lo, hi) {
      if (!el || el.value === "") return;
      var v = Number(el.value);
      if (isNaN(v)) return;
      if (v > hi) el.value = String(hi);
      else if (v < lo) el.value = String(lo);
    }
    function num(v) { return (Math.round(v * 10) / 10).toLocaleString(LOCALE); }
    function calc() {
      clampField(elEnq, 0, 2000);
      clampField(elPrice, 0, 100000);
      clampField(elMissed, 0, 100);
      var enq = Math.max(0, Number(elEnq.value) || 0);
      var price = Math.max(0, Number(elPrice.value) || 0);
      var missed = Math.min(100, Math.max(0, Number(elMissed.value) || 0));
      var cur = elCur.value;
      var bookings = enq * WEEKS * (missed / 100);
      var perMonth = bookings * price;
      outB.textContent = (Math.round(bookings * 10) / 10).toLocaleString(LOCALE);
      outM.textContent = money(perMonth, cur);
      outY.textContent = money(perMonth * 12, cur);
      function fml(s) { return '<span dir="ltr" style="unicode-bidi:isolate;display:inline-block">' + s + '</span>'; }
      line1.innerHTML = fml(num(enq) + " × 4.33 × " + num(missed) + "% = " + num(bookings)) + "  →  " + (roiUi.outBookings || "");
      line2.innerHTML = fml(num(bookings) + " × " + num(price) + " " + cur + " = " + money(perMonth, cur)) + "  →  " + (roiUi.outMoney || "");
    }
    ["input", "change"].forEach(function (ev) {
      roiForm.addEventListener(ev, function () { calc(); });
    });
    var savedCur = null;
    try { savedCur = localStorage.getItem("wasl-currency"); } catch (e) {}
    if (!savedCur) {
      var loc = (navigator.language || "en").toUpperCase();
      savedCur = loc.indexOf("MA") > -1 ? "MAD" : loc.indexOf("GB") > -1 ? "GBP" :
        loc.indexOf("US") > -1 ? "USD" : loc.indexOf("SA") > -1 ? "SAR" :
        loc.indexOf("AE") > -1 ? "AED" : "EUR";
    }
    elCur.value = savedCur;
    elCur.addEventListener("change", function () {
      try { localStorage.setItem("wasl-currency", elCur.value); } catch (e) {}
      calc();
    });
    calc();
  }

  /* --------------------------------------------------------- booking simulator */
  /* Baked plain values only: pre-formatted labels, a list of free times with a name attached. */
  (function () {
    var simForm = document.getElementById("sim-form");
    if (!simForm) return;
    var SL = (DATA && DATA.simData) || {};
    var sim = SL[LANG] || { s: [], d: [] };
    var simUi = (UI[LANG] || {}).sim || {};
    var elSvc = document.getElementById("sim-service");
    var elDay = document.getElementById("sim-day");
    var simFacts = document.getElementById("sim-facts");
    var simSlots = document.getElementById("sim-slots");
    var simNote = document.getElementById("sim-note");
    var simCount = document.getElementById("sim-count");
    var dayFmt = new Intl.DateTimeFormat({ ar: "ar-MA", en: "en-GB", fr: "fr-FR" }[LANG] || "en-GB",
      { weekday: "long", day: "numeric", month: "short" });

    function svcById(id) {
      return (sim.s || []).filter(function (x) { return String(x.v) === String(id); })[0];
    }
    function esc(t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

    (sim.s || []).forEach(function (x) {
      var o = document.createElement("option");
      o.value = x.v; o.textContent = x.t;
      elSvc.appendChild(o);
    });
    (sim.d || []).forEach(function (d, i) {
      var o = document.createElement("option");
      o.value = String(i);
      o.textContent = d.t ? dayFmt.format(new Date(d.t + "T12:00:00")) : "";
      elDay.appendChild(o);
    });
    var openIdx = (sim.d || []).map(function (d, i) { return d.c ? -1 : i; })
      .filter(function (i) { return i >= 0; })[0];
    if (openIdx >= 0) elDay.value = String(openIdx);

    function paintFacts(svc) {
      if (!svc) { simFacts.innerHTML = ""; return; }
      var rows = [];
      (svc.f || []).forEach(function (f) {
        if (Object.prototype.toString.call(f) === "[object Array]") {
          rows.push("<div><span>" + esc(f[0]) + "</span><b" + (f[2] ? ' dir="ltr"' : "") + ">" + esc(f[1]) + "</b></div>");
        } else {
          rows.push('<div class="wide">' + esc(f) + "</div>");
        }
      });
      simFacts.innerHTML = rows.join("");
    }

    function paintSlots() {
      var svc = svcById(elSvc.value);
      var day = (sim.d || [])[Number(elDay.value)] || null;
      paintFacts(svc);
      simSlots.innerHTML = "";
      simNote.textContent = "";
      simCount.textContent = "";
      if (!svc || !day) { simNote.textContent = simUi.empty || ""; return; }
      if (day.c) { simNote.textContent = day.n || simUi.closed || ""; simCount.textContent = "0"; return; }
      var list = ((day.x || {})[svc.v]) || [];
      simCount.textContent = String(list.length);
      if (!list.length) { simNote.textContent = day.n || simUi.full || ""; return; }
      list.forEach(function (pair) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "slot"; b.textContent = pair[0];
        b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", function () {
          [].slice.call(simSlots.children).forEach(function (c) {
            c.classList.remove("on"); c.setAttribute("aria-pressed", "false");
          });
          b.classList.add("on");
          b.setAttribute("aria-pressed", "true");
          simNote.textContent = pair[0] + " " + (simUi.with || "") + " " + pair[1] +
            (simUi.picked ? " \u00b7 " + simUi.picked : "");
        });
        simSlots.appendChild(b);
      });
      simNote.textContent = simUi.pickHint || "";
    }

    simForm.addEventListener("change", paintSlots);
    paintSlots();
  })();

  /* --------------------------------------------------------------- the videos */
  [].slice.call(document.querySelectorAll(".vid")).forEach(function (fig) {
    var v = fig.querySelector("video");
    var cover = fig.querySelector(".vid-cover");
    if (!v) return;
    var fail = function () { fig.classList.add("novideo"); };
    v.addEventListener("error", fail);
    v.addEventListener("loadeddata", function () { fig.classList.add("hasvideo"); });
    v.addEventListener("loadedmetadata", function () { fig.classList.add("hasvideo"); });
    if (cover) cover.addEventListener("click", function () {
      if (fig.classList.contains("novideo")) return;
      v.play();
      fig.classList.add("playing");
    });
    v.addEventListener("pause", function () { fig.classList.remove("playing"); });
    /* a file that is not there yet must not look like a broken player */
    if (v.error) fail();
  });


  /* ------------------------------------------------------- activity library */
  var libQ = document.getElementById("lib-q");
  var libGrid = document.getElementById("lib-grid");
  if (libQ && libGrid) {
    var libCount = document.getElementById("lib-count");
    var libCards = [].slice.call(libGrid.children);
    var libTotal = libCards.length;
    var libLabel = libCount ? (libCount.getAttribute("data-label") || "") : "";
    var libApply = function () {
      var q = libQ.value.trim().toLowerCase();
      var shown = 0;
      libCards.forEach(function (c) {
        var hit = !q || (c.getAttribute("data-q") || "").indexOf(q) > -1;
        c.hidden = !hit;
        if (hit) shown++;
      });
      if (libCount) libCount.textContent = shown + " / " + libTotal + " " + libLabel;
    };
    libQ.addEventListener("input", libApply);
    libApply();
  }

  /* ------------------------------------------- shareable answer + receipt */
  var SD = {};
  try { SD = JSON.parse(document.getElementById("site-data").textContent) || {}; } catch (e) { SD = {}; }
  var sharePair = (SD.shareLabels || {})[LANG] || ["Copy a link to this answer", "Link copied"];

  var dForm2 = document.getElementById("demo-form");
  var dInput2 = document.getElementById("demo-input");
  var dThread2 = document.getElementById("demo-thread");
  if (dForm2 && dInput2) {
    var linkBtn = document.createElement("button");
    linkBtn.type = "button";
    linkBtn.className = "demo-link";
    linkBtn.id = "demo-link";
    linkBtn.textContent = sharePair[0];
    dForm2.appendChild(linkBtn);
    var lastQuestion = function () {
      var u = dThread2 ? dThread2.querySelectorAll(".msg.u") : [];
      return u.length ? (u[u.length - 1].textContent || "").trim() : "";
    };
    linkBtn.addEventListener("click", function () {
      var q = lastQuestion();
      if (!q) { dInput2.focus(); return; }
      var url = location.origin + location.pathname + "?q=" + encodeURIComponent(q);
      var done = function () {
        linkBtn.textContent = sharePair[1];
        setTimeout(function () { linkBtn.textContent = sharePair[0]; }, 2200);
      };
      var fallback = function (t) {
        try {
          var ta = document.createElement("textarea");
          ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
          document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
        } catch (e) {}
      };
      done();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try { navigator.clipboard.writeText(url).catch(function () { fallback(url); }); } catch (e) { fallback(url); }
      } else { fallback(url); }
    });
    var preset = null;
    try { preset = new URLSearchParams(location.search).get("q"); } catch (e) { preset = null; }
    if (preset) {
      dInput2.value = preset;
      dForm2.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    }
  }

  var doneBox = document.getElementById("order-done");
  var actions = document.querySelector(".order-actions");
  if (doneBox && actions) {
    var pdfBtn = document.createElement("button");
    pdfBtn.type = "button";
    pdfBtn.id = "o-pdf";
    pdfBtn.textContent = "PDF";
    actions.appendChild(pdfBtn);
    var OL = (SD.orderLabels || {})[LANG] || {};
    var receipt = document.createElement("div");
    receipt.id = "receipt";
    receipt.hidden = false;
    document.body.appendChild(receipt);
    var buildReceipt = function () {
      var list = [];
      try { list = JSON.parse(localStorage.getItem("agent-studio-orders-v1") || "[]"); } catch (e) { list = []; }
      var o = list[list.length - 1];
      if (!o) return null;
      var rows = [[OL.ref || "Order", o.ref], [OL.plan || "Edition", o.planName], [OL.total || "Total", o.total],
                  [OL.name || "Name", o.name], [OL.email || "Email", o.email], [OL.phone || "Phone", o.phone],
                  [OL.business || "Business", o.business], [OL.notes || "Notes", o.notes]];
      return '<h1>' + (OL.doneTitle || "Your order is recorded") + '</h1>' +
        rows.filter(function (r) { return r[1]; }).map(function (r) {
          return '<div class="r-row"><span>' + r[0] + '</span><b>' + String(r[1]).replace(/[<>&]/g, "") + '</b></div>';
        }).join("") +
        ((OL.stateOffTitle || OL.stateOffBody) ? '<p class="r-note">' + (OL.stateOffTitle || "") + '. ' + (OL.stateOffBody || "") + '</p>' : '');
    };
    pdfBtn.addEventListener("click", function () {
      var html = buildReceipt();
      if (!html) return;
      receipt.innerHTML = html;
      window.print();
    });
  }

  /* ------------------------------------------------------------ video chapters */
  [].slice.call(document.querySelectorAll(".vch")).forEach(function (b) {
    b.addEventListener("click", function () {
      var fig = b.closest(".vid");
      var v = fig ? fig.querySelector("video") : null;
      if (!v) return;
      var t = Number(b.getAttribute("data-t")) || 0;
      var go = function () { try { v.currentTime = t; } catch (e) {} v.play(); };
      if (v.readyState >= 1) go(); else v.addEventListener("loadedmetadata", go, { once: true });
      fig.classList.add("playing");
    });
  });

  /* --------------------------------------------------------- configurator */
  /* Counts only. No item name, no field name, no builder and no file on this page. */
  (function () {
    var box = document.getElementById("cfg-data");
    var sel = document.getElementById("cfg-act");
    var list = document.getElementById("cfg-items");
    var rows = document.getElementById("cfg-rows");
    var count = document.getElementById("cfg-count");
    if (!box || !sel || !list || !rows) return;
    var D, LBL = {};
    try { D = JSON.parse(box.textContent); } catch (e) { return; }
    try { LBL = (JSON.parse(document.getElementById("site-data").textContent).cfgLabels || {})[LANG] || {}; } catch (e) { LBL = {}; }
    var KN = D.kindNames || {}, MEAN = LBL.mean || {}, current = null, chosen = {};
    D.acts.forEach(function (a) {
      var o = document.createElement("option");
      o.value = a.id; o.textContent = a.name; sel.appendChild(o);
    });
    function build() {
      list.innerHTML = ""; rows.innerHTML = ""; chosen = {};
      current.kinds.forEach(function (r) {
        chosen[r.k] = (r.base && r.base > 0) ? Math.min(r.base, r.total) : (r.total ? 1 : 0);
        var nm = KN[r.k] || r.k;
        var s = document.createElement("div");
        s.className = "cst"; s.setAttribute("data-k", r.k);
        var l = document.createElement("span");
        l.className = "cst-l"; l.textContent = nm;
        var h = document.createElement("span");
        h.className = "cst-h"; h.textContent = "/ " + r.total;
        var c = document.createElement("span");
        c.className = "cst-c";
        var minus = document.createElement("button");
        minus.type = "button"; minus.className = "cst-b"; minus.textContent = "\u2212";
        minus.setAttribute("data-d", "-1"); minus.setAttribute("aria-label", "\u2212 " + nm);
        var num = document.createElement("b"); num.textContent = "0";
        var plus = document.createElement("button");
        plus.type = "button"; plus.className = "cst-b"; plus.textContent = "+";
        plus.setAttribute("data-d", "1"); plus.setAttribute("aria-label", "+ " + nm);
        c.appendChild(minus); c.appendChild(num); c.appendChild(plus);
        s.appendChild(l); s.appendChild(h); s.appendChild(c);
        list.appendChild(s);
        var row = document.createElement("div");
        row.className = "cfr"; row.setAttribute("data-k", r.k);
        row.innerHTML = '<div class="cfr-top"><b></b><span class="cfr-n"><b>0</b><i>/ ' + r.total + '</i></span></div>' +
                        '<div class="cfr-bar"><i></i></div><p class="cfr-m"></p>';
        row.querySelector(".cfr-top b").textContent = nm;
        row.querySelector(".cfr-m").textContent = MEAN[r.k] || "";
        rows.appendChild(row);
      });
      paint();
    }
    function paint() {
      var added = 0, kept = 0;
      current.kinds.forEach(function (r) {
        var n = chosen[r.k] || 0;
        var base = Math.min(n, r.base || 0);
        kept += base; added += n - base;
        var s = list.querySelector('.cst[data-k="' + r.k + '"]');
        if (s) { s.querySelector("b").textContent = n; s.className = "cst" + (n ? " on" : ""); }
        var row = rows.querySelector('.cfr[data-k="' + r.k + '"]');
        if (row) {
          row.querySelector(".cfr-n b").textContent = n;
          row.querySelector(".cfr-bar i").style.width = (r.total ? Math.round(n * 100 / r.total) : 0) + "%";
          row.className = "cfr" + (n ? " on" : "");
        }
      });
      if (!added && !kept) { count.textContent = LBL.empty || ""; return; }
      count.innerHTML = "<bdi>" + added + "</bdi> " + (LBL.added || "") + " \u00b7 <bdi>" + kept + "</bdi> " + (LBL.kept || "");
    }
    list.addEventListener("click", function (ev) {
      var b = ev.target.closest ? ev.target.closest(".cst-b") : null;
      if (!b) return;
      var host = b.closest(".cst");
      var k = host.getAttribute("data-k"), d = Number(b.getAttribute("data-d")), total = 0;
      current.kinds.forEach(function (r) { if (r.k === k) total = r.total; });
      chosen[k] = Math.max(0, Math.min(total, (chosen[k] || 0) + d));
      paint();
    });
    function pick(id) {
      current = null;
      D.acts.forEach(function (a) { if (a.id === id) current = a; });
      if (!current) return;
      build();
    }
    sel.addEventListener("change", function () { pick(sel.value); });
    if (D.acts.length) pick(D.acts[0].id);
  })();
})();

/* per-agent capability language switch: no reload, one card at a time */
document.addEventListener('click', function (e) {
  var btn = e.target.closest ? e.target.closest('.agent .lang-btn') : null;
  if (!btn) return;
  var card = btn.closest('.agent');
  var lang = btn.getAttribute('data-lang');
  card.querySelectorAll('.lang-btn').forEach(function (b) {
    var on = b === btn;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  card.querySelectorAll('.agent-caps').forEach(function (u) {
    u.hidden = u.getAttribute('data-lang') !== lang;
  });
});

/* ---- 100-activity library: filter, detail panel, per-activity language ---- */
(function () {
  var dataEl = document.getElementById("lib-data");
  var uiEl = document.getElementById("lib-ui");
  if (!dataEl || !uiEl) return;
  var DATA = JSON.parse(dataEl.textContent);
  var UI = JSON.parse(uiEl.textContent);
  var pageLang = document.documentElement.lang || "ar";
  var byId = {};
  DATA.activities.forEach(function (a) { byId[a.id] = a; });
  var dialog = document.getElementById("lib-dialog");
  var panel = document.getElementById("lib-panel");
  var q = document.getElementById("lib-q");
  var sel = document.getElementById("lib-type");
  var countEl = document.getElementById("lib-count");
  var cards = [].slice.call(document.querySelectorAll(".lib-card"));
  var lang = pageLang;
  var current = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function t(key) { var u = UI[lang] || UI.en || {}; return u[key] || ""; }
  function lbl(kind) { var u = UI[lang] || {}; return (u.kinds || {})[kind] || kind; }

  function count(n) {
    if (n === 0) return 0;
    for (var i = 0; i < cards.length; i++) if (!cards[i].hidden) n--;
    return n;
  }
  function filter() {
    var text = (q && q.value || "").trim().toLowerCase();
    var type = sel && sel.value || "";
    var shown = 0;
    cards.forEach(function (c) {
      var ok = (!text || (c.getAttribute("data-q") || "").indexOf(text) >= 0) &&
               (!type || c.getAttribute("data-type") === type);
      c.hidden = !ok;
      if (ok) shown++;
    });
    if (countEl) countEl.textContent = shown + " " + (countEl.getAttribute("data-label") || "");
  }

  function priceCell(s) {
    if (s.unit === "percent") {
      return esc(s.price_percent) + "% " + esc((s.basis || {})[lang] || "");
    }
    return esc(s.price_mad);
  }

  function render() {
    if (!current) return;
    var a = current;
    var u = UI[lang] || UI.en || {};
    var nm = (a.name || {})[lang] || a.id;
    var tl = (a.type_label || {})[lang] || a.type || "";
    var html = "";
    html += '<div class="lib-head"><div><h3>' + esc(nm) + '</h3><span class="lib-sub">' + esc(tl) + "</span></div>" +
      '<div style="display:flex;gap:8px;align-items:center">' +
      '<div class="lib-langs">' +
      ["ar", "en", "fr"].map(function (lg) {
        return '<button type="button" class="lib-lang" data-lang="' + lg + '" aria-pressed="' +
          (lg === lang ? "true" : "false") + '">' + (lg === "ar" ? "العربية" : lg === "en" ? "English" : "Français") + "</button>";
      }).join("") +
      '</div><button type="button" class="lib-close" aria-label="' + esc(u.close || "Close") + '">×</button></div></div>';
    html += '<p class="lib-desc">' + esc((a.description || {})[lang] || "") + "</p>";
    html += '<p class="lib-note">' + esc(u.currencyLine || "") + "</p>";

    var svcs = a.services || [];
    if (svcs.length) {
      html += '<div class="lib-sec"><h4>' + esc(u.services || "Services") + "</h4>";
      svcs.forEach(function (s) {
        var d = s.duration_min ? '<span class="dur">' + esc(s.duration_min) + " " + esc(u.min || "min") + "</span>" : "";
        html += '<div class="lib-row"><span class="nm">' + esc((s.name || {})[lang] || "") + d +
          '</span><span class="pr">' + priceCell(s) + "</span></div>";
      });
      if (a.price_note) html += '<p class="lib-note">' + esc(a.price_note[lang] || "") + "</p>";
      html += "</div>";
    }

    var hrs = a.hours || {};
    if (Object.keys(hrs).length) {
      html += '<div class="lib-sec"><h4>' + esc(u.hours || "Hours") + '</h4><div class="lib-hours">';
      (DATA.week_days || []).forEach(function (d) {
        var spans = hrs[d];
        var txt = spans && spans.length
          ? spans.map(function (r) { return esc(r[0]) + " – " + esc(r[1]); }).join(" · ")
          : esc(u.closed || "Closed");
        html += '<span class="d">' + esc((u.days || {})[d] || d) + '</span><span class="t">' + txt + "</span>";
      });
      html += "</div></div>";
    }

    function qa(title, rows, kq, ka) {
      if (!rows || !rows.length) return "";
      var out = '<div class="lib-sec"><h4>' + esc(title) + "</h4>";
      rows.forEach(function (r) {
        out += '<div class="lib-qa"><b>' + esc((r[kq] || {})[lang] || "") + "</b><span>" +
          esc((r[ka] || {})[lang] || "") + "</span></div>";
      });
      return out + "</div>";
    }
    html += qa(u.questions || "Questions", a.questions, "q", "a");
    html += qa(u.faq || "FAQ", a.faqs, "q", "a");
    html += qa(u.roles || "Team roles", a.roles, "role", "duty");
    html += qa(u.complaints || "Complaints", a.complaints, "pattern", "handling");

    panel.innerHTML = html;
    var cl = panel.querySelector(".lib-close");
    if (cl) cl.addEventListener("click", function () { dialog.close(); });
    [].forEach.call(panel.querySelectorAll(".lib-lang"), function (b) {
      b.addEventListener("click", function () { lang = b.getAttribute("data-lang"); render(); });
    });
    if (dialog.scrollTo) dialog.scrollTo(0, 0);
  }

  cards.forEach(function (c) {
    c.addEventListener("click", function () {
      current = byId[c.getAttribute("data-id")];
      if (!current) return;
      lang = pageLang;
      render();
      if (dialog && dialog.showModal) dialog.showModal(); else if (dialog) dialog.setAttribute("open", "");
      panel.setAttribute("tabindex", "-1");
      try { panel.focus({ preventScroll: true }); } catch (e) { panel.focus(); }
    });
  });
  if (dialog) dialog.addEventListener("click", function (ev) { if (ev.target === dialog) dialog.close(); });
  if (q) q.addEventListener("input", filter);
  if (sel) sel.addEventListener("change", filter);
  filter();
})();

/* -------------------------------------------- agent and language video switcher */
(function () {
  var fig = document.getElementById("vid-player");
  if (!fig) return;
  var video = fig.querySelector("video");
  var poster = fig.querySelector(".vid-poster");
  var coverB = fig.querySelector(".vid-cover b");
  var capAgent = document.getElementById("vid-cap-agent");
  var capLang = document.getElementById("vid-cap-lang");
  var chapters = [].slice.call(document.querySelectorAll('[id^="vid-chapters"]'));
  var agentBtns = [].slice.call(document.querySelectorAll(".vagent"));
  var langBtns = [].slice.call(document.querySelectorAll(".vlang"));
  if (!video || !agentBtns.length || !langBtns.length) return;
  var state = { agent: fig.getAttribute("data-agent") || "booking",
                lang: fig.getAttribute("data-lang") || "ar" };

  function label(btn) { return (btn.textContent || "").trim(); }

  function render() {
    var aBtn = agentBtns.filter(function (b) { return b.getAttribute("data-agent") === state.agent; })[0];
    var lBtn = langBtns.filter(function (b) { return b.getAttribute("data-lang") === state.lang; })[0];
    var aName = aBtn ? label(aBtn) : state.agent;
    var lName = lBtn ? label(lBtn) : state.lang;
    var src = "assets/media/" + state.agent + "-" + state.lang + ".mp4";
    var pic = "assets/img/" + state.agent + "-" + state.lang + ".jpg";

    fig.classList.remove("hasvideo", "novideo", "playing");
    try { video.pause(); } catch (e) {}
    video.setAttribute("src", src);
    video.setAttribute("poster", pic);
    if (poster) poster.setAttribute("src", pic);
    if (coverB) coverB.textContent = aName + " \u00b7 " + lName;
    if (capAgent) capAgent.textContent = aName;
    if (capLang) capLang.textContent = lName;
    chapters.forEach(function (c) {
      c.hidden = state.agent !== "booking" || c.getAttribute("data-lang") !== state.lang;
    });
    if (poster) poster.style.visibility = "hidden";
    fig.setAttribute("data-agent", state.agent);
    fig.setAttribute("data-lang", state.lang);
    try { video.load(); } catch (e) {}
  }

  function pick(list, attr, value) {
    list.forEach(function (b) {
      var on = b.getAttribute(attr) === value;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.setAttribute("tabindex", on ? "0" : "-1");
    });
  }

  function wire(list, attr, key) {
    list.forEach(function (b) {
      b.addEventListener("click", function () {
        state[key] = b.getAttribute(attr);
        pick(list, attr, state[key]);
        render();
      });
    });
    var box = list[0] && list[0].parentNode;
    if (!box) return;
    box.addEventListener("keydown", function (ev) {
      var i = list.indexOf(document.activeElement);
      if (i < 0) return;
      var step = (ev.key === "ArrowRight" || ev.key === "ArrowDown") ? 1
               : (ev.key === "ArrowLeft" || ev.key === "ArrowUp") ? -1 : 0;
      if (!step) return;
      ev.preventDefault();
      var next = list[(i + step + list.length) % list.length];
      next.focus();
      next.click();
    });
  }

  if (poster) {
    poster.addEventListener("load", function () { poster.style.visibility = ""; });
    poster.addEventListener("error", function () { poster.style.visibility = "hidden"; });
  }

  pick(agentBtns, "data-agent", state.agent);
  pick(langBtns, "data-lang", state.lang);
  wire(agentBtns, "data-agent", "agent");
  wire(langBtns, "data-lang", "lang");
  render();
})();
