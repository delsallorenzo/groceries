import { inOrder, sameName, asText, bullets, noteLines, entries, asEntry } from "./rules.js";

const $ = id => document.getElementById(id);
const read = (key, empty) => { try { return JSON.parse(localStorage.getItem(key)) ?? empty; } catch { return empty; } };

let items = read("items", []);
let notes = read("notes", "");
let pending = read("pending", {});  // { id: changes } not yet confirmed by the server; the notes are under "notes"
let edits = 0, sending = null, editing = false;

function el(tag, props = {}, ...children) {
  const { data, aria, ...rest } = props, node = Object.assign(document.createElement(tag), rest);
  for (const k in data) node.dataset[k] = data[k];
  for (const k in aria) node.setAttribute("aria-" + k, aria[k]);
  node.append(...children);
  return node;
}

let errorTimer;
function error(msg) {
  $("error").textContent = msg;
  clearTimeout(errorTimer);
  errorTimer = setTimeout(() => $("error").textContent = "", 5000);
}

/* ---------- server ---------- */

async function call(method, path, body) {
  const r = await fetch("/api" + path, { method, body: body && JSON.stringify(body), headers: { "content-type": "application/json" } });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== "/login") { $("login").hidden = false; $("app").hidden = true; }
  if (!r.ok) throw Object.assign(new Error(data.error ?? "Server error"), { status: r.status });
  return data;
}

function store() {
  localStorage.setItem("items", JSON.stringify(items));
  localStorage.setItem("notes", JSON.stringify(notes));
  localStorage.setItem("pending", JSON.stringify(pending));
}

// List changes show at once and are kept until the server has them, so the shop's bad signal loses nothing.
function change(...pairs) {
  for (const [item, patch] of pairs) {
    Object.assign(item, patch);
    pending[item.id] = { ...pending[item.id], ...patch };
  }
  edits++;
  store(); render(); flush();
}

const flush = () => sending ??= send().finally(() => { sending = null; state(); });
async function send() {
  for (let id; (id = Object.keys(pending)[0]);) {
    const patch = pending[id];
    try { await call("PATCH", id === "notes" ? "/notes" : "/items/" + id, patch); }
    catch (e) {
      if (![400, 404, 409].includes(e.status)) return;  // offline, logged out or server down: try again later
      error(e.message);
    }
    if (pending[id] === patch) delete pending[id];
    store();
  }
}

async function load() {
  await flush();
  const before = edits;
  try {
    const [fresh, saved] = await Promise.all([call("GET", "/items"), call("GET", "/notes")]);
    $("login").hidden = true; $("app").hidden = false;
    if (before !== edits) return;  // something changed meanwhile: what is on screen is newer
    items = fresh.map(x => ({ ...x, ...pending[x.id] }));
    notes = pending.notes?.text ?? saved.text;
    store(); render();
  } catch (e) {
    if (e.status === 401) return;
    if (items.length) { $("app").hidden = false; render(); } else error("No connection");
  }
}

/* ---------- screen ---------- */

function state() {
  $("state").textContent = Object.keys(pending).length && !sending ? "Not synced yet" : "";
}

// The tab icon is the number of products still to take: no background, black or white after the system theme.
const dark = matchMedia("(prefers-color-scheme: dark)");
dark.onchange = () => render();
let drawn;
async function drawIcon(n) {
  const want = n + (dark.matches ? " dark" : "");
  if (want === drawn) return;
  drawn = want;
  const font = `400 ${n > 99 ? 35 : 52}px "SUSE Mono"`;
  await document.fonts.load(font).catch(() => {});
  if (want !== drawn) return;  // changed again while the font was loading
  const c = Object.assign(document.createElement("canvas"), { width: 64, height: 64 }), g = c.getContext("2d");
  g.fillStyle = dark.matches ? "#fff" : "#000"; g.font = font; g.textAlign = "center";
  const m = g.measureText(n);
  g.fillText(n, 32, 32 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  Object.assign(document.querySelector("link[rel=icon]"), { type: "image/png", href: c.toDataURL() });
}

function render() {
  const focused = document.activeElement?.dataset?.k;
  const wanted = items.filter(x => x.qty);

  // While a word is being rewritten the wall stays as it is, or the caret would be lost.
  if (!editing || !$("words").contains(document.activeElement)) $("words").replaceChildren(...inOrder(items).map(x => editing
    ? el("span", { contentEditable: "plaintext-only", spellcheck: false, textContent: x.name, data: { k: "w" + x.id, id: x.id }, aria: { label: "Product name" }, role: "textbox" })
    : el("button", { type: "button", textContent: x.name, data: { k: "w" + x.id, id: x.id }, aria: { pressed: !!x.qty } })));
  document.body.classList.toggle("editing", editing);
  $("edit").textContent = editing ? "Done" : "Edit";
  $("edit").setAttribute("aria-pressed", editing);

  drawIcon(wanted.filter(x => !x.taken).length);
  $("clear").hidden = !wanted.some(x => x.taken);
  $("clear-all").hidden = !wanted.length;
  $("copy").hidden = !wanted.some(x => !x.taken) && !noteLines(notes).length;
  showNotes();
  $("list").replaceChildren(...inOrder(wanted).map(x => el("li", {},
    el("button", { type: "button", className: "name", textContent: x.name, data: { k: "t" + x.id, id: x.id, do: "take" }, aria: { pressed: !!x.taken } }),
    ...(x.qty > 1 ? [el("span", { textContent: "x" + x.qty })] : []),
    el("span", { className: "qty" },
      el("button", { type: "button", textContent: "−", data: { k: "l" + x.id, id: x.id, do: "less" }, aria: { label: x.qty > 1 ? `One less: ${x.name}` : `Take off the list: ${x.name}` } }),
      el("button", { type: "button", textContent: "+", data: { k: "m" + x.id, id: x.id, do: "more" }, aria: { label: `One more: ${x.name}` } })))));
  if (focused) document.querySelector(`[data-k="${focused}"]`)?.focus();
  state();
}

const add = x => [x, { qty: x.usual, taken: 0 }];
const remove = x => [x, { qty: 0, taken: 0 }];
const target = e => { const b = e.target.closest("[data-id]"); return b && [items.find(x => x.id === +b.dataset.id), b.dataset.do]; };

$("words").onclick = e => {
  const [x] = target(e) ?? [];
  if (!x || editing) return;
  change(x.qty ? remove(x) : add(x));
};

$("list").onclick = e => {
  const [x, what] = target(e) ?? [];
  if (!x) return;
  if (what === "take") change([x, { taken: x.taken ? 0 : 1 }]);
  if (what === "more") change([x, { qty: Math.min(99, x.qty + 1) }]);
  if (what === "less") change(x.qty > 1 ? [x, { qty: x.qty - 1 }] : remove(x));
};

$("clear").onclick = () => change(...items.filter(x => x.taken).map(remove));
$("clear-all").onclick = () => confirm("Clear the whole list? Notes stay.") && change(...items.filter(x => x.qty).map(remove));

$("copy").onclick = async () => {
  try { await navigator.clipboard.writeText(asText(items, notes)); $("copy").textContent = "Copied"; }
  catch { error("The browser does not allow copying"); }
  setTimeout(() => $("copy").textContent = "Copy", 1500);
};

/* ---------- whole rows only, as in a terminal ---------- */

const rowOf = box => parseFloat(getComputedStyle(box).lineHeight);
const snap = box => { const row = rowOf(box), to = Math.round(box.scrollTop / row) * row; if (Math.abs(box.scrollTop - to) > .5) box.scrollTop = to; };

for (const box of [$("words"), $("list"), $("notes")]) {
  let rest = 0;  // what the fingers have moved and the rows have not yet
  box.addEventListener("wheel", e => {
    if (e.ctrlKey || getComputedStyle(box).overflowY !== "auto") return;  // a pinch, or a narrow window, where the page itself scrolls
    e.preventDefault();
    const row = rowOf(box), by = e.deltaMode ? e.deltaY * row : e.deltaY;
    rest = rest * by < 0 ? by : rest + by;
    const rows = Math.trunc(rest / row);
    rest -= rows * row;
    if (rows) box.scrollTop += rows * row;
  }, { passive: false });
  box.addEventListener("scroll", () => snap(box));  // keyboard, scrollbar, focus
}

/* ---------- pinch on the trackpad: bigger words, not a bigger page ---------- */

const MIN = 16, MAX = 40, STEP = 4;
let pinched = MIN, size = MIN;  // where the fingers are, and the step shown
function zoom(to, e) {
  e.preventDefault();
  pinched = Math.min(MAX, Math.max(MIN, to));
  const next = Math.round(pinched / STEP) * STEP;
  if (next === size) return;
  size = next;
  const word = e.target.closest("#words > *"), top = word?.getBoundingClientRect().top;
  document.documentElement.style.setProperty("--size", size + "px");  // the line height follows, in style.css
  if (word) $("words").scrollTop += word.getBoundingClientRect().top - top;  // the word under the pointer stays about where it was
  snap($("words"));
}
// Chrome and Firefox report a pinch as ctrl + wheel, Safari with its own gesture events.
$("catalogue").addEventListener("wheel", e => e.ctrlKey && zoom(pinched * Math.exp(-Math.max(-50, Math.min(50, e.deltaY)) / 100), e), { passive: false });
if (!navigator.maxTouchPoints) {  // on a phone the pinch stays the normal page zoom
  let start;
  $("catalogue").addEventListener("gesturestart", e => { start = pinched; e.preventDefault(); });
  $("catalogue").addEventListener("gesturechange", e => zoom(start * e.scale, e));
}

/* ---------- new products ---------- */

const typed = text => { $("q").value = text; $("q").size = Math.max(4, text.length + 1); $("plus").disabled = !text.trim(); };  // what follows stays right beside the text
$("q").oninput = () => typed($("q").value);
// A field of one line would glue the lines of a pasted list together.
$("q").onpaste = e => {
  const text = e.clipboardData.getData("text/plain"), q = $("q");
  if (!text.trim().includes("\n")) return;
  e.preventDefault();
  q.setRangeText(entries(text).map(asEntry).join(", "), q.selectionStart, q.selectionEnd, "end");
  typed(q.value);
};
$("q").onkeydown = e => {
  if (e.key === "Escape") { typed(""); $("q").blur(); }
  if (e.key === "Enter" && !e.isComposing) create();
};

$("plus").onmousedown = e => e.preventDefault();  // the caret stays in the field, ready for the next product
$("plus").onclick = () => { create(); $("q").focus(); };

async function create() {
  const wanted = entries($("q").value), match = ({ name }) => items.find(x => sameName(x.name, name));
  const known = wanted.filter(match), unknown = wanted.filter(w => !match(w)), left = [];
  typed("");
  const changes = known.map(w => [match(w), w.qty]).filter(([x, qty]) => qty || !x.qty).map(([x, qty]) => [x, { qty: qty ?? x.usual, taken: 0 }]);
  if (changes.length) change(...changes);
  let failure;
  for (const w of unknown) {
    if (match(w)) continue;  // written twice
    if (failure && !failure.status) { left.push(w); continue; }  // no connection: do not try them all
    try {
      const made = await call("POST", "/items", { name: w.name[0].toUpperCase() + w.name.slice(1), qty: w.qty ?? 1 });
      if (!items.some(x => x.id === made.id)) items.push(made);  // only now: load() may have replaced items, or fetched it already
      edits++; store(); render();
    } catch (e) { failure = e; left.push(w); }
  }
  if (!failure) return;
  typed([...left.map(asEntry), $("q").value].filter(Boolean).join(", "));  // nothing typed is lost
  error(failure.status ? failure.message : "No connection: new products cannot be created");
}

/* ---------- rewriting a word in place ---------- */

$("edit").onclick = () => { editing = !editing; render(); };

$("words").onkeydown = e => {
  if (!editing || e.isComposing || !["Enter", "Escape"].includes(e.key)) return;
  e.preventDefault();
  if (e.key === "Escape") e.target.textContent = target(e)[0].name;
  e.target.blur();
};

$("words").addEventListener("focusout", async e => {
  const [x] = editing && target(e) || [], word = e.target;
  if (!x) return;
  const old = x.name, text = word.textContent.trim().replace(/\s+/g, " ").slice(0, 60);
  word.textContent = text || old;
  if (text === old) return;
  await new Promise(r => setTimeout(r));  // let the focus reach the next word first, so render() leaves it alone
  if (!text) return confirm(`Delete "${old}" from the catalogue?`) && erase(x, word);
  if (items.some(y => y !== x && sameName(y.name, text))) { word.textContent = old; return error("This product already exists"); }
  change([x, { name: text }]);
});

async function erase(x, word) {
  try { await call("DELETE", "/items/" + x.id); }
  catch (e) { return error(e.status ? e.message : "No connection: products cannot be deleted"); }
  items = items.filter(y => y.id !== x.id); delete pending[x.id];
  word.remove(); edits++; store(); render();
}

/* ---------- notes ---------- */

function showNotes() {
  const n = noteLines(notes).length;
  $("note").textContent = n ? `Notes (${n})` : "Notes";
  if ($("notes").value !== notes) $("notes").value = notes;
}

$("note").onclick = () => {
  const open = $("panel").hidden;
  $("panel").hidden = !open;
  $("note").setAttribute("aria-expanded", open);
  if (open) $("notes").focus();
};

let noteTimer;
function noted(e) {
  const box = $("notes");
  if (!e.isComposing) {  // accents and phone keyboards: wait for the whole letter
    const deleting = !!e.inputType?.startsWith("delete"), text = bullets(box.value, deleting);
    if (text !== box.value) {
      const caret = bullets(box.value.slice(0, box.selectionStart), deleting).length;
      box.value = text;
      box.setSelectionRange(caret, caret);
    }
  }
  notes = box.value;
  pending.notes = { text: notes };
  edits++; store(); showNotes();
  $("copy").hidden = !items.some(x => x.qty && !x.taken) && !noteLines(notes).length;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(flush, 500);
}
$("notes").addEventListener("input", noted);
$("notes").addEventListener("compositionend", noted);

/* ---------- start ---------- */

$("login").onsubmit = async e => {
  e.preventDefault();
  try { await call("POST", "/login", { key: $("key").value }); $("key").value = ""; error(""); load(); }
  catch (e) { error(e.status ? e.message : "No connection"); }
};
addEventListener("online", load);
document.addEventListener("visibilitychange", () => document.hidden || load());
setInterval(() => Object.keys(pending).length && flush(), 15000);
navigator.serviceWorker?.register("/sw.js").catch(console.warn);
await load();
