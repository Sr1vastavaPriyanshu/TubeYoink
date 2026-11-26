const navItems = [
  ["About", "/pages/about.html"],
  ["FAQ", "/pages/faq.html"],
  ["Contact", "/pages/contact.html"]
];
const footerItems = [
  ["Privacy", "/pages/privacy.html"],
  ["Terms", "/pages/terms.html"],
  ["Blog", "/pages/blog.html"],
  ["Projects", "/pages/projects.html"]
];

function injectChrome() {
  const header = document.querySelector("#site-header");
  if (header) {
    const current = window.location.pathname;
    header.innerHTML = `<header class="site-header">
      <div class="header-inner">
      <a class="brand" href="/" aria-label="SaveTube home">Save<span>Tube</span></a>
      <nav class="nav-links" id="primary-navigation" aria-label="Main navigation">
        ${navItems.map(([label, href]) => `<a href="${href}" ${current === href ? 'aria-current="page"' : ""}>${label}</a>`).join("")}
      </nav>
      <div class="header-actions">
        <button class="theme-toggle" id="theme-toggle" type="button" aria-label="Toggle color theme" title="Toggle color theme">
          <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.2 15.4A8.5 8.5 0 0 1 8.6 3.8 8.5 8.5 0 1 0 20.2 15.4Z"/></svg>
          <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
        </button>
        <button class="menu-toggle" type="button" aria-label="Open navigation menu" aria-controls="primary-navigation" aria-expanded="false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        </button>
      </div>
      </div>
    </header>`;
    document.querySelector("#theme-toggle").addEventListener("click", toggleTheme);
    const menuButton = header.querySelector(".menu-toggle");
    const nav = header.querySelector("#primary-navigation");
    menuButton.addEventListener("click", () => {
      const isOpen = menuButton.getAttribute("aria-expanded") === "true";
      menuButton.setAttribute("aria-expanded", String(!isOpen));
      menuButton.setAttribute("aria-label", isOpen ? "Open navigation menu" : "Close navigation menu");
      nav.classList.toggle("open", !isOpen);
    });
    nav.addEventListener("click", event => {
      if (event.target.closest("a")) {
        nav.classList.remove("open");
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.setAttribute("aria-label", "Open navigation menu");
      }
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        nav.classList.remove("open");
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.setAttribute("aria-label", "Open navigation menu");
      }
    });
  }
  const footer = document.querySelector("#site-footer");
  if (footer) footer.innerHTML = `<footer class="site-footer"><div class="footer-row">
    <a class="brand" href="/" aria-label="SaveTube home">Save<span>Tube</span></a>
    <nav class="footer-links" aria-label="Footer navigation">${footerItems.map(([label, href]) => `<a href="${href}">${label}</a>`).join("")}</nav>
    <p class="disclaimer">For personal use only. Respect copyright and YouTube's Terms of Service.</p>
  </div></footer>`;
}

function toggleTheme() {
  const isDark = document.documentElement.dataset.theme === "dark"
    || (!document.documentElement.dataset.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const next = isDark ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("theme", next);
}

function initConstructionImage() {
  const image = document.querySelector(".construction-image");
  const fallback = document.querySelector(".fallback-emoji");
  if (!image || !fallback) return;
  image.addEventListener("error", () => {
    image.classList.add("image-missing");
    fallback.classList.add("visible");
  });
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return "Duration unavailable";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")} min`;
}

function initLookup() {
  const form = document.querySelector("#lookup-form");
  if (!form) return;
  const button = document.querySelector("#fetch-button");
  const status = document.querySelector("#status-message");
  const result = document.querySelector("#video-result");
  const skeleton = document.querySelector("#loading-skeleton");
  const pasteButton = document.querySelector(".paste-button");
  pasteButton.addEventListener("click", async () => {
    try {
      document.querySelector("#video-url").value = await navigator.clipboard.readText();
      status.textContent = "";
      status.classList.remove("success");
      document.querySelector("#video-url").focus();
    } catch (_) {
      status.textContent = "Clipboard access isn’t available. Paste your link into the field instead.";
      status.classList.remove("success");
    }
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    status.textContent = "";
    status.classList.remove("success");
    result.classList.add("hidden");
    skeleton.classList.remove("hidden");
    button.disabled = true;
    button.textContent = "Fetching…";
    try {
      const response = await fetch("/api/info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: document.querySelector("#video-url").value.trim() })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not fetch video details.");
      document.querySelector("#video-title").textContent = data.title;
      document.querySelector("#video-duration").textContent = formatDuration(data.duration);
      const thumbnail = document.querySelector("#thumbnail");
      thumbnail.src = data.thumbnail || "";
      thumbnail.alt = `${data.title} thumbnail`;
      const list = document.querySelector("#format-list");
      list.replaceChildren();
      for (const format of data.formats) {
        const row = document.createElement("div");
        row.className = "format-row";
        const labelWrap = document.createElement("span");
        labelWrap.className = "format-name";
        const icon = document.createElement("span");
        icon.className = "format-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.innerHTML = format.id === "mp3"
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/></svg>';
        const label = document.createElement("span");
        label.textContent = format.label;
        labelWrap.append(icon, label);
        const download = document.createElement("button");
        download.type = "button";
        download.className = "download-button";
        download.textContent = "Download";
        download.addEventListener("click", () => downloadFormat(format.id, download, status, format.direct));
        row.append(labelWrap, download);
        list.append(row);
      }
      result.classList.remove("hidden");
    } catch (error) {
      status.textContent = error.message || "Something went wrong. Please try again.";
    } finally {
      button.disabled = false;
      button.innerHTML = 'Fetch video <span aria-hidden="true">→</span>';
      skeleton.classList.add("hidden");
    }
  });
}

async function downloadFormat(format, button, status, direct = false) {
  button.disabled = true;
  button.textContent = direct ? "Opening…" : "Preparing…";
  status.textContent = "";
  status.classList.remove("success");
  try {
    const url = document.querySelector("#video-url").value.trim();
    if (direct) {
      const link = document.createElement("a");
      link.href = `/api/download?url=${encodeURIComponent(url)}&format=${encodeURIComponent(format)}`;
      link.download = "";
      link.click();
      status.textContent = "Your download is starting in a new request.";
      status.classList.add("success");
      return;
    }
    const response = await fetch(`/api/download?url=${encodeURIComponent(url)}&format=${encodeURIComponent(format)}`);
    if (!response.ok) {
      let message = "Download failed. Please try again.";
      try { message = (await response.json()).detail || message; } catch (_) { /* Keep the fallback message. */ }
      throw new Error(message);
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${document.querySelector("#video-title").textContent || "video"}.${format === "mp3" ? "mp3" : "mp4"}`;
    link.click();
    URL.revokeObjectURL(objectUrl);
  } catch (error) {
    status.textContent = error.message || "Download failed. Please try again.";
    status.classList.remove("success");
  } finally {
    button.disabled = false;
    button.textContent = "Download";
  }
}

const savedTheme = localStorage.getItem("theme");
if (savedTheme === "light" || savedTheme === "dark") document.documentElement.dataset.theme = savedTheme;
injectChrome();
initConstructionImage();
initLookup();
