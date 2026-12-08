// Aplica tema y color primario guardados antes de pintar (evita parpadeo).
// Externo para cumplir la CSP. Claves: modira-theme (light|dark|system) y
// modira-accent (azul|verde|naranja|gris). Se sincronizan con el perfil.
// Por defecto: tema claro y Azul MODIRA (identidad azul, 2026-12).
(function () {
  try {
    var root = document.documentElement;
    var pref = localStorage.getItem("modira-theme") || "light";
    var dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (dark) root.classList.add("dark");
    root.style.colorScheme = dark ? "dark" : "light";
    var acc = localStorage.getItem("modira-accent");
    if (acc !== "verde" && acc !== "naranja" && acc !== "gris") acc = "azul";
    root.classList.add("acc-" + acc);
  } catch (e) {
    document.documentElement.classList.add("acc-azul");
  }
})();
