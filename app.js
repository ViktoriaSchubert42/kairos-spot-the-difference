// Spot the difference – web version of the Kairos in-app skill.
// Same rules as the app (SpotTheDifferencesTaskPage.dart):
//  * upper picture = original, lower picture = modified; you tap the lower one
//  * a tap counts if it is within 30 screen pixels (x and y) of a difference
//  * each found difference gets a coloured dot; all 5 -> congratulations,
//    puzzle is marked finished
//  * the start button opens a random unfinished puzzle; when all are finished,
//    all are reset (selectRandomIDFromUncompletedSTDPuzzles)
// Web additions: the picture number is shown above the game, a number field on the
// start page opens a given picture, and "Next picture" goes to the next number
// (after the last one it starts again at 1).
// Progress and language are kept in this browser (localStorage).
(() => {
  "use strict";

  const SRC = 2077;          // pixel size of the original pictures (xloc/yloc are in this space)
  const HIT = 30;            // tolerance in CSS pixels, as in the app
  const COLORS = ["#8BC34A", "#F44336", "#FFEB3B", "#2196F3", "#FF9800"]; // lightGreen, red, yellow, blue, orange

  const TEXT = {
    Deutsch: {
      privacyLink: "Datenschutz",
      impressumLink: "Impressum",
      title: "Fehlersuchbilder",
      explain: "Bei zwei sehr, sehr ähnlichen Bildern müssen jeweils 5 Unterschiede gefunden werden. Dazu tippst du im unteren Bild auf die Stellen, die sich vom oberen unterscheiden. Sind alle 5 Unterschiede gefunden, kommt ein neues, zufälliges Motiv. Zum Beenden einfach auf den Zurück-Pfeil tippen.",
      startBtn: "🏞️ Fehlersuchbilder starten",
      headline: "Finde 5 Unterschiede!",
      next: "Nächstes Bild",
      congrats: "Gratulation, Du hast alle 5 Unterschiede gefunden!",
      progress: (d, n) => `${d} von ${n} Bildern gelöst`,
      pickLabel: "Bild Nr.",
      go: "Los",
      setOf: (i, n) => `Bild ${i} von ${n}`,
      badNumber: (n) => `Bitte eine Zahl von 1 bis ${n} eingeben.`,
    },
    English: {
      privacyLink: "Privacy",
      impressumLink: "Imprint",
      title: "Spot the differences",
      explain: "Find 5 differences between two very, very similar pictures. Tap the spots in the lower picture that differ from the upper one. Once all 5 differences are found, a new, random picture comes up. To stop, simply tap the back arrow.",
      startBtn: "🏞️ Start 'Spot the differences'",
      headline: "Spot the 5 differences!",
      next: "Next picture",
      congrats: "Congratulations, you found all 5 differences!",
      progress: (d, n) => `${d} of ${n} pictures solved`,
      pickLabel: "Picture no.",
      go: "Go",
      setOf: (i, n) => `Picture ${i} of ${n}`,
      badNumber: (n) => `Please enter a number from 1 to ${n}.`,
    },
    "Français": {
      privacyLink: "Confidentialité",
      impressumLink: "Mentions légales",
      title: "Trouve les différences",
      explain: "Il s'agit de trouver 5 différences entre deux images très, très similaires. Touche les endroits de l'image du bas qui diffèrent de celle du haut. Une fois les 5 différences trouvées, une nouvelle image aléatoire apparaît. Pour arrêter, touche simplement la flèche de retour.",
      startBtn: "🏞️ Démarrer les images de recherche d'erreurs",
      headline: "Trouve les 5 différences!",
      next: "Image suivante",
      congrats: "Félicitations, tu as trouvé les 5 différences!",
      progress: (d, n) => `${d} images sur ${n} résolues`,
      pickLabel: "Image n°",
      go: "OK",
      setOf: (i, n) => `Image ${i} sur ${n}`,
      badNumber: (n) => `Saisis un nombre de 1 à ${n}.`,
    },
    "Español": {
      privacyLink: "Privacidad",
      impressumLink: "Aviso legal",
      title: "Encuentra las diferencias",
      explain: "Se trata de encontrar 5 diferencias entre dos imágenes muy, muy similares. Toca los puntos de la imagen inferior que difieren de la superior. Una vez encontradas las 5 diferencias, aparece una nueva imagen aleatoria. Para parar, simplemente toca la flecha de retroceso.",
      startBtn: "🏞️ Iniciar 'Encuentra las diferencias'",
      headline: "Encuentra las 5 diferencias",
      next: "Siguiente imagen",
      congrats: "Enhorabuena, has encontrado las 5 diferencias!",
      progress: (d, n) => `${d} de ${n} imágenes resueltas`,
      pickLabel: "Imagen n.º",
      go: "Ir",
      setOf: (i, n) => `Imagen ${i} de ${n}`,
      badNumber: (n) => `Introduce un número del 1 al ${n}.`,
    },
    Nederlands: {
      privacyLink: "Privacy",
      impressumLink: "Impressum",
      title: "Zoek de verschillen",
      explain: "Zoek 5 verschillen tussen twee zeer, zeer vergelijkbare afbeeldingen. Tik in de onderste afbeelding op de plekken die verschillen van de bovenste. Zodra alle 5 verschillen gevonden zijn, verschijnt een nieuwe, willekeurige afbeelding. Om te stoppen tik je gewoon op de terug-pijl.",
      startBtn: "🏞️ Begin met 'Zoek de verschillen'",
      headline: "Zoek de 5 verschillen!",
      next: "Volgende afbeelding",
      congrats: "Gefeliciteerd, je hebt alle 5 verschillen gevonden!",
      progress: (d, n) => `${d} van ${n} afbeeldingen opgelost`,
      pickLabel: "Afbeelding nr.",
      go: "Ga",
      setOf: (i, n) => `Afbeelding ${i} van ${n}`,
      badNumber: (n) => `Voer een getal van 1 tot ${n} in.`,
    },
  };

  // ---------- small storage helpers (storage can be unavailable, e.g. private mode) ----------
  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
      catch { return fallback; }
    },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } },
  };

  const $ = (id) => document.getElementById(id);
  const startPage = $("start"), gamePage = $("game");
  const imgRaw = $("imgRaw"), imgMod = $("imgMod"), picBottom = $("picBottom");
  const dots = $("dots"), dialog = $("dialog"), langSel = $("lang");

  let puzzles = [];
  let current = null;          // puzzle object
  let found = [];              // booleans per difference
  let solved = false;
  let ready = false;           // both images loaded
  let upcoming = null;         // next puzzle by number (its images are preloaded)

  // ---------- language ----------
  function detectLanguage() {
    const saved = store.get("lang", null);
    if (saved && TEXT[saved]) return saved;
    const map = { de: "Deutsch", en: "English", fr: "Français", es: "Español", nl: "Nederlands" };
    for (const l of navigator.languages || [navigator.language || ""]) {
      const hit = map[(l || "").slice(0, 2).toLowerCase()];
      if (hit) return hit;
    }
    return "Deutsch"; // app default
  }
  let lang = detectLanguage();

  function t(key) { return TEXT[lang][key]; }

  function applyLanguage() {
    document.documentElement.lang = { Deutsch: "de", English: "en", "Français": "fr", "Español": "es", Nederlands: "nl" }[lang];
    document.querySelectorAll("[data-t]").forEach((el) => { el.textContent = t(el.dataset.t); });
    document.title = "Kairos – " + t("title");
    langSel.value = lang;
    updateProgressNote();
    if (current) updateSetNo();
    if (!$("pickHint").hidden) $("pickHint").textContent = puzzles.length ? t("badNumber")(puzzles.length) : "";
  }

  langSel.addEventListener("change", () => {
    lang = langSel.value;
    store.set("lang", lang);
    applyLanguage();
  });

  // ---------- progress ----------
  function finishedSet() { return new Set(store.get("finished", [])); }
  function markFinished(id) {
    const s = finishedSet(); s.add(id); store.set("finished", [...s]);
  }
  function updateProgressNote() {
    if (!puzzles.length) return;
    const done = puzzles.filter((p) => finishedSet().has(p.id)).length;
    $("progressNote").textContent = t("progress")(done, puzzles.length);
  }

  // Random unfinished puzzle (not the one on screen); resets when everything is finished.
  function pickRandom(excludeId) {
    let fin = finishedSet();
    let open = puzzles.filter((p) => !fin.has(p.id) && p.id !== excludeId);
    if (!open.length) {
      const anyOpen = puzzles.some((p) => !fin.has(p.id));
      if (!anyOpen) { store.set("finished", []); fin = new Set(); }
      open = puzzles.filter((p) => !fin.has(p.id) && p.id !== excludeId);
      if (!open.length) open = puzzles.filter((p) => p.id !== excludeId);
      if (!open.length) open = puzzles;
    }
    return open[Math.floor(Math.random() * open.length)];
  }

  // Next picture by number; after the last one, back to the first.
  function nextInOrder(p) {
    const i = puzzles.indexOf(p);
    return puzzles[(i + 1) % puzzles.length];
  }

  function updateSetNo() { $("setNo").textContent = t("setOf")(current.id, puzzles.length); }

  function imgUrl(p, kind) { return `img/${p.pic}_${kind}.webp`; }

  function preload(p) {
    if (!p) return;
    for (const kind of ["raw", "modified"]) { const i = new Image(); i.src = imgUrl(p, kind); }
  }

  // ---------- game ----------
  function renderDots() {
    dots.innerHTML = "";
    found.forEach((f, i) => {
      const s = document.createElement("span");
      if (f) { s.style.background = COLORS[i]; s.style.borderColor = "#000"; }
      dots.appendChild(s);
    });
  }

  function showPuzzle(p) {
    current = p;
    found = p.locs.map(() => false);
    solved = false;
    ready = false;
    picBottom.querySelectorAll(".marker").forEach((m) => m.remove());
    renderDots();
    updateSetNo();

    let loaded = 0;
    for (const img of [imgRaw, imgMod]) {
      img.classList.remove("loaded");
      img.onload = () => { img.classList.add("loaded"); if (++loaded === 2) ready = true; };
    }
    imgRaw.src = imgUrl(p, "raw");
    imgMod.src = imgUrl(p, "modified");

    upcoming = nextInOrder(p);
    preload(upcoming);
  }

  function addMarker(i) {
    const m = document.createElement("div");
    m.className = "marker";
    m.style.left = (current.locs[i][0] / SRC * 100) + "%";
    m.style.top = (current.locs[i][1] / SRC * 100) + "%";
    m.style.background = COLORS[i];
    picBottom.appendChild(m);
  }

  picBottom.addEventListener("pointerdown", (e) => {
    if (!current || solved || !ready) return;
    const r = picBottom.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    // Only the nearest not-yet-found difference within HIT is marked,
    // so one tap never marks two differences that lie close together.
    let hit = -1, best = Infinity;
    current.locs.forEach(([lx, ly], i) => {
      if (found[i]) return;
      const px = lx / SRC * r.width, py = ly / SRC * r.height;
      if (Math.abs(px - x) > HIT || Math.abs(py - y) > HIT) return;
      const dist = (px - x) ** 2 + (py - y) ** 2;
      if (dist < best) { best = dist; hit = i; }
    });
    if (hit >= 0) { found[hit] = true; addMarker(hit); }
    renderDots();
    if (found.every(Boolean)) {
      solved = true;
      markFinished(current.id);
      setTimeout(() => { dialog.hidden = false; $("okBtn").focus(); }, 300);
    }
  });

  $("okBtn").addEventListener("click", () => { dialog.hidden = true; });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.hidden = true; });

  $("nextBtn").addEventListener("click", () => {
    showPuzzle(upcoming || nextInOrder(current));
    window.scrollTo(0, 0);
  });

  // ---------- navigation (back button / browser back) ----------
  function openGame(p) {
    if (!p) return;
    startPage.hidden = true;
    gamePage.hidden = false;
    history.pushState({ page: "game" }, "");
    showPuzzle(p);
    window.scrollTo(0, 0);
  }
  function openStart() {
    dialog.hidden = true;
    gamePage.hidden = true;
    startPage.hidden = false;
    updateProgressNote();
  }
  $("startBtn").addEventListener("click", () => { if (puzzles.length) openGame(pickRandom(null)); });

  // Open a picture by its number.
  const pickNum = $("pickNum"), pickHint = $("pickHint");
  $("pickForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!puzzles.length) return;
    const n = Number(pickNum.value);
    const p = puzzles.find((q) => q.id === n);
    if (!p) {
      pickHint.hidden = false;
      pickHint.textContent = t("badNumber")(puzzles.length);
      pickNum.focus();
      return;
    }
    pickHint.hidden = true;
    pickNum.blur();
    openGame(p);
  });
  pickNum.addEventListener("input", () => { pickHint.hidden = true; });
  $("backBtn").addEventListener("click", () => history.back());
  window.addEventListener("popstate", () => openStart());

  // ---------- init ----------
  applyLanguage();
  fetch("puzzles.json", { cache: "no-cache" })
    .then((r) => r.json())
    .then((data) => {
      puzzles = data;
      // drop progress entries of puzzles that no longer exist
      const ids = new Set(puzzles.map((p) => p.id));
      store.set("finished", [...finishedSet()].filter((id) => ids.has(id)));
      pickNum.max = Math.max(...ids);
      pickNum.placeholder = `1–${Math.max(...ids)}`;
      updateProgressNote();
    })
    .catch(() => { $("progressNote").textContent = "puzzles.json could not be loaded."; });
})();
