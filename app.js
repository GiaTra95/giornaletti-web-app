const BLOG = "https://giornalettiweb.blogspot.com";
const PAGE_SIZE = 50;
let startIndex = 1;
let allPosts = [];
let shownPosts = [];
let loading = false;
let currentPost = null;
let selectedCategory = "";
const $ = (id) => document.getElementById(id);

function cleanText(html) {
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}
function displayCategory(term) {
  const clean = (term || "").trim();
  if (!clean || clean.toLocaleUpperCase("it") === "LABORATORI") return "";
  if (clean.toLocaleUpperCase("it") === "POSTER") return "POSTERI";
  return clean;
}
function parsePost(entry) {
  const html = entry.content?.$t || entry.summary?.$t || "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  const images = [...doc.querySelectorAll("img")]
    .map(img => img.getAttribute("src") || img.getAttribute("data-src") || img.getAttribute("data-original"))
    .filter(Boolean)
    .map(src => {
      try { return new URL(src, BLOG).href; } catch { return null; }
    }).filter(Boolean);
  const links = [...doc.querySelectorAll("a[href]")].map(a => a.href);
  const pdf = links.find(url => /\.pdf(?:$|[?#])/i.test(url)) || null;
  const title = entry.title?.$t || "Senza titolo";
  const published = entry.published?.$t || "";
  const url = entry.link?.find(l => l.rel === "alternate")?.href || BLOG;
  const text = cleanText(html);
  const categories = [...new Set((entry.category || [])
    .map(item => displayCategory(item.term))
    .filter(Boolean))];
  return { id: entry.id?.$t || url, title, published, url, images: [...new Set(images)], pdf, text, categories };
}
function dateLabel(value) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("it-IT", {day:"numeric",month:"long",year:"numeric"}).format(d);
}
function getFeed(start) {
  return new Promise((resolve, reject) => {
    const callback = "bloggerFeedCallback";
    const script = document.createElement("script");
    const timeout = setTimeout(() => { cleanup(); reject(new Error("Tempo scaduto durante il caricamento del blog.")); }, 15000);
    function cleanup() { clearTimeout(timeout); delete window[callback]; script.remove(); }
    window[callback] = data => { cleanup(); resolve(data); };
    script.onerror = () => { cleanup(); reject(new Error("Non riesco a leggere il feed pubblico di Blogger.")); };
    script.src = `${BLOG}/feeds/posts/default?alt=json-in-script&callback=${callback}&max-results=${PAGE_SIZE}&start-index=${start}`;
    document.head.appendChild(script);
  });
}
async function loadPosts(append = false) {
  if (loading) return;
  loading = true;
  $("status").hidden = false;
  $("status").textContent = "Caricamento delle storie…";
  try {
    const data = await getFeed(startIndex);
    const entries = data.feed?.entry || [];
    const posts = entries.map(parsePost);
    allPosts = append ? [...allPosts, ...posts] : posts;
    allPosts.sort((a,b) => new Date(b.published).getTime() - new Date(a.published).getTime());
    startIndex += entries.length;
    $("moreButton").hidden = entries.length < PAGE_SIZE;
    renderCategories();
    renderGrid();
    $("status").hidden = allPosts.length > 0;
    if (!allPosts.length) $("status").textContent = "Non ho trovato pubblicazioni nel feed. Verifica che il blog sia pubblico.";
  } catch (error) {
    $("status").textContent = `${error.message} Puoi comunque visitare il blog originale.`;
    $("status").hidden = false;
  } finally { loading = false; }
}
function getCategories() {
  const values = new Set();
  allPosts.forEach(post => post.categories.forEach(category => values.add(category)));
  const preferred = ["POSTERI", "OTTORE", "FINESTRE", "JUKEBOX"];
  const first = preferred.filter(name => values.has(name));
  const rest = [...values].filter(name => !preferred.includes(name)).sort((a,b) => a.localeCompare(b, "it"));
  return [...first, ...rest];
}
function renderCategories() {
  const list = $("categoryList");
  list.replaceChildren();
  const categories = getCategories();
  const addButton = (label, value) => {
    const button = document.createElement("button");
    button.className = "category-button";
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(selectedCategory === value));
    button.addEventListener("click", () => {
      selectedCategory = value;
      renderCategories();
      renderGrid();
      window.scrollTo({top:0, behavior:"smooth"});
    });
    list.append(button);
  };
  addButton("Tutte", "");
  categories.forEach(category => addButton(category, category));
}
function renderGrid() {
  const query = $("searchInput").value.trim().toLocaleLowerCase("it");
  shownPosts = allPosts.filter(p => {
    const matchesText = p.title.toLocaleLowerCase("it").includes(query) || p.text.toLocaleLowerCase("it").includes(query);
    const matchesCategory = !selectedCategory || p.categories.includes(selectedCategory);
    return matchesText && matchesCategory;
  });
  $("archiveTitle").textContent = selectedCategory || "Archivio";
  $("resultCount").textContent = `${shownPosts.length} storie`;
  const grid = $("comicGrid");
  grid.replaceChildren();
  if (!shownPosts.length) {
    const empty = document.createElement("p"); empty.className = "empty";
    empty.textContent = query || selectedCategory ? "Nessuna storia corrisponde alla selezione." : "Non ci sono ancora storie da mostrare.";
    grid.append(empty); return;
  }
  shownPosts.forEach(post => {
    const card = document.createElement("button"); card.className = "comic-card"; card.type = "button";
    const img = document.createElement("img");
    if (post.images[0]) { img.src = post.images[0]; img.alt = `Copertina di ${post.title}`; img.loading = "lazy"; }
    else { img.alt = "Copertina non disponibile"; img.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 400'%3E%3Crect width='300' height='400' fill='%23e99bd7'/%3E%3Ctext x='150' y='205' text-anchor='middle' font-family='serif' font-size='24' fill='%2326343a'%3EGiornaletti%3C/text%3E%3C/svg%3E"; }
    const copy = document.createElement("div"); copy.className = "card-copy";
    const title = document.createElement("h3"); title.textContent = post.title;
    const time = document.createElement("time"); time.textContent = dateLabel(post.published);
    copy.append(title,time); card.append(img,copy);
    card.addEventListener("click", () => openReader(post));
    grid.append(card);
  });
}
function openReader(post) {
  currentPost = post;
  $("homeView").hidden = true; $("readerView").hidden = false;
  const root = $("readerContent"); root.replaceChildren();
  const title = document.createElement("h1"); title.className = "reader-title"; title.textContent = post.title;
  const date = document.createElement("p"); date.className = "reader-date"; date.textContent = dateLabel(post.published);
  root.append(title,date);
  const introText = post.text.slice(0, 500);
  if (introText) {
    const intro = document.createElement("p"); intro.className = "reader-intro"; intro.textContent = introText;
    root.append(intro);
  }
  const pages = document.createElement("div"); pages.className = "reader-pages";
  // La prima immagine resta la copertina nell'archivio ed è esclusa dalla lettura.
  post.images.slice(1).forEach((src, index) => {
    const img = document.createElement("img"); img.src = src; img.alt = `${post.title}, tavola ${index + 1}`; img.loading = index < 2 ? "eager" : "lazy";
    pages.append(img);
  });
  root.append(pages);
  if (post.pdf) {
    const area = document.createElement("div"); area.className = "pdf-area";
    const label = document.createElement("strong"); label.textContent = "Vuoi conservare il fumetto?";
    const link = document.createElement("a"); link.className = "pdf-link"; link.href = post.pdf; link.target = "_blank"; link.rel = "noopener"; link.textContent = "Apri / scarica il PDF";
    area.append(label, document.createElement("br"), link); root.append(area);
  }
  window.scrollTo({top:0,behavior:"instant"});
}
function showHome() {
  $("readerView").hidden = true; $("homeView").hidden = false;
  window.scrollTo({top:0,behavior:"instant"});
}
$("searchInput").addEventListener("input", renderGrid);
$("refreshButton").addEventListener("click", () => {
  startIndex = 1; selectedCategory = ""; $("searchInput").value = ""; loadPosts(false);
});
$("moreButton").addEventListener("click", () => loadPosts(true));
$("backButton").addEventListener("click", showHome);
$("notifyButton").addEventListener("click", async () => {
  if (!("Notification" in window)) { alert("Le notifiche non sono supportate da questo browser."); return; }
  const result = await Notification.requestPermission();
  alert(result === "granted" ? "Permesso alle notifiche attivato. In questa versione gli avvisi automatici anche a app chiusa richiederanno un servizio push." : "Permesso alle notifiche non concesso.");
});
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
loadPosts(false);
