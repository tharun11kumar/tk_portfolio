/* ============================================================
   MULTI-SCENE SPATIAL STUDIO ENGINE
   Renders all 6 scenes from CONTENT (content.js):
   - 00 Hub (3D Three.js Cinema Prime Lens controlled by lens3d.js)
   - 01 Films & Direction (screening monitor + scroll-choreographed grid)
   - 02 Photography (print stacks grid + auto-playing slideshow modal)
   - 03 Edits & Motion (screening monitor + scroll-choreographed grid)
   - 04 About & Roles (halftone loupe portrait, count-up stats, kit, roles)
   - 05 Contact (fitted display email + socials)
   Includes optical shutter-wipe scene transitions, Fourmula.ai-style
   scroll-driven motion kinematics (--sp), collapsible Studio Dock,
   live ( MAA ) Chennai clock, and full-screen letter-stagger menu.
   ============================================================ */

window.__tkReady = true;

const VALID_SCENES = ["hub", "films", "photography", "edits", "about", "contact"];
let currentScene = "hub";
let isTransitioning = false;

function el(tag, className, html){
  const e = document.createElement(tag);
  if(className) e.className = className;
  if(html !== undefined) e.innerHTML = html;
  return e;
}

function esc(str){
  return String(str ?? "").replace(/[&<>"']/g, c => (
    { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]
  ));
}

function reducedMotion(){
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isNarrow(){
  return window.matchMedia("(max-width: 760px)").matches;
}

function normalizeAlbums(){
  (CONTENT.work || []).forEach(w => {
    if(!Array.isArray(w.images)) return;
    const shots = w.images.filter(p => p && (typeof p === "string" || p.src));
    w.captions = shots.map(p => (typeof p === "object" && p.caption) || "");
    w.images = shots.map(p => typeof p === "object" ? p.src : p);
  });
}

/* ============================================================
   LINK & MEDIA RESOLUTION
   ============================================================ */
function getYouTubeId(url){
  if(!url) return null;
  const m = String(url).match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/);
  return m ? m[1] : null;
}

function getDriveId(url){
  if(!url) return null;
  const m = String(url).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : null;
}

function getInstagramCode(url){
  if(!url) return null;
  const m = String(url).match(/instagram\.com\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

function resolveVideo(url){
  if(!url) return null;
  const yt = getYouTubeId(url);
  if(yt) return `https://www.youtube.com/embed/${yt}`;
  const vimeo = String(url).match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if(vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  const drive = getDriveId(url);
  if(drive) return `https://drive.google.com/file/d/${drive}/preview`;
  return url;
}

function isVideoFile(url){
  return /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(String(url));
}

function instagramEmbed(url){
  const code = getInstagramCode(url);
  return code ? `https://www.instagram.com/p/${code}/embed` : null;
}

function coverFor(item){
  if(item.images && item.images.length && item.images[0]) return item.images[0];
  if(item.image) return item.image;
  const yt = getYouTubeId(item.video);
  if(yt) return `https://img.youtube.com/vi/${yt}/hqdefault.jpg`;
  return null;
}

function labelFor(catId){
  const c = (CONTENT.categories || []).find(c => c.id === catId);
  return c ? c.label : catId;
}

function groupOf(item){
  if(item.category === "edits") return (item.type || "").trim() || "Edit";
  return (item.type || "").trim() || labelFor(item.category);
}

function titleHTML(item){
  return esc(item.title) + (item.fandom ? ` <span class="fandom">(FANDOM EDIT)</span>` : "");
}

function actionFor(item){
  if(item.images && item.images.length) return `View album, ${item.images.length} photo${item.images.length === 1 ? "" : "s"}`;
  if(item.instagram) return "Watch the post";
  if(item.video) return "Play";
  return "Read more";
}

/* ============================================================
   FALLBACK DRAWN COVERS
   ============================================================ */
function seeded(str){
  let h = 2166136261;
  for(const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function drawCover(item, w, h){
  const r = seeded(item.title + item.category);
  const INK = "#0b0b0d", SOFT = "#3a2a4a", BG = "#f4f1ea", SURF = "#1d1b22", ACC = "#ff5a1f";
  let body = "";

  if(item.category === "photography"){
    const sunX = w * (0.3 + r() * 0.4), sunY = h * (0.3 + r() * 0.15), sunR = w * (0.14 + r() * 0.06);
    const hz = h * (0.58 + r() * 0.08);
    body += `<rect width="${w}" height="${h}" fill="${SURF}"/>`;
    body += `<circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="${ACC}"/>`;
    let hills = `M0 ${hz}`;
    for(let x = 0; x <= w; x += w / 6) hills += ` L${x} ${hz - r() * h * 0.08}`;
    body += `<path d="${hills} L${w} ${h} L0 ${h}Z" fill="${SOFT}"/>`;
    body += `<rect y="${hz + h * 0.1}" width="${w}" height="${h}" fill="${INK}"/>`;
  } else if(item.category === "films"){
    const bar = h * 0.17;
    const hz = h * (0.55 + r() * 0.1);
    body += `<rect width="${w}" height="${h}" fill="${SURF}"/>`;
    body += `<circle cx="${w * (0.2 + r() * 0.6)}" cy="${hz}" r="${w * 0.16}" fill="${ACC}"/>`;
    body += `<rect y="${hz}" width="${w}" height="${h}" fill="${SOFT}"/>`;
    const fx = w * (0.25 + r() * 0.5);
    body += `<rect x="${fx}" y="${hz - h * 0.16}" width="${w * 0.035}" height="${h * 0.16}" fill="${INK}"/>`;
    body += `<circle cx="${fx + w * 0.0175}" cy="${hz - h * 0.18}" r="${w * 0.028}" fill="${INK}"/>`;
    body += `<rect width="${w}" height="${bar}" fill="${INK}"/><rect y="${h - bar}" width="${w}" height="${bar}" fill="${INK}"/>`;
  } else {
    body += `<rect width="${w}" height="${h}" fill="${ACC}"/>`;
    const tracks = 4, th = h * 0.065, top = h * 0.3;
    for(let t = 0; t < tracks; t++){
      let x = -r() * 40;
      const y = top + t * (th + h * 0.025);
      while(x < w){
        const cw = 26 + r() * w * 0.32;
        if(r() > 0.18){
          const fill = t < 2 ? (r() > 0.4 ? INK : SOFT) : (r() > 0.5 ? SOFT : BG);
          body += `<rect x="${x}" y="${y}" width="${cw}" height="${th}" fill="${fill}"/>`;
        }
        x += cw + 5;
      }
    }
    const wy = top + tracks * (th + h * 0.025) + h * 0.06, bars = 34, bw = w / bars;
    for(let b = 0; b < bars; b++){
      const bh = (0.2 + r() * 0.8) * h * 0.12;
      body += `<rect x="${b * bw + bw * 0.2}" y="${wy + (h * 0.12 - bh) / 2}" width="${bw * 0.6}" height="${bh}" fill="${SOFT}"/>`;
    }
    const px = w * (0.35 + r() * 0.3);
    body += `<rect x="${px}" y="${top - h * 0.06}" width="4" height="${h * 0.55}" fill="${INK}"/>`;
    body += `<path d="M${px - 10} ${top - h * 0.06}h24l-12 14z" fill="${INK}"/>`;
  }
  const wrap = el("div", "drawn");
  wrap.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
  return wrap;
}

function pictureFor(item, w, h, alt){
  const drawn = drawCover(item, w, h);
  const src = coverFor(item);
  if(!src) return drawn;
  const img = new Image();
  img.alt = alt || "";
  img.decoding = "async";
  img.loading = "lazy";
  img.addEventListener("load", () => {
    img.className = drawn.className;
    drawn.replaceWith(img);
  });
  img.src = src;
  return drawn;
}

/* ============================================================
   FIT DISPLAY TEXT (Contact Email)
   ============================================================ */
function fitLines(container, lines, maxPx){
  const avail = container.clientWidth;
  if(!avail || !lines.length) return;
  container.style.fontSize = "100px";
  const widest = Math.max(...lines.map(l => l.getBoundingClientRect().width));
  if(!widest) return;
  const size = Math.min((100 * avail) / widest * 0.992, maxPx || Infinity);
  container.style.fontSize = `${size}px`;
}

function fitEmail(){
  const a = document.getElementById("contact-email");
  if(!a || !a.offsetParent) return;
  fitLines(a, [...a.querySelectorAll("span")], window.innerHeight * 0.22);
}

/* ============================================================
   SCREENING ROOM ENGINE (Reusable for Films & Edits scenes)
   ============================================================ */
const screenRooms = {};

function createScreeningRoom(cfg){
  const items = (CONTENT.work || []).filter(w => w.category === cfg.category);
  const screenEl = document.getElementById(cfg.screenId);
  const posterEl = document.getElementById(cfg.posterId);
  const videoEl = document.getElementById(cfg.videoId);
  const infoEl = document.getElementById(cfg.infoId);
  const gridEl = document.getElementById(cfg.gridId);
  const countEl = document.getElementById(cfg.countId);

  if(countEl){
    countEl.textContent = `${String(items.length).padStart(2, "0")} ${items.length === 1 ? "piece" : "pieces"}`;
  }
  if(!gridEl || !screenEl || !videoEl || !infoEl) return null;

  // Ensure persistent <video> has every autoplay attribute iOS Safari & Chrome look for
  videoEl.muted = true;
  videoEl.defaultMuted = true;
  videoEl.playsInline = true;
  videoEl.autoplay = true;
  videoEl.setAttribute("muted", "");
  videoEl.setAttribute("playsinline", "");
  videoEl.setAttribute("webkit-playsinline", "");

  gridEl.innerHTML = "";
  const playlist = [];
  let activeEntry = null;
  let screenItem = null;
  let stillTimer = null;
  let isRoomActive = false;
  let activeCardPreview = null;
  let playSeq = 0;
  let itemDone = false;
  const STILL_HOLD = 5200;

  function previewUrlFor(item){
    if(!item) return null;
    if(item.preview) return item.preview;
    const own = resolveVideo(item.video);
    return own && isVideoFile(own) ? own : null;
  }

  function stopCardPreview(){
    if(!activeCardPreview) return;
    try{ activeCardPreview.pause(); }catch(_){}
    activeCardPreview.removeAttribute("src");
    activeCardPreview.remove();
    activeCardPreview = null;
  }

  function startCardPreview(thumbEl, item){
    stopCardPreview();
    const src = previewUrlFor(item);
    if(!src || reducedMotion()) return;
    const vid = document.createElement("video");
    vid.className = "clip-preview-vid";
    vid.muted = true;
    vid.defaultMuted = true;
    vid.loop = true;
    vid.playsInline = true;
    vid.autoplay = true;
    vid.preload = "auto";
    vid.setAttribute("muted", "");
    vid.setAttribute("playsinline", "");
    vid.setAttribute("webkit-playsinline", "");
    vid.setAttribute("autoplay", "");
    vid.setAttribute("aria-hidden", "true");
    activeCardPreview = vid;
    thumbEl.appendChild(vid);
    vid.src = src;
    vid.load();
    const tryPlay = () => {
      if(activeCardPreview !== vid) return;
      vid.muted = true;
      vid.play().then(() => {
        if(activeCardPreview === vid) vid.classList.add("is-playing");
      }).catch(() => {});
    };
    vid.addEventListener("loadeddata", tryPlay, { once: true });
    vid.addEventListener("canplay", tryPlay, { once: true });
    tryPlay();
  }

  function setProgress(item, p){
    playlist.forEach(entry => {
      const bar = entry.btn.querySelector(".clip-progress");
      if(bar) bar.style.transform = `scaleX(${entry.item === item ? Math.max(0, Math.min(1, p)).toFixed(3) : 0})`;
    });
  }

  function finishCurrent(){
    if(itemDone || !isRoomActive) return;
    itemDone = true;
    playNext();
  }

  // Persistent event listeners on the single room <video> element
  videoEl.addEventListener("loadedmetadata", () => {
    if(!isRoomActive || !screenItem) return;
    if(!screenItem.preview && videoEl.duration > 8){
      try{ videoEl.currentTime = videoEl.duration * 0.72; }catch(_){}
    }
    videoEl.muted = true;
    videoEl.play().catch(() => {});
    const left = (videoEl.duration - videoEl.currentTime) * 1000;
    clearTimeout(stillTimer);
    stillTimer = setTimeout(finishCurrent, Math.max(STILL_HOLD, left + 2500));
  });
  videoEl.addEventListener("loadeddata", () => {
    if(!isRoomActive) return;
    videoEl.muted = true;
    videoEl.play().catch(() => {});
  });
  videoEl.addEventListener("canplay", () => {
    if(!isRoomActive) return;
    videoEl.muted = true;
    videoEl.play().catch(() => {});
  });
  videoEl.addEventListener("timeupdate", () => {
    if(!isRoomActive || !screenItem || !videoEl.duration) return;
    setProgress(screenItem, videoEl.currentTime / videoEl.duration);
    if(videoEl.currentTime >= videoEl.duration - 0.14) finishCurrent();
  });
  videoEl.addEventListener("ended", finishCurrent);
  videoEl.addEventListener("error", () => {
    clearTimeout(stillTimer);
    if(isRoomActive) stillTimer = setTimeout(finishCurrent, STILL_HOLD);
  });

  function pauseAll(){
    isRoomActive = false;
    clearTimeout(stillTimer);
    stopCardPreview();
    try{ videoEl.pause(); }catch(_){}
  }

  function nudgePlay(){
    if(!isRoomActive || reducedMotion()) return;
    if(videoEl.getAttribute("src") && videoEl.paused){
      videoEl.muted = true;
      videoEl.play().catch(() => {});
    }
  }

  function resumeRoom(){
    isRoomActive = true;
    if(!playlist.length) return;
    const target = activeEntry || playlist[0];
    select(target, true);
  }

  function playNext(){
    if(!playlist.length || !isRoomActive) return;
    const idx = playlist.indexOf(activeEntry);
    select(playlist[(idx + 1) % playlist.length], true);
  }

  function renderInfo(item){
    screenEl.onclick = () => openModal(item);
    screenEl.onkeydown = (e) => {
      if(e.key === "Enter" || e.key === " "){ e.preventDefault(); openModal(item); }
    };
    screenEl.setAttribute("aria-label", `${actionFor(item)}: ${item.title}`);
    infoEl.innerHTML = `
      <p class="screen-kind">${esc(groupOf(item))} · ${esc(item.year)}</p>
      <h3 class="screen-title">${titleHTML(item)}</h3>
      <p class="screen-role">${esc(item.role || "")}</p>
      ${item.description ? `<p class="screen-desc">${esc(item.description)}</p>` : ""}
      <div class="screen-actions">
        <button class="btn screen-btn" type="button">${esc(actionFor(item))}</button>
        <button class="screen-next-btn" type="button">Next preview →</button>
      </div>`;
    infoEl.querySelector(".screen-btn").addEventListener("click", () => openModal(item));
    infoEl.querySelector(".screen-next-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      playNext();
    });
  }

  function showOnScreen(item, force){
    if(!force && item === screenItem && isRoomActive && !videoEl.paused) return;
    screenItem = item;
    itemDone = false;
    const seq = ++playSeq;
    clearTimeout(stillTimer);
    if(!item){
      infoEl.innerHTML = "";
      videoEl.hidden = true;
      return;
    }

    renderInfo(item);
    setProgress(item, 0);

    const cover = coverFor(item);
    if(posterEl){
      if(cover){
        posterEl.src = cover;
        posterEl.hidden = false;
      } else {
        posterEl.hidden = true;
      }
    }

    const src = previewUrlFor(item);
    if(!isRoomActive){
      videoEl.hidden = true;
      return;
    }

    if(src && !reducedMotion()){
      videoEl.hidden = false;
      if(cover) videoEl.poster = cover;
      else videoEl.removeAttribute("poster");
      videoEl.muted = true;
      videoEl.defaultMuted = true;
      videoEl.playsInline = true;
      const currentAttr = videoEl.getAttribute("src");
      if(currentAttr !== src){
        videoEl.setAttribute("src", src);
        videoEl.load();
      } else if(videoEl.ended){
        try{ videoEl.currentTime = 0; }catch(_){}
      }
      const p = videoEl.play();
      if(p && typeof p.catch === "function") p.catch(() => {});

      // If metadata is already loaded (cached replay), schedule safety timer now
      if(videoEl.readyState >= 1 && videoEl.duration){
        const left = Math.max(0, (videoEl.duration - videoEl.currentTime) * 1000);
        stillTimer = setTimeout(finishCurrent, Math.max(STILL_HOLD, left + 2500));
      } else {
        stillTimer = setTimeout(() => {
          if(seq === playSeq && isRoomActive && videoEl.paused){
            finishCurrent();
          }
        }, STILL_HOLD + 4500);
      }
    } else {
      videoEl.hidden = true;
      try{ videoEl.pause(); }catch(_){}
      videoEl.removeAttribute("src");
      if(!reducedMotion() && isRoomActive){
        stillTimer = setTimeout(finishCurrent, STILL_HOLD);
      }
    }
  }

  function select(entry, force){
    if(!entry) return;
    activeEntry = entry;
    playlist.forEach(e => e.btn.classList.toggle("is-current", e === entry));
    showOnScreen(entry.item, !!force);
  }

  items.forEach((item, i) => {
    const li = el("li");
    li.setAttribute("data-scroll-fx", "");
    li.style.setProperty("--stagger", String(i % 3));
    const btn = el("button", "clip");
    btn.type = "button";
    btn.setAttribute("aria-label", `${item.title}${item.fandom ? ", fandom edit" : ""}, ${groupOf(item)}, ${item.year}. ${actionFor(item)}`);
    const thumb = el("span", "clip-thumb");
    thumb.appendChild(pictureFor(item, 640, 360, ""));
    thumb.insertAdjacentHTML("beforeend", `<span class="clip-progress" aria-hidden="true"></span>`);
    btn.appendChild(thumb);
    btn.insertAdjacentHTML("beforeend",
      `<span class="clip-kind"><span>${esc(groupOf(item))}</span><span>${esc(item.year)}</span></span>` +
      `<span class="clip-title">${titleHTML(item)}</span>`);
    const entry = { item, btn };
    btn.addEventListener("pointerenter", (e) => {
      select(entry, true);
      if(e.pointerType !== "touch") startCardPreview(thumb, item);
    });
    btn.addEventListener("pointerleave", stopCardPreview);
    btn.addEventListener("focus", () => {
      select(entry, true);
      if(!isNarrow()) startCardPreview(thumb, item);
    });
    btn.addEventListener("blur", stopCardPreview);
    btn.addEventListener("click", () => openModal(item));
    li.appendChild(btn);
    gridEl.appendChild(li);
    playlist.push(entry);
  });

  if(playlist.length) select(playlist[0], false);

  const api = { pauseAll, resumeRoom, nudgePlay };
  screenRooms[cfg.scene] = api;
  return api;
}

/* ============================================================
   PHOTOGRAPHY PRINT-STACKS GRID
   ============================================================ */
function renderPhotos(){
  const grid = document.getElementById("photos-grid");
  const countEl = document.getElementById("photos-count");
  const albums = (CONTENT.work || []).filter(w => w.category === "photography" && w.images && w.images.length);
  if(countEl){
    countEl.textContent = `${String(albums.length).padStart(2, "0")} albums`;
  }
  if(!grid) return;
  grid.innerHTML = "";

  albums.forEach((album, i) => {
    const li = el("li");
    li.setAttribute("data-scroll-fx", "");
    li.style.setProperty("--stagger", String(i % 3));
    const btn = el("button", "stack");
    btn.type = "button";
    btn.setAttribute("aria-label", `${album.title}, ${album.images.length} photos. Open slideshow`);

    const img1 = album.images[0];
    const img2 = album.images[1] || img1;
    const img3 = album.images[2] || img2;

    btn.innerHTML = `
      <span class="stack-cards">
        <span class="stack-card stack-c3"><img src="${esc(img3)}" alt="" loading="lazy" decoding="async"></span>
        <span class="stack-card stack-c2"><img src="${esc(img2)}" alt="" loading="lazy" decoding="async"></span>
        <span class="stack-card stack-c1"><img src="${esc(img1)}" alt="" loading="lazy" decoding="async"></span>
      </span>
      <span class="stack-meta-wrap">
        <span class="stack-title">${esc(album.title)}</span>
        <span class="stack-meta">${album.images.length} photo${album.images.length === 1 ? "" : "s"} · ${esc(album.year)}</span>
      </span>`;

    btn.addEventListener("click", () => openModal(album));
    leafThrough(btn, album);
    li.appendChild(btn);
    grid.appendChild(li);
  });
}

function leafThrough(btn, album){
  if(album.images.length < 2) return;
  const top = btn.querySelector(".stack-c1 img");
  if(!top) return;
  let i = 0, timer = null;
  const start = () => {
    if(timer || reducedMotion()) return;
    timer = setInterval(() => {
      i = (i + 1) % album.images.length;
      top.src = album.images[i];
    }, 820);
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
    i = 0;
    top.src = album.images[0];
  };
  btn.addEventListener("pointerenter", start);
  btn.addEventListener("pointerleave", stop);
  btn.addEventListener("focus", start);
  btn.addEventListener("blur", stop);
}

/* ============================================================
   ABOUT, STATS & ROLES
   ============================================================ */
let statsAnimated = false;

function renderAbout(){
  const paras = (CONTENT.about && CONTENT.about.paragraphs) || [];
  const leadEl = document.getElementById("about-lead");
  const moreEl = document.getElementById("about-more");
  const quoteEl = document.getElementById("about-quote");
  const kitEl = document.getElementById("kit");

  if(leadEl) leadEl.textContent = paras[0] || "";
  if(moreEl) moreEl.innerHTML = paras.slice(1).map(p => `<p>${esc(p)}</p>`).join("");
  if(quoteEl && CONTENT.hero && CONTENT.hero.blurb){
    quoteEl.textContent = `${CONTENT.hero.blurb}${CONTENT.hero.blurbBy ? " — " + CONTENT.hero.blurbBy : ""}`;
  }
  if(kitEl){
    kitEl.innerHTML = ((CONTENT.about && CONTENT.about.kit) || []).map(k => `<li>${esc(k)}</li>`).join("");
  }

  window.TK_PORTRAIT = (CONTENT.about && CONTENT.about.portrait) || null;
  const wrap = document.querySelector(".portrait-wrap");
  if(!window.TK_PORTRAIT){
    if(wrap) wrap.hidden = true;
  } else {
    const stage = document.getElementById("portrait-stage");
    const credit = document.getElementById("portrait-credit");
    if(stage) stage.setAttribute("aria-label", `Portrait of ${CONTENT.name}`);
    if(credit) credit.textContent = (CONTENT.about && CONTENT.about.portraitCredit) || "";
  }
}

function renderStats(){
  const wrap = document.getElementById("stats");
  const stats = CONTENT.stats || [];
  if(!wrap) return;
  if(!stats.length){ wrap.style.display = "none"; return; }
  wrap.innerHTML = stats.map(s => {
    const match = String(s.value).match(/^(\d+)(.*)$/);
    const attrs = match ? ` data-target="${match[1]}" data-suffix="${esc(match[2])}"` : "";
    return `<div><dt>${esc(s.label)}</dt><dd${attrs}>${esc(s.value)}</dd></div>`;
  }).join("");
}

function triggerStatsCountUp(){
  if(statsAnimated || reducedMotion()) return;
  const section = document.getElementById("stats");
  if(!section) return;
  const values = section.querySelectorAll("dd[data-target]");
  if(!values.length) return;
  statsAnimated = true;
  values.forEach(v => {
    const target = parseInt(v.dataset.target, 10);
    const suffix = v.dataset.suffix || "";
    const start = performance.now();
    v.textContent = "0" + suffix;
    function tick(now){
      const p = Math.min((now - start) / 920, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      v.textContent = Math.round(target * eased) + suffix;
      if(p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}

function renderHistory(){
  const wrap = document.getElementById("timeline");
  if(!wrap) return;
  wrap.innerHTML = "";
  (CONTENT.history || []).forEach((h) => {
    const hasBody = !!(h.body && h.body.trim());
    const row = el("div", "credit-row");
    row.setAttribute("data-scroll-fx", "");
    row.innerHTML = `
      <span class="credit-time">${esc(h.time)}</span>
      <span class="credit-title">${esc(h.title)}</span>
      <span class="credit-org">${esc(h.org || "")}</span>
      ${hasBody ? `<p class="credit-body">${esc(h.body)}</p>` : ""}`;
    wrap.appendChild(row);
  });
}

/* ============================================================
   CONTACT & SOCIALS
   ============================================================ */
function renderContact(){
  const email = (CONTENT.contact && CONTENT.contact.email) || "";
  const a = document.getElementById("contact-email");
  if(a){
    a.href = `mailto:${email}`;
    a.setAttribute("aria-label", `Email ${email}`);
    const at = email.indexOf("@");
    const split = at > 0 && (email.length > 24 || isNarrow());
    a.innerHTML = split
      ? `<span aria-hidden="true">${esc(email.slice(0, at + 1))}</span><span aria-hidden="true">${esc(email.slice(at + 1))}</span>`
      : `<span aria-hidden="true">${esc(email)}</span>`;
  }

  const yr = document.getElementById("year");
  const fineName = document.getElementById("fine-name");
  const barMark = document.getElementById("bar-mark");
  if(yr) yr.textContent = String(new Date().getFullYear());
  if(fineName) fineName.textContent = CONTENT.name || "Tharun Kumar";
  if(barMark && CONTENT.name) barMark.textContent = CONTENT.name.toUpperCase();

  const linksHTML = ((CONTENT.contact && CONTENT.contact.socials) || [])
    .map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`)
    .join("");
  const footerSocials = document.getElementById("contact-socials");
  if(footerSocials) footerSocials.innerHTML = linksHTML;
  const menuSocials = document.getElementById("menu-socials");
  if(menuSocials) menuSocials.innerHTML = linksHTML + (email ? `<a href="mailto:${esc(email)}">Email</a>` : "");
}

/* ============================================================
   MULTI-SCENE NAVIGATION WITH OPTICAL SHUTTER WIPE
   ============================================================ */
function applyScene(sceneId){
  if(!VALID_SCENES.includes(sceneId)) sceneId = "hub";
  currentScene = sceneId;
  document.body.dataset.activeScene = sceneId;

  // Pause screening rooms when leaving them
  Object.keys(screenRooms).forEach(k => {
    if(k !== sceneId) screenRooms[k].pauseAll();
  });

  // Toggle visible scene
  document.querySelectorAll(".scene[data-scene]").forEach(sec => {
    const match = sec.dataset.scene === sceneId;
    sec.hidden = !match;
    sec.classList.toggle("is-active", match);
    sec.classList.remove("is-entered");
  });

  // Update bottom Studio Dock active button
  document.querySelectorAll(".dock-btn[data-go-scene]").forEach(btn => {
    btn.classList.toggle("is-active", btn.dataset.goScene === sceneId);
  });

  // Sync top bar scrolled state and scroll position
  window.scrollTo({ top: 0, behavior: "instant" });
  const bar = document.getElementById("site-bar");
  if(bar){
    bar.classList.remove("is-hidden", "is-scrolled");
  }

  // Toggle 3D lens WebGL render loop cleanly
  if(window.tkLens3D && typeof window.tkLens3D.setVisible === "function"){
    window.tkLens3D.setVisible(sceneId === "hub");
  }

  // Trigger screening room playback SYNCHRONOUSLY while inside the user click/tap gesture!
  if(screenRooms[sceneId]) screenRooms[sceneId].resumeRoom();

  // Trigger scene-specific visual hydration
  const activeEl = document.querySelector(`.scene[data-scene="${sceneId}"]`);
  requestAnimationFrame(() => {
    if(activeEl) activeEl.classList.add("is-entered");
    if(sceneId === "about"){
      triggerStatsCountUp();
      window.dispatchEvent(new Event("resize"));
    }
    if(sceneId === "contact"){
      fitEmail();
    }
    updateScrollFX();
  });

  // Keep URL hash in sync without scrolling
  const desiredHash = `#${sceneId}`;
  if(window.location.hash !== desiredHash){
    try{ history.replaceState(null, "", desiredHash); }catch(_){}
  }
}

window.tkNavigateScene = function(sceneId, instant){
  if(!VALID_SCENES.includes(sceneId)) sceneId = "hub";
  if(sceneId === currentScene && !instant){
    if(screenRooms[sceneId]) screenRooms[sceneId].nudgePlay();
    window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
    return;
  }
  if(isTransitioning) return;

  const wipe = document.getElementById("scene-wipe");
  if(instant || reducedMotion() || !wipe){
    applyScene(sceneId);
    return;
  }

  // Switch scene & start video SYNCHRONOUSLY inside the user's tap gesture while the optical shutter flashes cleanly over the swap
  isTransitioning = true;
  wipe.classList.add("is-shut");
  applyScene(sceneId);

  setTimeout(() => {
    wipe.classList.remove("is-shut");
    setTimeout(() => { isTransitioning = false; }, 260);
  }, 200);
};

// Backwards-compatible alias
window.tkJumpToCategory = function(cat){
  window.tkNavigateScene(VALID_SCENES.includes(cat) ? cat : "films");
};

/* ============================================================
   FOURMULA.AI SCROLL-DRIVEN MOTION CHOREOGRAPHY & PROGRESS
   ============================================================ */
let scrollRaf = 0;

function updateScrollFX(){
  scrollRaf = 0;
  const bar = document.getElementById("scroll-bar");
  const activeSceneEl = document.querySelector(`.scene[data-scene="${currentScene}"]`);

  if(currentScene === "hub" || !activeSceneEl){
    if(bar) bar.style.transform = "scaleX(0)";
    return;
  }

  // Update top scroll progress ribbon
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const progress = Math.max(0, Math.min(1, window.scrollY / maxScroll));
  if(bar) bar.style.transform = `scaleX(${progress.toFixed(4)})`;

  if(reducedMotion()) return;

  // Update --sp (0 -> 1) continuously as each motion block scrolls into focus
  const vh = window.innerHeight || 800;
  const nodes = activeSceneEl.querySelectorAll("[data-scroll-fx]");
  nodes.forEach(node => {
    const r = node.getBoundingClientRect();
    // 0 when top enters below bottom edge, 1 by the time top reaches 68% viewport height
    const raw = (vh * 0.98 - r.top) / (vh * 0.34);
    const sp = Math.max(0, Math.min(1, raw));
    const eased = 1 - Math.pow(1 - sp, 2.4);
    node.style.setProperty("--sp", eased.toFixed(3));
  });
}

function scheduleScrollFX(){
  if(!scrollRaf) scrollRaf = requestAnimationFrame(updateScrollFX);
}

/* ============================================================
   MODAL & ALBUM SLIDESHOW
   ============================================================ */
let lastFocused = null;
const album = {
  images: [],
  captions: [],
  index: 0,
  playing: false,
  raf: null,
  startedAt: 0,
  hold: 4000,
  paused: false,
};

function openModal(item){
  const modal = document.getElementById("modal");
  if(!modal) return;
  lastFocused = document.activeElement;

  // Pause screening monitor while modal is open
  if(screenRooms[currentScene]) screenRooms[currentScene].pauseAll();

  document.getElementById("modal-title").innerHTML = titleHTML(item);
  document.getElementById("modal-meta").textContent = `${labelFor(item.category)} · ${item.role || ""} · ${item.year || ""}`;
  document.getElementById("modal-desc").textContent = item.description || "";

  const singleWrap = document.getElementById("modal-single");
  const embedWrap = document.getElementById("modal-embed");
  const albumWrap = document.getElementById("modal-album");
  singleWrap.style.display = "none";
  embedWrap.style.display = "none";
  albumWrap.style.display = "none";
  stopAlbum();

  const igSrc = instagramEmbed(item.instagram);

  if(item.images && item.images.length){
    albumWrap.style.display = "block";
    startAlbum(item.images, item.captions);
  } else if(igSrc){
    embedWrap.style.display = "block";
    document.getElementById("ig-frame").innerHTML =
      `<iframe src="${esc(igSrc)}" title="${esc(item.title)}" scrolling="no" allowtransparency="true" allowfullscreen></iframe>`;
  } else {
    singleWrap.style.display = "block";
    const thumb = document.getElementById("modal-thumb");
    const videoSrc = resolveVideo(item.video);
    thumb.innerHTML = "";
    if(videoSrc && isVideoFile(videoSrc)){
      const v = document.createElement("video");
      v.controls = true;
      v.autoplay = true;
      v.playsInline = true;
      v.preload = "metadata";
      if(item.image) v.poster = item.image;
      v.src = videoSrc;
      if(item.preview && item.preview !== videoSrc){
        v.addEventListener("error", () => {
          if(v.dataset.fallback) return;
          v.dataset.fallback = "1";
          v.src = item.preview;
          v.load();
          v.play().catch(() => {});
        });
      }
      thumb.appendChild(v);
    } else if(videoSrc){
      thumb.innerHTML = `<iframe src="${esc(videoSrc)}" allowfullscreen allow="autoplay; encrypted-media; picture-in-picture" title="${esc(item.title)}"></iframe>`;
    } else {
      thumb.appendChild(pictureFor(item, 1600, 900, item.title));
    }
  }

  const link = document.getElementById("modal-link");
  const href = item.link || item.instagram || null;
  if(href){
    link.href = href;
    link.textContent = item.link ? "View project" : "Open on Instagram";
    link.style.display = "inline-flex";
  } else {
    link.style.display = "none";
  }

  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  document.getElementById("modal-close").focus();
}

function closeModal(){
  const modal = document.getElementById("modal");
  if(!modal || !modal.classList.contains("open")) return;
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
  stopAlbum();
  document.getElementById("modal-thumb").innerHTML = "";
  document.getElementById("ig-frame").innerHTML = "";
  document.getElementById("album-main").innerHTML = "";
  if(screenRooms[currentScene]) screenRooms[currentScene].resumeRoom();
  if(lastFocused && lastFocused.focus) lastFocused.focus();
}

function trapFocus(e){
  const modal = document.getElementById("modal");
  if(e.key !== "Tab" || !modal || !modal.classList.contains("open")) return;
  const focusable = [...modal.querySelectorAll("button, a[href], iframe, [data-thumb]")]
    .filter(n => n.offsetParent !== null);
  if(!focusable.length) return;
  const first = focusable[0], last = focusable[focusable.length - 1];
  if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
}

function startAlbum(images, captions){
  album.images = images;
  album.captions = captions || [];
  album.index = 0;
  album.paused = false;
  renderAlbumFrame();
  buildAlbumThumbs();
  album.playing = !reducedMotion() && images.length > 1;
  syncToggle();
  if(album.playing) tickAlbum(true);
}

function stopAlbum(){
  album.playing = false;
  if(album.raf) cancelAnimationFrame(album.raf);
  album.raf = null;
  album.images = [];
  setBar(0);
}

function tickAlbum(restart){
  if(restart) album.startedAt = performance.now();
  if(album.raf) cancelAnimationFrame(album.raf);
  const step = (now) => {
    if(!album.playing){ album.raf = null; return; }
    if(album.paused){ album.startedAt = now; setBar(0); album.raf = requestAnimationFrame(step); return; }
    const p = Math.min((now - album.startedAt) / album.hold, 1);
    setBar(p);
    if(p >= 1){
      goAlbum(album.index + 1, false);
      album.startedAt = now;
    }
    album.raf = requestAnimationFrame(step);
  };
  album.raf = requestAnimationFrame(step);
}

function setBar(p){
  const bar = document.getElementById("album-bar");
  if(bar) bar.style.transform = `scaleX(${p})`;
}

function goAlbum(n, fromUser){
  if(!album.images.length) return;
  album.index = (n + album.images.length) % album.images.length;
  renderAlbumFrame();
  markAlbumThumb();
  if(fromUser && album.playing) tickAlbum(true);
}

function renderAlbumFrame(){
  const main = document.getElementById("album-main");
  const src = album.images[album.index];
  const img = el("img");
  img.src = src;
  const cap = (album.captions || [])[album.index] || "";
  img.alt = cap || `Photo ${album.index + 1} of ${album.images.length}`;
  const capEl = document.getElementById("album-caption");
  if(capEl) capEl.textContent = cap;
  main.innerHTML = "";
  main.appendChild(img);
  const count = document.getElementById("album-count");
  if(count) count.textContent = `${album.index + 1} / ${album.images.length}`;
}

function buildAlbumThumbs(){
  const thumbs = document.getElementById("album-thumbs");
  if(!thumbs) return;
  thumbs.innerHTML = "";
  album.images.forEach((src, i) => {
    const btn = el("button", `album-thumb${i === album.index ? " active" : ""}`);
    btn.type = "button";
    btn.setAttribute("data-thumb", "");
    btn.setAttribute("aria-label", `Show photo ${i + 1}`);
    btn.innerHTML = `<img src="${esc(src)}" alt="" loading="lazy">`;
    btn.addEventListener("click", () => goAlbum(i, true));
    thumbs.appendChild(btn);
  });
}

function markAlbumThumb(){
  const thumbs = document.querySelectorAll("#album-thumbs .album-thumb");
  thumbs.forEach((t, i) => t.classList.toggle("active", i === album.index));
  const active = thumbs[album.index];
  if(active && active.scrollIntoView){
    active.scrollIntoView({ block: "nearest", inline: "center", behavior: reducedMotion() ? "auto" : "smooth" });
  }
}

function syncToggle(){
  const btn = document.getElementById("album-toggle");
  if(!btn) return;
  const single = album.images.length < 2;
  btn.style.display = single ? "none" : "inline-grid";
  btn.classList.toggle("is-paused", !album.playing);
  btn.setAttribute("aria-label", album.playing ? "Pause slideshow" : "Play slideshow");
}

function toggleAlbum(){
  if(album.images.length < 2) return;
  album.playing = !album.playing;
  syncToggle();
  if(album.playing) tickAlbum(true);
  else {
    if(album.raf) cancelAnimationFrame(album.raf);
    album.raf = null;
    setBar(0);
  }
}

function initAlbumControls(){
  const stage = document.getElementById("album-stage");
  if(!stage) return;
  document.getElementById("album-prev").addEventListener("click", () => goAlbum(album.index - 1, true));
  document.getElementById("album-next").addEventListener("click", () => goAlbum(album.index + 1, true));
  document.getElementById("album-toggle").addEventListener("click", toggleAlbum);

  stage.addEventListener("mouseenter", () => { album.paused = true; });
  stage.addEventListener("mouseleave", () => { album.paused = false; album.startedAt = performance.now(); });

  let x0 = null;
  stage.addEventListener("touchstart", (e) => { x0 = e.changedTouches[0].clientX; }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    if(x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if(Math.abs(dx) > 40) goAlbum(album.index + (dx < 0 ? 1 : -1), true);
    x0 = null;
  }, { passive: true });
}

/* ============================================================
   LIVE CHENNAI CLOCK (Asia/Kolkata)
   ============================================================ */
function initClock(){
  const primary = document.getElementById("clock-time");
  const mirrors = [...document.querySelectorAll(".clock-time-mirror")];
  if(!primary && !mirrors.length) return;
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  function update(){
    const t = fmt.format(new Date());
    if(primary) primary.textContent = t;
    mirrors.forEach(m => { m.textContent = t; });
  }
  update();
  setInterval(update, 1000);
}

/* ============================================================
   FULL-SCREEN LETTER-STAGGER MENU OVERLAY
   ============================================================ */
function initMenu(){
  const overlay = document.getElementById("site-menu");
  const openBtn = document.getElementById("menu-open");
  const closeBtn = document.getElementById("menu-close");
  if(!overlay || !openBtn) return;

  overlay.querySelectorAll(".menu-word[data-stagger]").forEach(elWord => {
    const raw = elWord.dataset.stagger || elWord.textContent;
    elWord.setAttribute("aria-label", raw);
    elWord.innerHTML = [...raw].map((ch, i) => {
      const safe = ch === " " ? "&nbsp;" : esc(ch);
      return `<span class="ch" aria-hidden="true" style="--i:${i}"><span>${safe}</span><span>${safe}</span></span>`;
    }).join("");
  });

  function setOpen(open){
    overlay.classList.toggle("is-open", open);
    overlay.setAttribute("aria-hidden", String(!open));
    openBtn.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
    if(open && closeBtn) closeBtn.focus();
    else if(!open) openBtn.focus();
  }

  openBtn.addEventListener("click", () => setOpen(true));
  if(closeBtn) closeBtn.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (e) => {
    if(e.key === "Escape" && overlay.classList.contains("is-open")) setOpen(false);
  });

  overlay.querySelectorAll(".menu-item[data-nav]").forEach(btn => {
    btn.addEventListener("click", () => {
      const dest = btn.dataset.nav;
      setOpen(false);
      window.tkNavigateScene(dest);
    });
  });
}

/* ============================================================
   COLLAPSIBLE BOTTOM STUDIO DOCK & SCENE TRIGGERS
   ============================================================ */
function initControls(){
  // All scene navigation buttons across header, banners, next-chapter bars, and dock
  document.querySelectorAll("[data-go-scene]").forEach(btn => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-go-scene");
      window.tkNavigateScene(target);
    });
  });

  // Skip link
  const skip = document.querySelector(".skip");
  if(skip){
    skip.addEventListener("click", (e) => {
      e.preventDefault();
      window.tkNavigateScene("films");
    });
  }

  // Collapsible studio dock toggle + H shortcut
  const dockWrap = document.getElementById("studio-dock");
  const dockToggle = document.getElementById("dock-toggle");
  function toggleDock(){
    if(!dockWrap || !dockToggle) return;
    const collapsed = dockWrap.classList.toggle("is-collapsed");
    dockToggle.setAttribute("aria-expanded", String(!collapsed));
    dockToggle.setAttribute("aria-label", collapsed ? "Expand studio dock" : "Collapse studio dock");
  }
  if(dockToggle) dockToggle.addEventListener("click", toggleDock);

  // 3D Explode View button
  const explodeBtn = document.getElementById("dock-explode");
  if(explodeBtn){
    explodeBtn.addEventListener("click", () => {
      if(window.tkLens3D && typeof window.tkLens3D.toggleExplode === "function"){
        const state = window.tkLens3D.toggleExplode();
        explodeBtn.setAttribute("aria-pressed", String(!!state));
        explodeBtn.textContent = state ? "Assemble 3D" : "Explode 3D";
      }
    });
  }

  // Next Frame button on Hub
  const nextBtn = document.getElementById("dock-next");
  if(nextBtn){
    nextBtn.addEventListener("click", () => {
      if(window.tkLens3D && typeof window.tkLens3D.nextFrame === "function"){
        window.tkLens3D.nextFrame();
      }
    });
  }

  // Keyboard shortcuts: H toggles dock, 1-6 switches scenes when no modal/menu open
  document.addEventListener("keydown", (e) => {
    if(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const modalOpen = document.getElementById("modal")?.classList.contains("open");
    const menuOpen = document.getElementById("site-menu")?.classList.contains("is-open");
    if(modalOpen || menuOpen) return;
    if(e.key === "h" || e.key === "H"){
      toggleDock();
    }
  });

  // Hub scroll-wheel focus-ring pull on the 3D cinema lens
  window.addEventListener("wheel", (e) => {
    if(currentScene !== "hub") return;
    const modalOpen = document.getElementById("modal")?.classList.contains("open");
    const menuOpen = document.getElementById("site-menu")?.classList.contains("is-open");
    if(modalOpen || menuOpen) return;
    if(window.tkLens3D && typeof window.tkLens3D.nudgeScroll === "function"){
      window.tkLens3D.nudgeScroll(e.deltaY);
    }
  }, { passive: true });
}

/* ============================================================
   TOP BAR SCROLL BEHAVIOR
   ============================================================ */
function initBar(){
  const bar = document.getElementById("site-bar");
  if(!bar) return;
  let lastY = window.scrollY;
  window.addEventListener("scroll", () => {
    scheduleScrollFX();
    const y = window.scrollY;
    bar.classList.toggle("is-scrolled", y > 28);
    const down = y > lastY && y > window.innerHeight * 0.45;
    const modalOpen = document.getElementById("modal")?.classList.contains("open");
    const menuOpen = document.getElementById("site-menu")?.classList.contains("is-open");
    bar.classList.toggle("is-hidden", currentScene !== "hub" && down && !modalOpen && !menuOpen);
    lastY = y;
  }, { passive: true });
  bar.addEventListener("focusin", () => bar.classList.remove("is-hidden"));
}

/* ============================================================
   BOOTSTRAP
   ============================================================ */
document.addEventListener("DOMContentLoaded", () => {
  document.title = `${CONTENT.name} — ${CONTENT.role}`;
  normalizeAlbums();

  // Build each dedicated scene
  createScreeningRoom({
    scene: "films",
    category: "films",
    screenId: "films-screen",
    posterId: "films-screen-poster",
    videoId: "films-screen-video",
    infoId: "films-screen-info",
    gridId: "films-grid",
    countId: "films-count",
  });
  createScreeningRoom({
    scene: "edits",
    category: "edits",
    screenId: "edits-screen",
    posterId: "edits-screen-poster",
    videoId: "edits-screen-video",
    infoId: "edits-screen-info",
    gridId: "edits-grid",
    countId: "edits-count",
  });

  // Global iOS/mobile touch/pointer unlock so any interaction immediately starts paused preview videos
  const unlockPreviews = () => {
    if(screenRooms[currentScene]) screenRooms[currentScene].nudgePlay();
  };
  window.addEventListener("pointerdown", unlockPreviews, { passive: true });
  window.addEventListener("touchstart", unlockPreviews, { passive: true });
  renderPhotos();
  renderAbout();
  renderStats();
  renderHistory();
  renderContact();

  initBar();
  initClock();
  initMenu();
  initControls();
  initAlbumControls();

  // Resolve initial scene from URL hash (defaults to 3D Lens Hub)
  const hashScene = window.location.hash.replace(/^#/, "").toLowerCase();
  applyScene(VALID_SCENES.includes(hashScene) ? hashScene : "hub");

  window.addEventListener("hashchange", () => {
    const target = window.location.hash.replace(/^#/, "").toLowerCase();
    if(VALID_SCENES.includes(target) && target !== currentScene){
      window.tkNavigateScene(target);
    }
  });

  // Fonts & intro readiness
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    fitEmail();
    const ready = () => requestAnimationFrame(() => document.documentElement.classList.add("is-ready"));
    (window.__tkIntro || Promise.resolve()).then(ready);
  });
  if(document.fonts) document.fonts.addEventListener("loadingdone", fitEmail);
  window.addEventListener("load", () => { fitEmail(); updateScrollFX(); });

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      renderContact();
      fitEmail();
      updateScrollFX();
    }, 120);
  });

  document.getElementById("modal-close").addEventListener("click", closeModal);
  document.getElementById("modal").addEventListener("click", (e) => {
    if(e.target.id === "modal") closeModal();
  });
  document.addEventListener("keydown", (e) => {
    trapFocus(e);
    if(e.key === "Escape") closeModal();
    const modalOpen = document.getElementById("modal")?.classList.contains("open");
    if(modalOpen && album.images.length){
      if(e.key === "ArrowLeft") goAlbum(album.index - 1, true);
      if(e.key === "ArrowRight") goAlbum(album.index + 1, true);
    }
  });
});
