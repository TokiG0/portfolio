(() => {
  "use strict";
  const REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Darken the painting as you scroll so the text stays readable */
  const veil = document.getElementById("veil");
  const nav = document.querySelector(".nav");
  function onScroll() {
    const p = Math.min(1, scrollY / (innerHeight * 0.8));
    veil.style.opacity = String(p);
    nav.classList.toggle("scrolled", scrollY > innerHeight * 0.6);
  }
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* Reveal blocks and run counters when they enter view */
  function count(el) {
    const end = parseFloat(el.dataset.count);
    const dec = parseInt(el.dataset.dec || "0", 10);
    const suffix = el.dataset.suffix || "";
    if (REDUCE) { el.textContent = end.toFixed(dec) + suffix; return; }
    const t0 = performance.now(), dur = 1400;
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = (end * e).toFixed(dec) + suffix;
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      en.target.classList.add("in");
      en.target.querySelectorAll("[data-count]").forEach(count);
      io.unobserve(en.target);
    }
  }, { threshold: 0.18, rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  /* Highlight the nav link for the section in view */
  const links = [...document.querySelectorAll(".nav nav a[href^='#']")];
  const spy = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id));
    }
  }, { rootMargin: "-45% 0px -50% 0px" });
  document.querySelectorAll(".chapter").forEach((s) => spy.observe(s));
})();
