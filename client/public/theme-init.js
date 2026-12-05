// Aplica tema y color primario guardados antes de pintar (evita parpadeo).
// Externo para cumplir la CSP. Claves: modira-theme (light|dark|system) y
// modira-accent (verde|azul|naranja|gris). Se sincronizan con el perfil.
(function () {
  try {
    var root = document.documentElement;
    var pref = localStorage.getItem("modira-theme") || "system";
    var dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (dark) root.classList.add("dark");
    root.style.colorScheme = dark ? "dark" : "light";
    var acc = localStorage.getItem("modira-accent");
    if (acc !== "azul" && acc !== "naranja" && acc !== "gris") acc = "verde";
    root.classList.add("acc-" + acc);
  } catch (e) {
    document.documentElement.classList.add("acc-verde");
  }
})();
