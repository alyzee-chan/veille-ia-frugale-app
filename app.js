// ===== Veille IA frugale — logique de l'appli =====

// Identifiant de l'appli OneSignal (pas un secret : il est fait pour être dans la page).
const ONESIGNAL_APP_ID = "25a62ee9-3999-4bbb-96e1-62eaefe5c108";
const ONESIGNAL_PRET = !ONESIGNAL_APP_ID.startsWith("REMPLACER");

const SOURCES = ["arXiv", "Blog Hugging Face", "HF Daily Papers", "Modèles GGUF (HF Hub)", "Versions des outils (Ollama…)"];
const MOTS = ["Quantification", "GGUF", "Small Language Models", "Inférence sur CPU", "On-device", "Pruning", "Distillation", "4-bit", "Faible mémoire", "Edge"];

const ETAPES = [
  { t: "Collecte automatique", q: "chaque jour", d: "n8n lit les flux RSS, les modèles GGUF et les Daily Papers, puis filtre par date et par mots-clés." },
  { t: "Classement par l’IA", q: "à l’arrivée", d: "Hermes (Claude) range chaque nouveauté : urgent, à lire ou hors sujet, avec sa raison." },
  { t: "Registre partagé", q: "en continu", d: "Tout part dans le registre Google Sheets ; les urgents sonnent tout de suite sur nos canaux." },
  { t: "Qualification humaine", q: "dans la semaine", d: "L’équipe relit, retient ou écarte chaque ligne et ajoute un commentaire." },
  { t: "Export de la semaine", q: "lundi 8 h", d: "n8n exporte les éléments retenus dans un fichier JSON du dépôt GitHub." },
  { t: "Rédaction du brief", q: "lundi 9 h", d: "Hermes rédige le brouillon du brief et les fiches Obsidian." },
  { t: "Relecture et validation", q: "lundi matin", d: "Un membre relit, signe, puis déplace le brief dans le dossier des briefs validés." },
  { t: "Diffusion", q: "aussitôt", d: "La page Notion est créée et le brief part sur tous les canaux.", canaux: ["Notion", "Telegram", "Discord", "E-mail", "Cette appli"] },
];

const EQUIPE = [
  { n: "Luc", r: "Pilotage, besoin et sources" },
  { n: "Bertrand", r: "Collecte n8n et canaux" },
  { n: "Calixta", r: "Registre et indicateurs" },
  { n: "Cédric", r: "Membre de l’équipe" },
  { n: "Alyzée", r: "Hermes, diffusion et appli" },
  { n: "Chloé", r: "Sécurité et bilan" },
];

// ---------- outils ----------
const $ = (s) => document.querySelector(s);
const echapper = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
const lienSur = (u) => /^https?:\/\//i.test(u || "") ? u : "#";
const dateFr = (d) => {
  if (!d) return "";
  const x = new Date(d);
  if (isNaN(x)) return d;
  return x.toLocaleString("fr-FR", String(d).length > 10 ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
};
let minuteurToast;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("vu");
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => t.classList.remove("vu"), 2600);
}

function cavernes(fond, titre, detail) {
  const homme = `<div class="caveman">
      <div class="leg"><div class="foot"><div class="fingers"></div></div></div>
      <div class="leg"><div class="foot"><div class="fingers"></div></div></div>
      <div class="shape"><div class="circle"></div><div class="circle"></div></div>
      <div class="head"><div class="eye"><div class="nose"></div></div><div class="mouth"></div></div>
      <div class="arm-right"><div class="club"></div></div>
    </div>`;
  return `<div class="vide">
    <div class="scene"><div class="fond-txt" aria-hidden="true">${fond}</div><div class="container" aria-hidden="true">${homme}${homme}</div></div>
    <p>${titre}</p><small>${detail}</small>
  </div>`;
}

function compteur(el, cible) {
  const depart = Number(el.dataset.valeur || 0);
  el.dataset.valeur = cible;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || depart === cible) { el.textContent = cible; return; }
  const t0 = performance.now(), duree = 900;
  const pas = (t) => {
    const p = Math.min(1, (t - t0) / duree), e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(depart + (cible - depart) * e);
    if (p < 1) requestAnimationFrame(pas);
  };
  requestAnimationFrame(pas);
}

// ---------- rendu ----------
const carteAlerte = (a, i = 0) => `
  <article class="carte urgent" style="animation-delay:${i * 70}ms">
    <span class="etiq">🚨 Urgent</span>
    <h4>${echapper(a.titre)}</h4>
    <p>${echapper(a.raison)}</p>
    <div class="pied"><span class="date">${echapper(dateFr(a.date))}</span>
      <a class="lien" href="${echapper(lienSur(a.lien))}" target="_blank" rel="noopener">Ouvrir la source →</a></div>
  </article>`;

const carteBrief = (b, i = 0) => `
  <article class="carte" style="animation-delay:${i * 70}ms">
    <span class="etiq">📰 Semaine du ${echapper(dateFr(b.semaine))}</span>
    <h4>${echapper(b.titre)}</h4>
    <p>${echapper(b.nb_urgents ?? 0)} élément(s) urgent(s) dans ce brief.</p>
    <div class="pied"><span class="date"></span>
      <a class="lien" href="${echapper(lienSur(b.lien_notion))}" target="_blank" rel="noopener">Lire dans Notion →</a></div>
    ${b.contenu ? `<details><summary>Aperçu du brief</summary><pre>${echapper(b.contenu)}</pre></details>` : ""}
  </article>`;

let donnees = { alertes: [], briefs: [] };

function afficherBriefs() {
  const q = ($("#recherche").value || "").trim().toLowerCase();
  const liste = donnees.briefs.filter((b) => !q || `${b.titre} ${b.contenu}`.toLowerCase().includes(q));
  $("#briefs").innerHTML = liste.length
    ? liste.map(carteBrief).join("")
    : q ? cavernes("?", "Rien trouvé pour cette recherche.", "Essaie un autre mot-clé.")
        : cavernes("0", "Aucun brief publié pour l’instant.", "Le prochain arrive lundi, après relecture.");
}

function afficher(d) {
  donnees = { alertes: (d.alertes || []).slice().reverse(), briefs: (d.briefs || []).slice().reverse() };
  const { alertes, briefs } = donnees;

  $("#alertes").innerHTML = alertes.length
    ? alertes.map(carteAlerte).join("")
    : cavernes("0", "Aucune alerte urgente pour l’instant.", "Rien ne presse : les hommes des cavernes montent la garde.");
  afficherBriefs();

  $("#derniere-alerte").innerHTML = alertes.length ? carteAlerte(alertes[0]) : cavernes("0", "Aucune alerte urgente.", "Tout est calme.");
  $("#dernier-brief").innerHTML = briefs.length ? carteBrief(briefs[0]) : cavernes("0", "Aucun brief publié.", "Rendez-vous lundi.");

  compteur($('[data-compte="alertes"]'), alertes.length);
  compteur($('[data-compte="briefs"]'), briefs.length);
  compteur($('[data-compte="sources"]'), SOURCES.length);

  const badge = $("#badge");
  badge.hidden = !alertes.length;
  badge.textContent = alertes.length > 9 ? "9+" : alertes.length;
  $("#cloche-zone").classList.toggle("agite", alertes.length > 0);
  $("#maj-court").textContent = d.mis_a_jour ? "Mis à jour " + dateFr(d.mis_a_jour) : "Keyce · B3";
}

// Lit data.json directement sur GitHub (à jour en quelques secondes),
// sinon la copie brute, sinon celle du site (qui peut avoir quelques minutes de retard).
const DEPOT = "alyzee-chan/veille-ia-frugale-app";
async function lireDonnees() {
  const sources = [
    ["https://api.github.com/repos/" + DEPOT + "/contents/data.json?ref=main", { headers: { Accept: "application/vnd.github.raw+json" }, cache: "no-store" }],
    ["https://raw.githubusercontent.com/" + DEPOT + "/main/data.json?t=" + Date.now(), { cache: "no-store" }],
    ["data.json?t=" + Date.now(), { cache: "no-store" }],
  ];
  for (const [url, opts] of sources) {
    try {
      const r = await fetch(url, opts);
      if (r.ok) return await r.json();
    } catch (e) { /* on essaie la source suivante */ }
  }
  throw new Error("aucune source disponible");
}

async function charger(manuel) {
  if (manuel) { const b = $("#btn-maj"); b.classList.remove("tourne"); void b.offsetWidth; b.classList.add("tourne"); }
  try {
    afficher(await lireDonnees());
    if (manuel) toast("Données à jour ✓");
  } catch (e) {
    toast("Hors ligne : dernières données connues.");
  }
}

// ---------- contenu fixe ----------
$("#mots").innerHTML = [...MOTS, ...MOTS].map((m) => `<span>${m}</span>`).join("");
$("#chaine").innerHTML = ETAPES.map((e, i) => `
  <div class="etape" data-n="${i + 1}">
    <div class="carte" style="animation-delay:${i * 80}ms">
      <span class="quand">${e.q}</span><h4>${e.t}</h4><p>${e.d}</p>
      ${e.canaux ? `<div class="canaux">${e.canaux.map((c) => `<span>${c}</span>`).join("")}</div>` : ""}
    </div>
  </div>`).join("");
$("#equipe").innerHTML = EQUIPE.map((m, i) => `
  <div class="carte membre" style="animation-delay:${i * 70}ms">
    <div class="avatar" style="animation-delay:-${i}s"><span>${m.n[0]}</span></div>
    <h4>${m.n}</h4><p>${m.r}</p>
  </div>`).join("");

// ---------- onglets ----------
const boutons = [...document.querySelectorAll(".nav-btn")];
function ouvrir(nom, sansHistorique) {
  if (!document.getElementById("vue-" + nom)) nom = "accueil";
  document.querySelectorAll(".vue").forEach((v) => v.classList.toggle("active", v.id === "vue-" + nom));
  boutons.forEach((b) => {
    const actif = b.dataset.tab === nom;
    b.classList.toggle("active", actif);
    b.setAttribute("aria-current", actif ? "page" : "false");
    if (actif) { const s = b.querySelector(".scan-line"); s.style.animation = "none"; void s.offsetWidth; s.style.animation = ""; }
  });
  if (!sansHistorique) history.replaceState(null, "", "#" + nom);
  window.scrollTo({ top: 0, behavior: "smooth" });
}
boutons.forEach((b) => b.addEventListener("click", () => ouvrir(b.dataset.tab)));
document.addEventListener("click", (e) => { const a = e.target.closest("[data-aller]"); if (a) ouvrir(a.dataset.aller); });
window.addEventListener("hashchange", () => ouvrir(location.hash.slice(1), true));
ouvrir(location.hash.slice(1) || "accueil", true);

$("#recherche").addEventListener("input", afficherBriefs);
$("#btn-maj").addEventListener("click", () => charger(true));
charger();
setInterval(() => { if (document.visibilityState === "visible") charger(); }, 120000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") charger(); });

// ---------- installation de l'appli ----------
let invite;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); invite = e; $("#btn-installer").hidden = false; });
$("#btn-installer").addEventListener("click", async () => {
  if (!invite) return;
  invite.prompt();
  await invite.userChoice;
  invite = null;
  $("#btn-installer").hidden = true;
});
window.addEventListener("appinstalled", () => toast("Appli installée ✓"));

// ---------- notifications (OneSignal) ----------
const cloche = $("#cloche"), btnNotif = $("#btn-notif"), etat = $("#etat");
function majCloche(active) {
  cloche.classList.toggle("off", !active);
  btnNotif.classList.toggle("actif", active);
  btnNotif.textContent = active ? "Notifications activées ✓" : "Activer les notifications";
  etat.textContent = active ? "Ton téléphone sonnera à chaque alerte urgente." : "Touche la cloche ou le bouton pour être prévenue.";
}
majCloche(false);

if (!ONESIGNAL_PRET) {
  const pasPret = () => toast("Notifications bientôt disponibles (configuration en cours).");
  btnNotif.addEventListener("click", pasPret);
  cloche.addEventListener("click", pasPret);
} else {
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  OneSignalDeferred.push(async function (OneSignal) {
    await OneSignal.init({
      appId: ONESIGNAL_APP_ID,
      serviceWorkerPath: "OneSignalSDKWorker.js",
      serviceWorkerParam: { scope: "./" },
    });
    const maj = () => majCloche(OneSignal.Notifications.permission && OneSignal.User.PushSubscription.optedIn !== false);
    maj();
    OneSignal.Notifications.addEventListener("permissionChange", maj);
    OneSignal.User.PushSubscription.addEventListener("change", maj);
    const demander = async () => {
      if (OneSignal.Notifications.permission) { await OneSignal.User.PushSubscription.optIn(); maj(); toast("Notifications activées ✓"); return; }
      await OneSignal.Notifications.requestPermission();
      maj();
      if (!OneSignal.Notifications.permission) toast("Autorise les notifications dans les réglages du navigateur.");
    };
    btnNotif.addEventListener("click", demander);
    cloche.addEventListener("click", demander);
  });
}
cloche.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); cloche.click(); } });
