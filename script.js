const root = document.documentElement;
const header = document.querySelector(".site-header");
const menuButton = document.querySelector(".menu-toggle");
const navigation = document.querySelector(".site-nav");
const hero = document.querySelector(".hero");
const heroChapter = document.querySelector(".hero-chapter");

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const mobileNavigation = window.matchMedia("(max-width: 640px)");
const desktopMotion = window.matchMedia("(min-width: 901px) and (min-height: 600px)");
const supportsIntersectionObserver = "IntersectionObserver" in window;

function setNavigationOpen(isOpen) {
  if (!menuButton || !navigation) {
    return;
  }

  menuButton.setAttribute("aria-expanded", String(isOpen));
  menuButton.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
  navigation.classList.toggle("is-open", isOpen);
}

function syncNavigationForViewport() {
  if (mobileNavigation.matches) {
    setNavigationOpen(false);
  } else {
    setNavigationOpen(true);
  }
}

if (menuButton && navigation) {
  menuButton.addEventListener("click", () => {
    const isOpen = menuButton.getAttribute("aria-expanded") !== "true";
    setNavigationOpen(isOpen);
  });

  navigation.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("a") && mobileNavigation.matches) {
      setNavigationOpen(false);
      menuButton.focus();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && mobileNavigation.matches && menuButton.getAttribute("aria-expanded") === "true") {
      setNavigationOpen(false);
      menuButton.focus();
    }
  });

  mobileNavigation.addEventListener("change", syncNavigationForViewport);
  syncNavigationForViewport();
}

const revealTargets = document.querySelectorAll("[data-reveal]");
let revealObserver;

if (supportsIntersectionObserver && !reducedMotion.matches) {
  revealObserver = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 },
  );

  revealTargets.forEach((target) => revealObserver.observe(target));
  root.classList.add("js");
}

root.classList.add("menu-ready");

const sectionLinks = document.querySelectorAll('.site-nav a[href^="#"]');
const observedSections = document.querySelectorAll("#projects, #experience, #education, #connect");

if (supportsIntersectionObserver) {
  const activeSectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) {
          return;
        }

        sectionLinks.forEach((link) => {
          if (link.hash === `#${entry.target.id}`) {
            link.setAttribute("aria-current", "location");
          } else {
            link.removeAttribute("aria-current");
          }
        });
      });
    },
    { rootMargin: "-25% 0px -65% 0px" },
  );

  observedSections.forEach((section) => activeSectionObserver.observe(section));
}

// One real project card travels from the hero through Projects 01, 02, and 03.
const featuredScenes = Array.from(document.querySelectorAll(".feature-scene"));
const firstScene = featuredScenes[0];
const featuredArtworks = featuredScenes.map(scene => scene.querySelector(".project-art"));
const firstArtwork = featuredArtworks[0];
const heroCopy = document.querySelector(".hero-copy");
const heroScrollCue = document.querySelector(".hero-scroll-cue");
const firstCopy = firstScene.querySelector(".feature-copy");
const sceneArtworks = new Map(featuredScenes.map((scene, index) => [scene, featuredArtworks[index]]));
const nearbyScenes = new Set();
let heroNearby = true;
let motionFrame = 0;
let geometry = null;
let needsMeasure = true;
let storyProgress = 0;
const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => value * value * (3 - 2 * value);
const mix = (from, to, progress) => from + (to - from) * progress;
const relayRest = 0.16;
const anyArtworkOpen = () => featuredArtworks.some(artwork => artwork?.open);
const storyEnabled = () => desktopMotion.matches && !reducedMotion.matches && !anyArtworkOpen();

document.addEventListener("click", event => {
  if (!(event.target instanceof Node)) return;
  if (event.target instanceof Element && event.target.closest(".garmin-lightbox")) return;

  document.querySelectorAll(".project-art[open], .compact-art[open]").forEach(artwork => {
    if (artwork.contains(event.target)) return;
    if (artwork.matches(".art-garmin") && artwork.closest(".scene-garmin")?.contains(event.target)) return;
    artwork.open = false;
  });
});

const garminLightbox = document.querySelector(".garmin-lightbox");
const garminLightboxImage = garminLightbox?.querySelector("img");
const garminLightboxCanvas = garminLightbox?.querySelector(".garmin-lightbox-canvas");
const garminLightboxCaption = garminLightbox?.querySelector("#garmin-lightbox-caption");
const garminLightboxViewport = garminLightbox?.querySelector(".garmin-lightbox-viewport");
const garminZoomLevel = garminLightbox?.querySelector(".garmin-lightbox-zoom-level");
const garminZoomOut = garminLightbox?.querySelector(".garmin-lightbox-zoom-out");
const garminZoomIn = garminLightbox?.querySelector(".garmin-lightbox-zoom-in");
let garminLightboxTrigger = null;
let garminPageScrollY = 0;
let garminBodyStyles = null;
let garminZoom = 1;
const garminMinZoom = 0.5;
const garminMaxZoom = 4;
const garminZoomStep = 1.25;

function updateGarminZoom() {
  if (!garminLightboxImage || !garminLightboxCanvas || !garminZoomLevel || !garminLightboxViewport) return;

  const imageWidth = garminLightboxViewport.clientWidth * garminZoom;
  const imageHeight = garminLightboxImage.naturalWidth
    ? imageWidth * garminLightboxImage.naturalHeight / garminLightboxImage.naturalWidth
    : 0;
  garminLightboxImage.style.width = `${imageWidth}px`;
  garminLightboxCanvas.style.width = `${Math.max(garminLightboxViewport.clientWidth, imageWidth)}px`;
  garminLightboxCanvas.style.height = `${Math.max(garminLightboxViewport.clientHeight, imageHeight)}px`;
  garminZoomLevel.value = `${Math.round(garminZoom * 100)}%`;
  if (garminZoomOut) garminZoomOut.disabled = garminZoom <= garminMinZoom;
  if (garminZoomIn) garminZoomIn.disabled = garminZoom >= garminMaxZoom;
}

function centerGarminHorizontally(scrollTop = garminLightboxViewport?.scrollTop ?? 0) {
  if (!garminLightboxViewport) return;

  const left = Math.max(0, (garminLightboxViewport.scrollWidth - garminLightboxViewport.clientWidth) / 2);
  const top = Math.min(scrollTop, garminLightboxViewport.scrollHeight - garminLightboxViewport.clientHeight);
  garminLightboxViewport.scrollLeft = left;
  garminLightboxViewport.scrollTop = Math.max(0, top);
}

function setGarminZoom(nextZoom) {
  garminZoom = Math.min(garminMaxZoom, Math.max(garminMinZoom, nextZoom));
  updateGarminZoom();
}

function zoomGarminCentered(nextZoom) {
  const previousZoom = garminZoom;
  const currentScrollTop = garminLightboxViewport?.scrollTop ?? 0;
  setGarminZoom(nextZoom);
  centerGarminHorizontally(currentScrollTop * garminZoom / previousZoom);
}

document.querySelectorAll(".garmin-image-button").forEach(button => {
  button.addEventListener("click", () => {
    if (!garminLightbox || !garminLightboxImage || !garminLightboxCaption) return;

    garminLightboxTrigger = button;
    garminPageScrollY = window.scrollY;
    garminBodyStyles = {
      position: document.body.style.position,
      top: document.body.style.top,
      left: document.body.style.left,
      right: document.body.style.right,
      width: document.body.style.width,
      overflow: document.body.style.overflow,
    };
    document.body.style.position = "fixed";
    document.body.style.top = `-${garminPageScrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    document.body.style.overflow = "hidden";

    garminLightboxImage.src = button.dataset.lightboxSrc;
    garminLightboxImage.alt = button.dataset.lightboxAlt;
    garminLightboxCaption.textContent = button.dataset.lightboxCaption;
    garminLightbox.showModal();
    setGarminZoom(1);
    if (garminLightboxViewport) {
      garminLightboxViewport.scrollLeft = 0;
      garminLightboxViewport.scrollTop = 0;
    }
    if (garminLightboxImage.complete) {
      updateGarminZoom();
      centerGarminHorizontally(0);
    }
    garminLightbox.querySelector(".garmin-lightbox-close")?.focus();
  });
});

garminLightboxImage?.addEventListener("load", () => {
  updateGarminZoom();
  centerGarminHorizontally();
});
garminZoomOut?.addEventListener("click", () => zoomGarminCentered(garminZoom / garminZoomStep));
garminZoomIn?.addEventListener("click", () => zoomGarminCentered(garminZoom * garminZoomStep));
garminLightboxViewport?.addEventListener("wheel", event => {
  if (!event.ctrlKey) return;

  event.preventDefault();
  const zoomFactor = Math.exp(-event.deltaY * 0.01);
  zoomGarminCentered(garminZoom * zoomFactor);
}, { passive: false });

garminLightbox?.querySelector(".garmin-lightbox-reset")?.addEventListener("click", () => {
  setGarminZoom(1);
  centerGarminHorizontally(0);
});

garminLightbox?.querySelector(".garmin-lightbox-close")?.addEventListener("click", () => {
  garminLightbox.close();
});

garminLightbox?.addEventListener("click", event => {
  if (event.target === garminLightbox) garminLightbox.close();
});

garminLightbox?.addEventListener("cancel", event => {
  event.preventDefault();
  garminLightbox.close();
});

garminLightbox?.addEventListener("close", () => {
  if (garminBodyStyles) {
    document.body.style.position = garminBodyStyles.position;
    document.body.style.top = garminBodyStyles.top;
    document.body.style.left = garminBodyStyles.left;
    document.body.style.right = garminBodyStyles.right;
    document.body.style.width = garminBodyStyles.width;
    document.body.style.overflow = garminBodyStyles.overflow;
  }

  const trigger = garminLightboxTrigger;
  const scrollY = garminPageScrollY;
  garminBodyStyles = null;
  garminLightboxTrigger = null;
  window.requestAnimationFrame(() => {
    trigger?.focus({ preventScroll: true });
    const scrollBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, scrollY);
    document.documentElement.style.scrollBehavior = scrollBehavior;
  });
});

function setCardVisualState(index, { visible, transform = "none", origin = "", active = false, settled = false, light = 0 }) {
  const scene = featuredScenes[index];
  const artwork = featuredArtworks[index];
  if (!scene || !artwork) return;

  scene.classList.toggle("is-settled", settled);
  if (light > 0) artwork.style.setProperty("--turn-light", light.toFixed(3));
  else artwork.style.removeProperty("--turn-light");
  artwork.style.opacity = visible ? "1" : "0";
  artwork.style.pointerEvents = visible ? "" : "none";
  artwork.style.transform = transform;
  artwork.style.transformOrigin = origin;
  scene.style.zIndex = active ? "6" : "";
}

function measureStory() {
  needsMeasure = false;
  if (!storyEnabled() || featuredArtworks.some(artwork => !artwork) || anyArtworkOpen()) {
    geometry = null;
    return;
  }
  // Measure the untransformed destinations only on layout changes, not scroll.
  featuredArtworks.forEach(artwork => artwork.style.removeProperty("transform"));
  const headerHeight = header?.offsetHeight || 76;
  const stageHeight = window.innerHeight - headerHeight;
  let previousEnd = 0;
  const slots = featuredArtworks.map((artwork, index) => {
    const bounds = artwork.getBoundingClientRect();
    const landingTop = Math.max(headerHeight + 50, (window.innerHeight - bounds.height + headerHeight) / 2);
    const top = bounds.top + window.scrollY;
    const end = Math.max(previousEnd + 1, top - landingTop);
    previousEnd = end;
    return {
      index,
      left: bounds.left + window.scrollX,
      top,
      width: bounds.width,
      height: bounds.height,
      centerX: bounds.left + window.scrollX + bounds.width / 2,
      centerY: top + bounds.height / 2,
      landingTop,
      end,
    };
  });
  const firstSlot = slots[0];
  const initialScale = Math.min(0.68, stageHeight * 0.55 / firstSlot.height);
  geometry = {
    slots,
    initialScale,
    startScale: Math.min(initialScale, window.innerWidth * 0.27 / firstSlot.width),
    startCenterX: window.innerWidth * 0.75,
    headerHeight,
    centerY: headerHeight + stageHeight * 0.54,
  };
  hero.style.setProperty("--rear-width", `${firstSlot.width * initialScale}px`);
  hero.style.setProperty("--rear-height", `${firstSlot.height * initialScale}px`);
  hero.style.setProperty("--rear-top", `${geometry.centerY - headerHeight - firstSlot.height * initialScale / 2}px`);
}

// Ease into and out of vertical travel without surging at the midpoint.
function verticalTravel(t) {
  const ramp = 0.18;
  if (t > 1 - ramp) return 1 - verticalTravel(1 - t);
  if (t >= ramp) return (t - ramp / 2) / (1 - ramp);
  const u = t / ramp;
  return ramp * u * u * (1 - u / 2) / (1 - ramp);
}

function renderRelaySegment(fromSlot, toSlot, progress, spinSign) {
  // Use only scroll position so reversing a flip retraces the same path.
  const t = ease(progress);
  const arriving = progress >= 0.5;
  const face = arriving ? toSlot : fromSlot;
  const atRest = progress === 0 || progress === 1;
  const lift = Math.sin(Math.PI * progress) ** 2;
  const dx = mix(fromSlot.centerX, toSlot.centerX, t) - face.centerX;
  const dy = mix(fromSlot.centerY, toSlot.centerY, verticalTravel(progress)) - face.centerY;
  const scale = mix(fromSlot.width, toSlot.width, t) / face.width * (1 - 0.065 * lift);
  // Leave a fine visible edge even when scrolling stops exactly halfway.
  const turn = 179.2 * (t - Number(arriving)) * spinSign;
  const transform = atRest ? "none" :
    `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) perspective(1600px) scale(${scale.toFixed(4)}) rotateY(${turn.toFixed(2)}deg)`;

  featuredArtworks.forEach((_, index) => {
    if (index !== face.index) {
      setCardVisualState(index, {visible: false});
      return;
    }
    setCardVisualState(index, {
      visible: true, transform, origin: "center", active: true,
      settled: atRest, light: lift * 0.34
    });
  });
}

function renderMotion() {
  motionFrame = 0;
  if (needsMeasure) measureStory();
  if (reducedMotion.matches) return;

  const scenePositions = Array.from(nearbyScenes, scene => ({scene, bounds: scene.getBoundingClientRect()}));
  if (geometry && storyEnabled()) {
    const g = geometry;
    const [s0, s1, s2] = g.slots;
    const xScroll = window.scrollX;
    const yScroll = window.scrollY;
    const p = clamp(yScroll / s0.end);
    storyProgress = p;
    // Travel directly from the hero's right side to the left-hand project slot.
    const chapterProgress = p;
    const pullback = ease(clamp(p / 0.65));
    const settle = ease(p);
    const scale = mix(g.startScale, 1, settle);
    const centerX = mix(g.startCenterX, s0.left + s0.width / 2, settle) - xScroll;
    const x = centerX - s0.width * scale / 2;
    const y = mix(g.centerY - s0.height * g.startScale / 2, s0.landingTop, settle) + Math.sin(Math.PI * p) * 65;
    const angle = mix(-6, 0, settle);
    const nameOpacity = 1 - ease(clamp(p / 0.45));
    const introOpacity = 1 - ease(clamp(p / 0.28));
    const copyOpacity = ease(clamp((chapterProgress - 0.46) / 0.34));

    hero.style.setProperty("--name-opacity", nameOpacity.toFixed(3));
    hero.style.setProperty("--name-y", `${-100 * pullback}px`);
    hero.style.setProperty("--intro-opacity", introOpacity.toFixed(3));
    const rearScale = scale;
    hero.style.setProperty("--rear-center", `${centerX}px`);
    hero.style.setProperty("--rear-width", `${s0.width * rearScale}px`);
    hero.style.setProperty("--rear-height", `${s0.height * rearScale}px`);
    hero.style.setProperty("--rear-top", `${y - g.headerHeight}px`);
    hero.style.setProperty("--rear-opacity", (1 - ease(clamp((chapterProgress - 0.22) / 0.4))).toFixed(3));
    hero.style.setProperty("--rear-left", `${-50 * (1 - settle)}px`);
    hero.style.setProperty("--rear-right", `${60 * (1 - settle)}px`);
    hero.style.setProperty("--rear-angle", `${14 * (1 - settle)}deg`);
    hero.style.setProperty("--contour-opacity", (0.6 * (1 - settle)).toFixed(3));
    firstScene.style.setProperty("--project-copy-opacity", copyOpacity.toFixed(3));
    firstScene.style.setProperty("--project-copy-y", `${(1 - copyOpacity) * 24}px`);
    // Invisible hero controls must not retain keyboard focus targets.
    heroCopy.inert = introOpacity < 0.05;
    heroScrollCue.inert = introOpacity < 0.05;

    if (yScroll <= s0.end) {
      const heroTransform = p < 1
        ? `translate3d(${x - (s0.left - xScroll)}px, ${y - (s0.top - yScroll)}px, 0) scale(${scale}) rotate(${angle}deg)`
        : "none";
      setCardVisualState(0, {
        visible: true,
        transform: heroTransform,
        origin: "top left",
        active: true,
        settled: p === 1,
      });
      setCardVisualState(1, { visible: false });
      setCardVisualState(2, { visible: false });
    } else if (yScroll <= s1.end) {
      const intervalProgress = clamp((yScroll - s0.end) / (s1.end - s0.end));
      const p1 = clamp((intervalProgress - relayRest) / (1 - relayRest * 2));
      renderRelaySegment(s0, s1, p1, 1);
    } else {
      const intervalProgress = clamp((yScroll - s1.end) / (s2.end - s1.end));
      const p2 = clamp((intervalProgress - relayRest) / (1 - relayRest * 2));
      renderRelaySegment(s1, s2, p2, -1);
    }
  }

  scenePositions.forEach(({scene, bounds}) => {
    const artwork = sceneArtworks.get(scene);
    if (storyEnabled()) return;
    if (!artwork || artwork.open) {
      artwork?.style.removeProperty("transform");
      return;
    }
    const arrival = ease(clamp((window.innerHeight * 0.95 - bounds.top) / (window.innerHeight * 0.65)));
    const remaining = 1 - arrival;
    const direction = scene.classList.contains("scene-garmin") ? -1 : 1;
    artwork.style.transform = `translate3d(0, ${remaining * (desktopMotion.matches ? 70 : 24)}px, 0) rotateY(${remaining * direction * 9}deg) scale(${1 - remaining * 0.06})`;
  });

  renderJourneyMotion();
}

// The long section supplies native scroll distance; only its stage is sticky.
const journeyTimeline = document.querySelector("#education");
const journeyStage = document.querySelector(".journey-stage");
const journeyCanvas = document.querySelector(".education-globe");
const journeyContext = journeyCanvas?.getContext("2d");
const journeyStops = Array.from(document.querySelectorAll(".journey-stop"));
const journeyButtons = Array.from(document.querySelectorAll("[data-city]"));
const journeyCaption = document.querySelector(".globe-caption");
const journeyMedia = window.matchMedia("(min-width: 768px) and (min-height: 700px)");
const cities = [
  { name: "Toronto", lon: -79.38, lat: 43.65 },
  { name: "Rome", lon: 12.50, lat: 41.90 },
  { name: "Stockholm", lon: 18.07, lat: 59.33 },
  { name: "Lugano", lon: 8.95, lat: 46.00 },
];
// Rome is the personal starting point, not an additional education entry.
const flightCities = [cities[1], ...cities];
let journeyNearby = false;
const radians = Math.PI / 180;
const globeVector = (lon, lat) => [Math.cos(lat * radians) * Math.sin(lon * radians), Math.sin(lat * radians), Math.cos(lat * radians) * Math.cos(lon * radians)];
const coastlines = typeof educationLand === "undefined" ? [] : educationLand.map(ring => ring.map(([lon, lat]) => globeVector(lon, lat)));
const cityVectors = flightCities.map(city => globeVector(city.lon, city.lat));
const routeVectors = flightCities.slice(1).map((_, index) => {
  const a = cityVectors[index], b = cityVectors[index + 1];
  const angle = Math.acos(Math.max(-1, Math.min(1, a.reduce((sum, v, i) => sum + v * b[i], 0))));
  return Array.from({length: 81}, (_, i) => {
    const t = i / 80;
    return a.map((v, j) => (v * Math.sin((1 - t) * angle) + b[j] * Math.sin(t * angle)) / Math.sin(angle));
  });
});
const globeGrid = [];
for (let lat = -60; lat <= 60; lat += 30) globeGrid.push(Array.from({length: 181}, (_, i) => globeVector(i * 2 - 180, lat)));
for (let lon = -180; lon < 180; lon += 30) globeGrid.push(Array.from({length: 91}, (_, i) => globeVector(lon, i * 2 - 90)));

function drawEducationGlobe(longitude, latitude, routeProgress, activeIndex) {
  if (!journeyContext) return;
  const ctx = journeyContext;
  const size = journeyCanvas.clientWidth;
  if (!size) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixels = Math.round(size * dpr);
  if (journeyCanvas.width !== pixels || journeyCanvas.height !== pixels) {
    journeyCanvas.width = pixels;
    journeyCanvas.height = pixels;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  const c = size / 2, radius = size * 0.43;
  const lon = longitude * radians, lat = latitude * radians;
  const project = ([x, y, z]) => {
    const facing = x * Math.sin(lon) + z * Math.cos(lon);
    return [c + radius * (x * Math.cos(lon) - z * Math.sin(lon)), c - radius * (y * Math.cos(lat) - facing * Math.sin(lat)), y * Math.sin(lat) + facing * Math.cos(lat)];
  };
  const sphere = ctx.createRadialGradient(c - radius * 0.4, c - radius * 0.5, 0, c, c, radius);
  sphere.addColorStop(0, "#202c34"); sphere.addColorStop(0.65, "#10191f"); sphere.addColorStop(1, "#080d12");
  ctx.beginPath(); ctx.arc(c, c, radius, 0, Math.PI * 2); ctx.fillStyle = sphere; ctx.fill();
  ctx.strokeStyle = "#52626f66"; ctx.lineWidth = 1; ctx.stroke();
  const strokeLine = (points, color, width) => {
    ctx.beginPath(); let pen = false;
    points.forEach(v => {
      const p = project(v);
      if (p[2] < 0.015) { pen = false; return; }
      if (pen) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
      pen = true;
    });
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  };
  globeGrid.forEach(line => strokeLine(line, "#8fa5b014", 0.7));
  coastlines.forEach(line => strokeLine(line, "#a8bdc784", 1));
  routeVectors.forEach((line, index) => {
    const fraction = clamp(routeProgress - index);
    if (!fraction) return;
    ctx.shadowBlur = 9; ctx.shadowColor = "#ff594a88";
    strokeLine(line.slice(0, Math.max(2, Math.round(fraction * 80) + 1)), "#ff594a", 2);
    ctx.shadowBlur = 0;
  });
  flightCities.forEach((city, index) => {
    if (index > Math.ceil(routeProgress)) return;
    if (index === 0 && routeProgress >= 2) return;
    const p = project(cityVectors[index]);
    if (p[2] <= 0) return;
    const active = index === activeIndex;
    ctx.beginPath(); ctx.arc(p[0], p[1], active ? 6 : 3, 0, Math.PI * 2);
    ctx.fillStyle = active ? "#fff2e9" : "#ff594a"; ctx.fill();
    if (active) {
      ctx.beginPath(); ctx.arc(p[0], p[1], 12, 0, Math.PI * 2); ctx.strokeStyle = "#ff594aaa"; ctx.stroke();
      ctx.font = "600 12px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillStyle = "#f4f3ef"; ctx.fillText(city.name.toUpperCase(), p[0] + 18, p[1] - 12);
    }
  });
  // A folded paper plane follows the same great-circle route as the trail.
  const leg = Math.min(routeVectors.length - 1, Math.floor(routeProgress));
  const sample = clamp(routeProgress - leg) * 80;
  const points = routeVectors[leg];
  const lower = Math.floor(sample), upper = Math.min(80, lower + 1);
  const vector = points[lower].map((v, i) => mix(v, points[upper][i], sample - lower));
  const position = project(vector);
  if (position[2] > 0) {
    const previous = project(points[Math.max(0, lower - 1)]);
    const next = project(points[Math.min(80, upper + 1)]);
    ctx.save();
    ctx.translate(position[0], position[1]);
    ctx.rotate(Math.atan2(next[1] - previous[1], next[0] - previous[0]));
    ctx.shadowColor = "#000b"; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(-12, -11); ctx.lineTo(-6, 0); ctx.lineTo(-12, 11); ctx.closePath();
    ctx.fillStyle = "#f4f3ef"; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(-6, 0); ctx.lineTo(-12, 11); ctx.closePath();
    ctx.fillStyle = "#aeb9c2"; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(17, 0); ctx.strokeStyle = "#657381"; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.restore();
  }
}

function renderJourneyMotion() {
  if (!journeyTimeline || !journeyStage) return;
  const pinned = journeyMedia.matches && !reducedMotion.matches && !!journeyContext && coastlines.length > 0;
  journeyTimeline.classList.toggle("globe-pinned", pinned);
  journeyTimeline.classList.toggle("globe-ready", !!journeyContext && coastlines.length > 0);
  const bounds = journeyTimeline.getBoundingClientRect();
  const top = header?.offsetHeight || 76;
  journeyTimeline.style.setProperty("--journey-header", `${top}px`);
  const distance = Math.max(1, journeyTimeline.offsetHeight - journeyStage.offsetHeight);
  const progress = pinned ? clamp((top - bounds.top) / distance) : 1;
  // Begin in Rome, then hold each education destination before flying onward.
  const chapter = Math.min(4, progress / 0.235);
  const from = Math.floor(chapter), to = Math.min(4, from + 1);
  const travel = ease(clamp((chapter - from - 0.14) / 0.86));
  const routeProgress = from + travel;
  const activeFlight = travel < 0.85 ? from : to;
  const active = Math.max(0, activeFlight - 1);
  journeyTimeline.style.setProperty("--journey-progress", progress);
  journeyCaption.textContent = activeFlight === 0 ? "ROME · WHERE IT BEGAN" : "FOUR CITIES · ONE JOURNEY";
  journeyStops.forEach((stop, index) => {
    stop.classList.toggle("is-active", index === active);
    stop.classList.add("is-reached");
    stop.inert = pinned && index !== active;
    if (pinned && index !== active) stop.setAttribute("aria-hidden", "true");
    else stop.removeAttribute("aria-hidden");
  });
  journeyButtons.forEach((button, index) => {
    if (index === active) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  });
  if (!pinned || (bounds.bottom >= 0 && bounds.top <= window.innerHeight)) {
    drawEducationGlobe(mix(flightCities[from].lon, flightCities[to].lon, travel) - 16, mix(flightCities[from].lat, flightCities[to].lat, travel) - 8, routeProgress, activeFlight);
  }
}

journeyButtons.forEach((button, index) => button.addEventListener("click", () => {
  if (!journeyTimeline.classList.contains("globe-pinned")) return;
  const top = header?.offsetHeight || 76;
  const start = journeyTimeline.getBoundingClientRect().top + window.scrollY - top;
  const distance = journeyTimeline.offsetHeight - journeyStage.offsetHeight;
  window.scrollTo({top: start + distance * ((index + 1) * 0.235 + 0.015), behavior: "instant"});
  renderJourneyMotion();
}));
journeyMedia.addEventListener("change", () => { needsMeasure = true; renderJourneyMotion(); requestMotion(); });

function requestMotion() {
  if (!motionFrame && !reducedMotion.matches && (needsMeasure || heroNearby || nearbyScenes.size || journeyNearby)) {
    motionFrame = requestAnimationFrame(renderMotion);
  }
}

function syncMotion() {
  if (motionFrame) cancelAnimationFrame(motionFrame);
  motionFrame = 0;
  root.classList.toggle("scroll-story", storyEnabled());
  hero?.removeAttribute("style");
  firstScene?.style.removeProperty("--project-copy-opacity");
  firstScene?.style.removeProperty("--project-copy-y");
  if (heroCopy) heroCopy.inert = false;
  if (heroScrollCue) heroScrollCue.inert = false;
  featuredScenes.forEach(scene => scene.style.removeProperty("z-index"));
  featuredScenes.forEach(scene => scene.classList.remove("is-settled"));
  featuredArtworks.forEach(artwork => {
    if (!artwork) return;
    artwork.style.removeProperty("transform");
    artwork.style.removeProperty("transform-origin");
    artwork.style.removeProperty("opacity");
    artwork.style.removeProperty("--turn-light");
    artwork.style.removeProperty("pointer-events");
  });
  needsMeasure = true;
  geometry = null;
  if (reducedMotion.matches) {
    revealObserver?.disconnect();
    revealTargets.forEach(target => target.classList.add("is-visible"));
    renderJourneyMotion();
  } else {
    renderMotion();
  }
}

if (supportsIntersectionObserver && hero && heroChapter && firstArtwork) {
  const motionObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.target === heroChapter) heroNearby = entry.isIntersecting;
      else if (entry.target === journeyTimeline) journeyNearby = entry.isIntersecting;
      else if (entry.isIntersecting) nearbyScenes.add(entry.target);
      else nearbyScenes.delete(entry.target);
    });
    requestMotion();
  }, {rootMargin: "120px 0px"});
  motionObserver.observe(heroChapter);
  if (journeyTimeline) motionObserver.observe(journeyTimeline);
  featuredScenes.forEach((scene, index) => {
    const artwork = featuredArtworks[index];
    motionObserver.observe(scene);
    artwork?.addEventListener("toggle", () => {
      const previousTop = artwork.getBoundingClientRect().top;
      syncMotion();
      const nextTop = artwork.getBoundingClientRect().top;
      window.scrollBy({top: nextTop - previousTop, behavior: "instant"});
      needsMeasure = true;
      requestMotion();
    });
  });
  // Clicking the central card takes the reader to its real details immediately.
  firstArtwork.querySelector("summary").addEventListener("click", () => {
    const firstSlot = geometry?.slots?.[0];
    if (firstSlot && storyEnabled() && storyProgress < 1) {
      window.scrollTo({top: firstSlot.end, behavior: "instant"});
      renderMotion();
    }
  });
  firstArtwork.addEventListener("focusin", () => {
    const firstSlot = geometry?.slots?.[0];
    if (firstSlot && storyEnabled() && storyProgress < 1) {
      window.scrollTo({top: firstSlot.end, behavior: "instant"});
      renderMotion();
    }
  });
  window.addEventListener("scroll", requestMotion, {passive: true});
  window.addEventListener("resize", () => { needsMeasure = true; requestMotion(); }, {passive: true});
  desktopMotion.addEventListener("change", syncMotion);
  reducedMotion.addEventListener("change", syncMotion);
  document.fonts?.ready.then(() => { needsMeasure = true; requestMotion(); });
  syncMotion();
}

if (header) {
  const updateHeader = () => {
    header.classList.toggle("is-scrolled", window.scrollY > 24);
  };

  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });
}

// Rounded percentages from the group's capital structure worksheet.
const wacc = [11.36, 11.15, 10.95, 10.74, 10.53, 10.33, 10.12, 9.91, 9.71];
const debt = document.querySelector('#debt');
function updateModel() {
  const i = debt.valueAsNumber / 10 - 1;
  document.querySelector('#share').value = debt.value + '%';
  document.querySelector('#cost').value = wacc[i].toFixed(2) + '%';
  debt.setAttribute('aria-valuetext', debt.value + '% debt, ' + wacc[i] + '% weighted average cost of capital');
  const dot = document.querySelector('#marker');
  dot.setAttribute('cx', 8 + 48 * i);
  dot.setAttribute('cy', 10 + 6.25 * i);
}
debt.addEventListener('input', updateModel);
updateModel();
