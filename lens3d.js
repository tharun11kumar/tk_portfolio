/* ============================================================
   LENS3D — Real-Time 3D WebGL Cinema Prime Lens Dial (Three.js)
   Composite procedural 3D cinema lens assembled from:
   1. LatheGeometry anodized stepped barrel + filter thread lip
   2. Rear bayonet mount flange & ember index dot
   3. 96-rib InstancedMesh 3D knurled focus grip ring
   4. High-res CanvasTexture engraved outer spec bezel
   5. 3 raycasted ExtrudeGeometry beveled 3D curved dial wedges
      (Films & Direction, Photography, Edits & Motion)
   6. Brushed titanium inner retaining collar + rotating focus pip
   7. 8 articulated 3D mechanical aperture iris blades
   8. Live recessed optical media viewport (VideoTexture / photo)
   9. Convex LatheGeometry physical front glass element with
      clearcoat + anti-reflective iridescence multi-coating
   Supports pointer 3D tilt, click-drag 3D orbit inspection,
   scroll-wheel focus pull, 3D exploded view, and iris fly-in.
   ============================================================ */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Software WebGL detection (SwiftShader / llvmpipe / WARP) — cost tuning only */
const isSoftwareGl = (() => {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

/* Pre-allocated math helpers — zero GC inside the render loop */
const _mouse = new THREE.Vector2();
const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();

/* Build the 3 discipline playlists directly from CONTENT.work */
function buildDisciplines() {
  const work = (typeof CONTENT !== "undefined" && CONTENT.work) || [];

  const films = work
    .filter((w) => w.category === "films")
    .map((w) => ({
      title: w.title,
      sub: w.type || "Film",
      video:
        w.preview ||
        (w.video && /\.(mp4|webm|mov)$/i.test(w.video) ? w.video : null),
      image: w.image || null,
    }));

  const edits = work
    .filter((w) => w.category === "edits")
    .map((w) => ({
      title: w.title,
      sub: w.fandom ? "Fandom edit" : "Edit",
      video:
        w.preview ||
        (w.video && /\.(mp4|webm|mov)$/i.test(w.video) ? w.video : null),
      image: w.image || null,
    }));

  const photoItems = [];
  const seen = new Set();
  const heroPicked =
    (typeof CONTENT !== "undefined" && CONTENT.hero && CONTENT.hero.photos) || [];
  heroPicked.forEach((p) => {
    if (p && p.src && !seen.has(p.src)) {
      seen.add(p.src);
      photoItems.push({
        title: p.title || "Photography",
        sub: "Still",
        video: null,
        image: p.src,
      });
    }
  });
  work
    .filter((w) => w.category === "photography")
    .forEach((w) => {
      const first = w.images && w.images[0];
      const src = typeof first === "string" ? first : first && first.src;
      if (src && !seen.has(src)) {
        seen.add(src);
        photoItems.push({
          title: w.title,
          sub: `${w.images.length} frames`,
          video: null,
          image: src,
        });
      }
    });

  // Angles in standard 2D math (radians CCW from +X):
  // Top-Right: Photography (-30deg to +90deg)
  // Top-Left: Films & Direction (+90deg to +210deg)
  // Bottom: Edits & Motion (+210deg to +330deg)
  return [
    {
      id: "photography",
      label: "PHOTOGRAPHY",
      shortLabel: "Photography",
      startDeg: -28.5,
      endDeg: 88.5,
      midDeg: 30,
      accentHex: 0xff2e7e,
      items: photoItems,
    },
    {
      id: "edits",
      label: "EDITS & MOTION",
      shortLabel: "Edits",
      startDeg: 211.5,
      endDeg: 328.5,
      midDeg: 270,
      accentHex: 0x6a5cff,
      items: edits,
    },
    {
      id: "films",
      label: "FILMS & DIRECTION",
      shortLabel: "Films",
      startDeg: 91.5,
      endDeg: 208.5,
      midDeg: 150,
      accentHex: 0xff5a1f,
      items: films,
    },
  ];
}

/* Helper: draw curved text along a circular canvas arc */
function drawArcText(ctx, text, cx, cy, r, centerAngleRad, ccw, font, color, letterSpacingRad) {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const chars = [...text];
  const totalAngle = (chars.length - 1) * letterSpacingRad;
  chars.forEach((ch, i) => {
    const offset = -totalAngle / 2 + i * letterSpacingRad;
    const angle = ccw ? centerAngleRad - offset : centerAngleRad + offset;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    ctx.rotate(angle + (ccw ? -Math.PI / 2 : Math.PI / 2));
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });
  ctx.restore();
}

/* Procedural high-res CanvasTexture for the outer engraved cinema bezel ring */
function makeBezelTexture(maxAniso) {
  const size = 1024;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Concentric fine hairline machining grooves
  ctx.strokeStyle = "rgba(244, 241, 234, 0.14)";
  ctx.lineWidth = 1.5;
  [444, 488].forEach((r) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Top arc engraving
  drawArcText(
    ctx,
    "FRAMES OF TK  ·  CHENNAI",
    cx,
    cy,
    466,
    -Math.PI / 2,
    false,
    '600 22px "Work Sans", sans-serif',
    "rgba(244, 241, 234, 0.62)",
    0.044
  );

  // Bottom arc engraving (upright CCW)
  drawArcText(
    ctx,
    "35MM  ·  F/1.4  ·  24FPS  ·  CINEMA",
    cx,
    cy,
    468,
    Math.PI / 2,
    true,
    '500 20px "IBM Plex Mono", monospace',
    "rgba(255, 179, 122, 0.56)",
    0.038
  );

  // Small cardinal graduation ticks
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const isMajor = i % 9 === 0;
    ctx.strokeStyle = isMajor
      ? "rgba(255, 90, 31, 0.75)"
      : "rgba(244, 241, 234, 0.18)";
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 432, cy + Math.sin(a) * 432);
    ctx.lineTo(cx + Math.cos(a) * (isMajor ? 442 : 438), cy + Math.sin(a) * (isMajor ? 442 : 438));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/* Procedural high-res curved label overlay for the 3 interactive 3D wedges */
function makeWedgeLabelsTexture(disciplines, activeIdx, maxAniso) {
  const size = 1024;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const cx = size / 2;
  const cy = size / 2;

  function paint(idx) {
    ctx.clearRect(0, 0, size, size);
    disciplines.forEach((d, i) => {
      const isAct = i === idx;
      // Convert standard CCW math angle to Canvas 2D Y-down angle (-angle)
      const canvasCenter = -THREE.MathUtils.degToRad(d.midDeg);
      const isBottom = d.id === "edits";
      const r = isBottom ? 378 : 374;

      // Subtle glowing rim arc on active wedge
      if (isAct) {
        ctx.save();
        const aStart = -THREE.MathUtils.degToRad(d.endDeg);
        const aEnd = -THREE.MathUtils.degToRad(d.startDeg);
        const grad = ctx.createLinearGradient(0, 0, size, size);
        grad.addColorStop(0, "rgba(255, 179, 122, 0.95)");
        grad.addColorStop(0.5, "rgba(255, 90, 31, 0.92)");
        grad.addColorStop(1, "rgba(255, 46, 126, 0.92)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(cx, cy, 434, aStart, aEnd);
        ctx.stroke();
        ctx.restore();
      }

      drawArcText(
        ctx,
        d.label,
        cx,
        cy,
        r,
        canvasCenter,
        isBottom,
        isAct
          ? '600 28px "Work Sans", sans-serif'
          : '600 25px "Work Sans", sans-serif',
        isAct ? "#ffffff" : "rgba(244, 241, 234, 0.42)",
        isAct ? 0.062 : 0.056
      );
    });
  }

  paint(activeIdx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;

  return {
    texture: tex,
    update(idx) {
      paint(idx);
      tex.needsUpdate = true;
    },
  };
}

/* Build extruded 3D curved wedge geometry */
function makeWedgeGeometry(rInner, rOuter, startDeg, endDeg, depth) {
  const s = THREE.MathUtils.degToRad(startDeg);
  const e = THREE.MathUtils.degToRad(endDeg);
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOuter, s, e, false);
  shape.absarc(0, 0, rInner, e, s, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.022,
    bevelSegments: 4,
    curveSegments: 48,
  });
  return geo;
}

/* Build a single curved 3D aperture iris blade */
function makeApertureBladeGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(1.22, 0.04);
  shape.quadraticCurveTo(1.08, 0.54, 0.46, 0.78);
  shape.quadraticCurveTo(0.18, 0.44, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 1,
  });
  return geo;
}

/* Main initializer */
function initLens3D() {
  const host = document.getElementById("hero-lens");
  if (!host) return;

  const disciplines = buildDisciplines();
  let activeIdx = 2; // Start on Films & Direction (Aastha Gill / Keralam)
  const itemCursor = [0, 0, 0];
  let exploded = false;
  let explodeAmount = 0;
  let hoverLens = false;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragMoved = false;
  let orbitYaw = 0;
  let orbitPitch = 0;
  let targetTiltX = 0;
  let targetTiltY = 0;
  let scrollSpinTarget = 0;
  let scrollSpinCurrent = 0;
  let irisTarget = 0; // 0 = wide open f/1.4, 0.35 = breathe, 1 = shutter closed
  let irisCurrent = 0;
  let irisResetTimer = 0;
  let autoTimer = 0;
  let flyZoomTarget = 0;
  let flyZoomCurrent = 0;
  let isHubVisible = true;
  let lastRaycastTime = 0;

  host.innerHTML = `<div class="lens3d-mount" id="lens3d-mount" aria-label="Interactive 3D cinema camera lens"></div>`;
  const mount = document.getElementById("lens3d-mount");

  const captionEl = document.getElementById("hero-caption-title");
  const playIdxEl = document.getElementById("hero-playing-idx");
  const exploreBtn = document.getElementById("hero-explore-btn");
  const exploreLabel = document.getElementById("hero-explore-label");
  const pillarBtns = [...document.querySelectorAll(".pillar-btn[data-pillar]")];

  /* ---------- Renderer & Studio Environment ---------- */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: "high-performance",
    });
  } catch {
    mount.innerHTML = `<p style="color:#a39e95;text-align:center;padding:40px">Interactive 3D lens requires WebGL.</p>`;
    return;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  mount.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  const BASE_CAM_Z = 10.2;
  camera.position.set(0, 0, BASE_CAM_Z);

  // Mandatory Studio Environment Reflection (RoomEnvironment) on every device
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.9;
  pmrem.dispose();

  // Warm / Cool 3-point cinema studio lighting matching Tharun's warm aurora palette
  const hemiLight = new THREE.HemisphereLight(0xbec6ff, 0x1a1418, 0.65);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff0e2, 2.2);
  keyLight.position.set(4.5, 5.2, 6.4);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  // Ember rim light (left-bottom) & electric violet/pink rim light (right-back)
  const emberRim = new THREE.PointLight(0xff5a1f, 7.5, 16, 1.8);
  emberRim.position.set(-3.6, -2.6, 2.4);
  scene.add(emberRim);

  const pinkRim = new THREE.PointLight(0xff2e7e, 5.2, 16, 1.8);
  pinkRim.position.set(3.8, 2.4, 1.8);
  scene.add(pinkRim);

  const violetBack = new THREE.PointLight(0x6a5cff, 6.0, 14, 1.8);
  violetBack.position.set(0.5, -3.5, -2.2);
  scene.add(violetBack);

  /* ---------- Composite 10-Part 3D Cinema Prime Lens Group ---------- */
  const lensRoot = new THREE.Group();
  scene.add(lensRoot);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Shared calibrated PBR materials (distinct roughness/metalness contrast)
  const matAnodized = new THREE.MeshStandardMaterial({
    color: 0x17161c,
    metalness: 0.72,
    roughness: 0.42,
  });
  const matDarkMatte = new THREE.MeshStandardMaterial({
    color: 0x0d0d11,
    metalness: 0.35,
    roughness: 0.74,
  });
  const matTitanium = new THREE.MeshPhysicalMaterial({
    color: 0x3b3a44,
    metalness: 0.94,
    roughness: 0.16,
    clearcoat: 0.45,
    clearcoatRoughness: 0.2,
  });
  const matEmberDot = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0xff5a1f,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.2,
  });

  // 1. OUTER MACHINED BARREL (LatheGeometry rotated to align along Z axis)
  const barrelGroup = new THREE.Group();
  lensRoot.add(barrelGroup);

  const barrelPts = [
    new THREE.Vector2(1.42, -1.35),
    new THREE.Vector2(2.08, -1.35),
    new THREE.Vector2(2.14, -1.24),
    new THREE.Vector2(2.14, -0.96),
    new THREE.Vector2(2.36, -0.92),
    new THREE.Vector2(2.42, -0.84),
    new THREE.Vector2(2.42, 0.12),
    new THREE.Vector2(2.34, 0.22),
    new THREE.Vector2(2.18, 0.22),
    new THREE.Vector2(2.12, 0.12),
    new THREE.Vector2(1.94, 0.12),
    new THREE.Vector2(1.94, -0.18),
    new THREE.Vector2(1.16, -0.18),
    new THREE.Vector2(1.16, -0.86),
    new THREE.Vector2(1.42, -1.35),
  ];
  const barrelGeo = new THREE.LatheGeometry(barrelPts, 80);
  barrelGeo.rotateX(Math.PI / 2);
  const barrelMesh = new THREE.Mesh(barrelGeo, matAnodized);
  barrelMesh.receiveShadow = true;
  barrelMesh.castShadow = true;
  barrelGroup.add(barrelMesh);

  // Rear machined steel bayonet collar
  const mountRingGeo = new THREE.CylinderGeometry(2.16, 2.12, 0.24, 64, 1, false);
  mountRingGeo.rotateX(Math.PI / 2);
  const mountRing = new THREE.Mesh(mountRingGeo, matTitanium);
  mountRing.position.z = -1.22;
  barrelGroup.add(mountRing);

  // Glowing ember cinema mount dot at 12 o'clock on outer bezel
  const dotMesh = new THREE.Mesh(new THREE.SphereGeometry(0.048, 20, 20), matEmberDot);
  dotMesh.position.set(0, 2.27, 0.235);
  barrelGroup.add(dotMesh);

  // 2. ENGRAVED OUTER BEZEL SPEC RING (CanvasTexture)
  const bezelTex = makeBezelTexture(maxAniso);
  const bezelGeo = new THREE.RingGeometry(1.96, 2.38, 96);
  const bezelMat = new THREE.MeshBasicMaterial({
    map: bezelTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const bezelOverlay = new THREE.Mesh(bezelGeo, bezelMat);
  bezelOverlay.position.z = 0.232;
  bezelOverlay.renderOrder = 3;
  barrelGroup.add(bezelOverlay);

  // 3. PRECISION KNURLED FOCUS GRIP RING (InstancedMesh — 96 real 3D ribs)
  const knurlGroup = new THREE.Group();
  lensRoot.add(knurlGroup);

  const knurlCount = 96;
  const ribGeo = new THREE.BoxGeometry(0.032, 0.068, 0.72);
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x222129,
    metalness: 0.85,
    roughness: 0.28,
  });
  const knurlInst = new THREE.InstancedMesh(ribGeo, ribMat, knurlCount);
  for (let i = 0; i < knurlCount; i++) {
    const a = (i / knurlCount) * Math.PI * 2;
    const r = 2.425;
    _dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, -0.36);
    _dummy.rotation.set(0, 0, a + Math.PI / 2);
    _dummy.scale.set(1, i % 8 === 0 ? 1.25 : 1, 1);
    _dummy.updateMatrix();
    knurlInst.setMatrixAt(i, _dummy.matrix);
  }
  knurlInst.instanceMatrix.needsUpdate = true;
  knurlInst.computeBoundingSphere();
  knurlGroup.add(knurlInst);

  // Subtle metallic accent ring right behind the knurling
  const emberRingGeo = new THREE.TorusGeometry(2.415, 0.014, 14, 96);
  const emberRingMat = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0xff5a1f,
    emissiveIntensity: 0.8,
    metalness: 0.7,
    roughness: 0.25,
  });
  const emberRing = new THREE.Mesh(emberRingGeo, emberRingMat);
  emberRing.position.z = -0.82;
  knurlGroup.add(emberRing);

  // 4. THREE INTERACTIVE 3D EXTRUDED CURVED DIAL WEDGES
  const wedgesGroup = new THREE.Group();
  lensRoot.add(wedgesGroup);

  const wedgeEntries = [];
  const raycastTargets = [];

  disciplines.forEach((d, idx) => {
    const wGeo = makeWedgeGeometry(1.24, 1.91, d.startDeg, d.endDeg, 0.22);
    const wMat = new THREE.MeshPhysicalMaterial({
      color: 0x18171e,
      metalness: 0.84,
      roughness: 0.34,
      clearcoat: 0.55,
      clearcoatRoughness: 0.24,
      emissive: new THREE.Color(d.accentHex),
      emissiveIntensity: 0.0,
    });
    const wMesh = new THREE.Mesh(wGeo, wMat);
    wMesh.position.z = -0.02;
    wMesh.castShadow = true;
    wMesh.receiveShadow = true;
    wMesh.userData = { type: "wedge", idx, cat: d.id };
    wedgesGroup.add(wMesh);
    raycastTargets.push(wMesh);
    wedgeEntries.push({
      mesh: wMesh,
      mat: wMat,
      accent: new THREE.Color(d.accentHex),
      zCurrent: -0.02,
      glowCurrent: 0,
    });
  });

  // Curved label disc hovering flush above the 3 extruded 3D wedges
  const wedgeLabels = makeWedgeLabelsTexture(disciplines, activeIdx, maxAniso);
  const wedgeLabelGeo = new THREE.RingGeometry(1.25, 1.92, 96);
  const wedgeLabelMat = new THREE.MeshBasicMaterial({
    map: wedgeLabels.texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const wedgeLabelMesh = new THREE.Mesh(wedgeLabelGeo, wedgeLabelMat);
  wedgeLabelMesh.position.z = 0.275;
  wedgeLabelMesh.renderOrder = 4;
  wedgesGroup.add(wedgeLabelMesh);

  // 5. INNER MACHINED TITANIUM COLLAR + ROTATING FOCUS INDEX PIP
  const collarGroup = new THREE.Group();
  lensRoot.add(collarGroup);

  const collarGeo = new THREE.TorusGeometry(1.19, 0.068, 28, 84);
  const collarMesh = new THREE.Mesh(collarGeo, matTitanium);
  collarMesh.position.z = 0.16;
  collarGroup.add(collarMesh);

  const innerThreadGeo = new THREE.CylinderGeometry(1.15, 1.12, 0.65, 64, 1, true);
  innerThreadGeo.rotateX(Math.PI / 2);
  const innerThread = new THREE.Mesh(
    innerThreadGeo,
    new THREE.MeshStandardMaterial({
      color: 0x09090c,
      metalness: 0.4,
      roughness: 0.82,
      side: THREE.DoubleSide,
    })
  );
  innerThread.position.z = -0.18;
  collarGroup.add(innerThread);

  const focusPipPivot = new THREE.Group();
  focusPipPivot.position.z = 0.24;
  const focusPip = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 16, 16),
    new THREE.MeshStandardMaterial({
      color: 0xffb37a,
      emissive: 0xff5a1f,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  focusPip.position.set(1.19, 0, 0);
  focusPipPivot.add(focusPip);
  collarGroup.add(focusPipPivot);

  let pipAngleCurrent = THREE.MathUtils.degToRad(disciplines[activeIdx].midDeg);
  focusPipPivot.rotation.z = pipAngleCurrent;

  // 6. EIGHT ARTICULATED 3D MECHANICAL APERTURE IRIS BLADES
  const irisGroup = new THREE.Group();
  irisGroup.position.z = -0.12;
  lensRoot.add(irisGroup);

  const bladeGeo = makeApertureBladeGeo();
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x101015,
    metalness: 0.55,
    roughness: 0.62,
  });
  const bladePivots = [];
  const bladeCount = 8;
  for (let i = 0; i < bladeCount; i++) {
    const a = (i / bladeCount) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.position.set(Math.cos(a) * 1.15, Math.sin(a) * 1.15, i * 0.004);
    holder.rotation.z = a + Math.PI * 0.56;
    const pivot = new THREE.Group();
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    pivot.add(blade);
    holder.add(pivot);
    irisGroup.add(holder);
    bladePivots.push(pivot);
  }

  // 7. LIVE RECESSED OPTICAL MEDIA VIEWPORT (VideoTexture / Image Texture)
  const mediaGroup = new THREE.Group();
  mediaGroup.position.z = -0.34;
  lensRoot.add(mediaGroup);

  const mediaGeo = new THREE.CircleGeometry(1.14, 72);
  const mediaMat = new THREE.MeshBasicMaterial({
    color: 0x17161b,
  });
  const mediaMesh = new THREE.Mesh(mediaGeo, mediaMat);
  mediaMesh.userData = { type: "core" };
  mediaGroup.add(mediaMesh);
  raycastTargets.push(mediaMesh);

  // Inner optical depth baffle ring around media
  const baffleGeo = new THREE.TorusGeometry(1.12, 0.04, 16, 64);
  const baffle = new THREE.Mesh(baffleGeo, matDarkMatte);
  baffle.position.z = 0.02;
  mediaGroup.add(baffle);

  // 8. CONVEX CURVED PHYSICAL FRONT GLASS DOME (LatheGeometry spherical meniscus)
  const glassGroup = new THREE.Group();
  glassGroup.position.z = 0.14;
  lensRoot.add(glassGroup);

  const domePts = [];
  const domeR = 1.15;
  const domeH = 0.28;
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const r = Math.sin(t * (Math.PI / 2)) * domeR;
    const y = Math.cos(t * (Math.PI / 2)) * domeH;
    domePts.push(new THREE.Vector2(r, y));
  }
  const glassGeo = new THREE.LatheGeometry(domePts, 72);
  glassGeo.rotateX(Math.PI / 2);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.04,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.92,
    iridescenceIOR: 1.38,
    iridescenceThicknessRange: [180, 480],
    reflectivity: 1.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.24 : 0.28,
    depthWrite: false,
    envMapIntensity: 1.75,
  });
  const glassDome = new THREE.Mesh(glassGeo, glassMat);
  glassDome.renderOrder = 10;
  glassDome.userData = { type: "core" };
  glassGroup.add(glassDome);

  // Subtle multi-coated optical rim glow on the curved front glass
  const coatRimGeo = new THREE.TorusGeometry(1.135, 0.014, 14, 72);
  const coatRimMat = new THREE.MeshBasicMaterial({
    color: 0xffb37a,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const coatRim = new THREE.Mesh(coatRimGeo, coatRimMat);
  coatRim.position.z = 0.03;
  coatRim.renderOrder = 11;
  glassGroup.add(coatRim);

  /* ---------- Live Media Texture Loader inside the 3D Lens ---------- */
  const texLoader = new THREE.TextureLoader();
  let activeTexture = null;
  let mediaSeq = 0;
  let videoWanted = false;
  let swappedToVideo = false;

  // Single persistent muted playsinline <video> in a live 1x1 DOM sink so Chrome/iOS Safari
  // unlock and continuously decode frames into THREE.VideoTexture across discipline switches.
  const videoSink = document.createElement("div");
  videoSink.setAttribute("aria-hidden", "true");
  videoSink.style.cssText =
    "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0.001;pointer-events:none;overflow:hidden;z-index:-1;";
  const activeVideoEl = document.createElement("video");
  activeVideoEl.muted = true;
  activeVideoEl.defaultMuted = true;
  activeVideoEl.loop = true;
  activeVideoEl.playsInline = true;
  activeVideoEl.autoplay = true;
  activeVideoEl.crossOrigin = "anonymous";
  activeVideoEl.preload = "auto";
  activeVideoEl.setAttribute("muted", "");
  activeVideoEl.setAttribute("playsinline", "");
  activeVideoEl.setAttribute("webkit-playsinline", "");
  activeVideoEl.setAttribute("autoplay", "");
  videoSink.appendChild(activeVideoEl);
  document.body.appendChild(videoSink);

  const sharedVideoTex = new THREE.VideoTexture(activeVideoEl);
  sharedVideoTex.minFilter = THREE.LinearFilter;
  sharedVideoTex.magFilter = THREE.LinearFilter;
  sharedVideoTex.colorSpace = THREE.SRGBColorSpace;
  sharedVideoTex.wrapS = THREE.ClampToEdgeWrapping;
  sharedVideoTex.wrapT = THREE.ClampToEdgeWrapping;

  function applyMediaTexture(tex, aspect) {
    if (activeTexture && activeTexture !== tex && activeTexture !== sharedVideoTex) {
      activeTexture.dispose();
    }
    activeTexture = tex;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    // Center-crop cover UV scaling so 16:9 videos and 4:5 photos never stretch inside the circle
    if (aspect && aspect > 1) {
      tex.repeat.set(1 / aspect, 1);
      tex.offset.set((1 - 1 / aspect) / 2, 0);
    } else if (aspect && aspect < 1) {
      tex.repeat.set(1, aspect);
      tex.offset.set(0, (1 - aspect) / 2);
    } else {
      tex.repeat.set(1, 1);
      tex.offset.set(0, 0);
    }
    mediaMat.map = tex;
    mediaMat.color.setHex(0xffffff);
    mediaMat.needsUpdate = true;
  }

  function attachVideoTexture() {
    if (!videoWanted || activeVideoEl.readyState < 1) return;
    swappedToVideo = true;
    const aspect =
      activeVideoEl.videoWidth && activeVideoEl.videoHeight
        ? activeVideoEl.videoWidth / activeVideoEl.videoHeight
        : 16 / 9;
    applyMediaTexture(sharedVideoTex, aspect);
  }

  function tryPlayLensVideo() {
    if (!videoWanted || !isHubVisible || reduced) return;
    activeVideoEl.muted = true;
    activeVideoEl.play().then(attachVideoTexture).catch(() => {});
  }

  activeVideoEl.addEventListener("loadedmetadata", () => {
    attachVideoTexture();
    tryPlayLensVideo();
  });
  activeVideoEl.addEventListener("loadeddata", () => {
    attachVideoTexture();
    tryPlayLensVideo();
  });
  activeVideoEl.addEventListener("canplay", () => {
    attachVideoTexture();
    tryPlayLensVideo();
  });
  activeVideoEl.addEventListener("playing", attachVideoTexture);

  // Unlock iOS Safari video playback synchronously on the very first touch or click
  window.addEventListener("pointerdown", tryPlayLensVideo, { passive: true });
  window.addEventListener("touchstart", tryPlayLensVideo, { passive: true });

  function showMedia(item, discipline) {
    if (!item) return;
    const seq = ++mediaSeq;
    swappedToVideo = false;

    if (playIdxEl) {
      playIdxEl.textContent = String(itemCursor[activeIdx] + 1).padStart(2, "0");
    }
    if (captionEl) {
      captionEl.textContent = `${item.title} — ${discipline.shortLabel}`;
    }
    if (exploreLabel) {
      exploreLabel.textContent = `Enter ${discipline.shortLabel}`;
    }

    if (item.video && !reduced) {
      videoWanted = true;
      if (activeVideoEl.getAttribute("src") !== item.video) {
        activeVideoEl.setAttribute("src", item.video);
        activeVideoEl.load();
      }
      tryPlayLensVideo();

      // Show poster immediately while the short preview buffers (never overwriting once video plays)
      if (item.image) {
        texLoader.load(item.image, (imgTex) => {
          if (seq === mediaSeq && !swappedToVideo) {
            const aspect = imgTex.image ? imgTex.image.width / imgTex.image.height : 1;
            applyMediaTexture(imgTex, aspect);
          } else {
            imgTex.dispose();
          }
        });
      }
    } else if (item.image) {
      videoWanted = false;
      try { activeVideoEl.pause(); } catch (_) {}
      texLoader.load(item.image, (imgTex) => {
        if (seq !== mediaSeq) {
          imgTex.dispose();
          return;
        }
        const aspect = imgTex.image ? imgTex.image.width / imgTex.image.height : 1;
        applyMediaTexture(imgTex, aspect);
      });
    }
  }

  /* ---------- Aperture Iris Shutter Triggers ---------- */
  function pulseIris(mode) {
    if (reduced) return;
    clearTimeout(irisResetTimer);
    irisTarget = mode === "blink" ? 0.96 : 0.34;
    irisResetTimer = setTimeout(() => {
      irisTarget = 0;
    }, mode === "blink" ? 190 : 150);
  }

  function scheduleAuto() {
    clearTimeout(autoTimer);
    if (reduced) return;
    autoTimer = setTimeout(() => {
      if (isHubVisible && !hoverLens && !dragging && !document.hidden) {
        nextInActive(false);
      } else {
        scheduleAuto();
      }
    }, 5600);
  }

  function selectDiscipline(idx, withIris) {
    if (idx === activeIdx && withIris !== "force") return;
    activeIdx = idx;
    const d = disciplines[activeIdx];
    wedgeLabels.update(activeIdx);
    pillarBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.pillar === d.id));
    if (withIris === true) pulseIris("breathe");
    const item = d.items[itemCursor[activeIdx]] || d.items[0];
    showMedia(item, d);
    scheduleAuto();
  }

  function nextInActive(withShutter) {
    const d = disciplines[activeIdx];
    if (!d || !d.items.length) return;
    itemCursor[activeIdx] = (itemCursor[activeIdx] + 1) % d.items.length;
    if (withShutter) pulseIris("blink");
    showMedia(d.items[itemCursor[activeIdx]], d);
    scheduleAuto();
  }

  function enterDiscipline(cat) {
    if (!reduced) {
      flyZoomTarget = 1;
      pulseIris("blink");
      setTimeout(() => {
        flyZoomTarget = 0;
      }, 320);
    }
    if (typeof window.tkNavigateScene === "function") {
      window.tkNavigateScene(cat);
    }
  }

  /* ---------- Raycasting, Hover, Click & 3D Drag-Orbit ---------- */
  const raycaster = new THREE.Raycaster();
  const canvas = renderer.domElement;

  function updateNDC(e) {
    const r = canvas.getBoundingClientRect();
    _mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    _mouse.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  }

  canvas.addEventListener("pointerenter", () => {
    hoverLens = true;
  });

  canvas.addEventListener(
    "pointermove",
    (e) => {
      updateNDC(e);
      if (dragging) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (Math.hypot(dx, dy) > 5) dragMoved = true;
        orbitYaw = THREE.MathUtils.clamp(dx * 0.0085, -1.05, 1.05);
        orbitPitch = THREE.MathUtils.clamp(dy * 0.0075, -0.75, 0.75);
        return;
      }

      if (!reduced) {
        targetTiltY = _mouse.x * 0.28;
        targetTiltX = -_mouse.y * 0.24;
      }

      const now = performance.now();
      if (now - lastRaycastTime < 36) return;
      lastRaycastTime = now;

      raycaster.setFromCamera(_mouse, camera);
      const hits = raycaster.intersectObjects(raycastTargets, false);
      if (hits.length > 0) {
        const u = hits[0].object.userData;
        if (u.type === "wedge" && u.idx !== activeIdx) {
          selectDiscipline(u.idx, true);
        }
      }
    },
    { passive: true }
  );

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    dragging = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  });

  canvas.addEventListener("pointerup", (e) => {
    const wasClick = dragging && !dragMoved;
    dragging = false;
    orbitYaw = 0;
    orbitPitch = 0;
    canvas.releasePointerCapture?.(e.pointerId);

    if (wasClick) {
      updateNDC(e);
      raycaster.setFromCamera(_mouse, camera);
      const hits = raycaster.intersectObjects(raycastTargets, false);
      if (hits.length > 0) {
        const u = hits[0].object.userData;
        if (u.type === "wedge") {
          selectDiscipline(u.idx, true);
          enterDiscipline(u.cat);
        } else if (u.type === "core") {
          nextInActive(true);
        }
      }
    }
  });

  canvas.addEventListener("pointerleave", () => {
    hoverLens = false;
    if (!dragging) {
      targetTiltX = 0;
      targetTiltY = 0;
    }
  });

  // Wire synced bottom-right discipline pillar buttons & Explore CTA
  pillarBtns.forEach((btn) => {
    const cat = btn.dataset.pillar;
    const idx = disciplines.findIndex((d) => d.id === cat);
    if (idx < 0) return;
    btn.addEventListener("pointerenter", () => selectDiscipline(idx, true));
    btn.addEventListener("focus", () => selectDiscipline(idx, true));
    btn.addEventListener("click", () => {
      selectDiscipline(idx, true);
      enterDiscipline(cat);
    });
  });

  if (exploreBtn) {
    exploreBtn.addEventListener("click", (e) => {
      e.preventDefault();
      enterDiscipline(disciplines[activeIdx].id);
    });
  }

  // Expose controls for the collapsible bottom Studio Dock & scroll choreography
  window.tkLens3D = {
    toggleExplode() {
      exploded = !exploded;
      return exploded;
    },
    setExploded(val) {
      exploded = !!val;
      return exploded;
    },
    nextFrame() {
      nextInActive(true);
    },
    nudgeScroll(delta) {
      scrollSpinTarget += delta * 0.0022;
    },
    focusDiscipline(cat) {
      const idx = disciplines.findIndex((d) => d.id === cat);
      if (idx >= 0) selectDiscipline(idx, true);
    },
    setVisible(vis) {
      isHubVisible = !!vis;
      if (isHubVisible) {
        if (videoWanted) tryPlayLensVideo();
      } else {
        try { activeVideoEl.pause(); } catch (_) {}
      }
    },
  };

  /* ---------- WebGL Context Loss Safety ---------- */
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
  });

  /* ---------- Responsive Sizing ---------- */
  function resize() {
    const rect = mount.getBoundingClientRect();
    const w = Math.max(240, rect.width || 480);
    const h = Math.max(240, rect.height || 480);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  resize();
  window.addEventListener("resize", resize);
  if ("ResizeObserver" in window) {
    new ResizeObserver(resize).observe(mount);
  }

  // Boot initial preview
  selectDiscipline(activeIdx, "force");

  /* ---------- Animation Loop with Software-WebGL afterDraw Pacing ---------- */
  const clock = new THREE.Clock();
  let frameId = 0;

  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (gl && typeof gl.fenceSync === "function") {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    } else {
      frameId = window.setTimeout(cb, 80);
    }
  }

  function tick() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    if (isHubVisible && !document.hidden) {
      // Smooth 3D tilt + drag-orbit + subtle breathing float
      const idleRotY = reduced ? 0 : Math.sin(elapsed * 0.55) * 0.06;
      const idleRotX = reduced ? 0 : Math.cos(elapsed * 0.42) * 0.04;
      const goalY = dragging ? orbitYaw : targetTiltY + idleRotY;
      const goalX = dragging ? orbitPitch : targetTiltX + idleRotX;

      lensRoot.rotation.y = THREE.MathUtils.damp(lensRoot.rotation.y, goalY, 6.5, dt);
      lensRoot.rotation.x = THREE.MathUtils.damp(lensRoot.rotation.x, goalX, 6.5, dt);

      // Subtle scroll-driven focus grip rotation
      scrollSpinCurrent = THREE.MathUtils.damp(scrollSpinCurrent, scrollSpinTarget, 6, dt);
      knurlGroup.rotation.z = scrollSpinCurrent + (reduced ? 0 : elapsed * 0.04);

      // Exploded 3D optical stack separation along Z-axis
      const expGoal = exploded ? 1 : 0;
      explodeAmount = THREE.MathUtils.damp(explodeAmount, expGoal, 5.5, dt);
      barrelGroup.position.z = -explodeAmount * 0.72;
      knurlGroup.position.z = -explodeAmount * 0.34;
      wedgesGroup.position.z = explodeAmount * 0.24;
      collarGroup.position.z = explodeAmount * 0.54;
      irisGroup.position.z = -0.12 + explodeAmount * 0.74;
      mediaGroup.position.z = -0.34 - explodeAmount * 0.12;
      glassGroup.position.z = 0.14 + explodeAmount * 1.12;

      // Also gently angle the lens in 3D when exploded so the depth stack reads dramatically!
      if (exploded && !dragging) {
        lensRoot.rotation.y = THREE.MathUtils.damp(lensRoot.rotation.y, targetTiltY - 0.46, 4.5, dt);
        lensRoot.rotation.x = THREE.MathUtils.damp(lensRoot.rotation.x, targetTiltX + 0.16, 4.5, dt);
      }

      // Camera framing & fly-in zoom on scene entry (keeps full outer lens ring inside viewport on all sides)
      flyZoomCurrent = THREE.MathUtils.damp(flyZoomCurrent, flyZoomTarget, 9, dt);
      const fitZ = BASE_CAM_Z / Math.min(1, camera.aspect || 1);
      camera.position.z = fitZ - flyZoomCurrent * 4.4 + explodeAmount * 1.45;

      // Active wedge 3D mechanical Z-detent pop & metallic ember glow
      wedgeEntries.forEach((we, i) => {
        const isAct = i === activeIdx;
        const targetZ = isAct ? 0.08 : -0.02;
        const targetGlow = isAct ? 0.36 : 0.0;
        we.zCurrent = THREE.MathUtils.damp(we.zCurrent, targetZ, 10, dt);
        we.glowCurrent = THREE.MathUtils.damp(we.glowCurrent, targetGlow, 8, dt);
        we.mesh.position.z = we.zCurrent;
        we.mat.emissiveIntensity = we.glowCurrent;
        we.mat.roughness = isAct ? 0.18 : 0.38;
        _tmpColor.setHex(isAct ? 0x3b3846 : 0x18171e);
        we.mat.color.lerp(_tmpColor, 1 - Math.exp(-8 * dt));
      });
      // Keep wedge label mesh aligned cleanly above the elevated active wedge
      wedgeLabelMesh.position.z = 0.325;

      // Rotating focus pip tracks active wedge along shortest arc
      const goalPip = THREE.MathUtils.degToRad(disciplines[activeIdx].midDeg);
      let diff = goalPip - pipAngleCurrent;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      pipAngleCurrent += diff * (1 - Math.exp(-8 * dt));
      focusPipPivot.rotation.z = pipAngleCurrent;

      // 8-blade mechanical aperture iris articulation (wide open at rest, closes on shutter blink)
      irisCurrent = THREE.MathUtils.damp(irisCurrent, irisTarget, 14, dt);
      const bladeRot = THREE.MathUtils.lerp(-0.46, 0.78, irisCurrent);
      for (let i = 0; i < bladePivots.length; i++) {
        bladePivots[i].rotation.z = bladeRot;
      }

      // Subtle warm rim light orbit for living studio reflections
      if (!reduced) {
        emberRim.position.x = -3.4 + Math.sin(elapsed * 0.6) * 0.8;
        pinkRim.position.y = 2.2 + Math.cos(elapsed * 0.5) * 0.8;
      }

      if (videoWanted && !activeVideoEl.paused && activeVideoEl.readyState >= 2) {
        sharedVideoTex.needsUpdate = true;
      }

      renderer.render(scene, camera);
    }

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);
  }

  tick();

  // Clean up on page unload
  window.addEventListener("beforeunload", () => {
    cancelAnimationFrame(frameId);
    clearTimeout(frameId);
    renderer.dispose();
    envRT.dispose();
  });
}

document.addEventListener("DOMContentLoaded", initLens3D);
