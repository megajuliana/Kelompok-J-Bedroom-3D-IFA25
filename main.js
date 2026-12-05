import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ==========================================
// 1. SETUP SCENE, CAMERA, RENDERER
// ==========================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfe8f7); // Default langit cerah siang hari

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 5.2, 9.8);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

// OrbitControls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.target.set(0, 1.2, 0);

// ==========================================
// 2. PENCAHAYAAN (AMBIENT, SUNLIGHT & JENDELA)
// ==========================================
const ambientLight = new THREE.AmbientLight(0xdce8f5, 1.3);
scene.add(ambientLight);

// Cahaya utama dari arah kiri atas (searah jendela agar bayangan tidak terhalang dinding kanan)
const dirLight = new THREE.DirectionalLight(0xfff6e5, 1.6);
dirLight.position.set(-7, 9, 4);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 25;
dirLight.shadow.camera.left = -6;
dirLight.shadow.camera.right = 6;
dirLight.shadow.camera.top = 6;
dirLight.shadow.camera.bottom = -6;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);

// Cahaya sinar matahari yang masuk langsung melalui jendela dinding kiri
const windowLight = new THREE.SpotLight(0xfff5dc, 18, 16, Math.PI / 3.2, 0.45, 1.1);
windowLight.position.set(-3.75, 2.35, 1.1);
windowLight.target.position.set(0.8, 0, -0.5);
windowLight.castShadow = true;
windowLight.shadow.mapSize.width = 2048;
windowLight.shadow.mapSize.height = 2048;
windowLight.shadow.bias = -0.0005;
scene.add(windowLight);
scene.add(windowLight.target);

// ==========================================
// 3. LANTAI, DINDING & KARPET TEMA VINTAGE
// ==========================================
const roomSize = 8;
const wallHeight = 4.4; // Dinding dipertinggi agar lebih proporsional dengan lemari

// A. Lantai Kayu Vintage (Warm Oak/Walnut)
const floorGeo = new THREE.BoxGeometry(roomSize, 0.2, roomSize);
const floorMat = new THREE.MeshStandardMaterial({ color: 0x9c6f44, roughness: 0.75 });
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.position.y = -0.1;
floor.receiveShadow = true;
scene.add(floor);

// Material Dinding Vintage Sage (Hijau Pastel Klasik sesuai sketsa)
const wallMat = new THREE.MeshStandardMaterial({ color: 0xd6dfd2, roughness: 0.9 });

// B. Dinding Belakang
const backWallGeo = new THREE.BoxGeometry(roomSize, wallHeight, 0.2);
const backWall = new THREE.Mesh(backWallGeo, wallMat);
backWall.position.set(0, wallHeight / 2, -roomSize / 2);
backWall.receiveShadow = true;
scene.add(backWall);

// C. Dinding Samping Kiri
// C. Dinding Samping Kiri (UBAH: lubang dinding dibuat otomatis mengikuti ukuran asli window.glb)
const leftWallGroup = new THREE.Group();
leftWallGroup.position.set(-roomSize / 2, 0, 0);
scene.add(leftWallGroup);

function buildLeftWallWithHoles(windowObj) {
  // Bersihkan dinding lama jika dipanggil ulang
  while (leftWallGroup.children.length > 0) {
    leftWallGroup.remove(leftWallGroup.children[0]);
  }

  const wallThickness = 0.2;

  // Jika model jendela belum dimuat, buat dinding utuh sementara
  if (!windowObj) {
    const tempWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallThickness, wallHeight, roomSize),
      wallMat
    );
    tempWall.position.set(0, wallHeight / 2, 0);
    tempWall.receiveShadow = true;
    leftWallGroup.add(tempWall);
    return;
  }

  // [BARU] Hitung bounding box (ukuran & posisi asli) tiap bagian jendela di dalam window.glb
 windowObj.updateMatrixWorld(true);
  const meshBoxes = [];

  windowObj.traverse((child) => {
    if (child.isMesh) {
      const box = new THREE.Box3().setFromObject(child);
      if (!box.isEmpty()) {
        meshBoxes.push(box);
      }
    }
  });

  // [BARU] Pisahkan mesh menjadi kelompok jendela kiri & jendela kanan berdasarkan titik tengah keseluruhan
  const fullBox = new THREE.Box3().setFromObject(windowObj);
  const midZ = (fullBox.min.z + fullBox.max.z) / 2;

  const leftWindowBox = new THREE.Box3();
  const rightWindowBox = new THREE.Box3();

  meshBoxes.forEach((b) => {
    const centerZ = (b.min.z + b.max.z) / 2;
    if (centerZ < midZ) {
      leftWindowBox.union(b);
    } else {
      rightWindowBox.union(b);
    }
  });

  const windowBoxes = [];
  if (!leftWindowBox.isEmpty()) windowBoxes.push(leftWindowBox);
  if (!rightWindowBox.isEmpty()) windowBoxes.push(rightWindowBox);

  // Urutkan lubang dari Z terkecil (belakang) ke Z terbesar (depan)
  windowBoxes.sort((a, b) => a.min.z - b.min.z);

  const margin = 0.04;
  const holes = windowBoxes.map(b => ({
    minY: b.min.y + margin,
    maxY: b.max.y - margin,
    minZ: b.min.z + margin,
    maxZ: b.max.z - margin
  }));

  // Buat pilar-pilar dinding di antara setiap lubang jendela (termasuk pilar tengah di antara 2 jendela)
  let currentZ = -roomSize / 2;

  holes.forEach((h) => {
    // 1. Pilar di sebelah kiri lubang ini
    const pillarDepth = h.minZ - currentZ;
    if (pillarDepth > 0.01) {
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(wallThickness, wallHeight, pillarDepth),
        wallMat
      );
      pillar.position.set(0, wallHeight / 2, currentZ + pillarDepth / 2);
      leftWallGroup.add(pillar);
    }

    const holeWidth = h.maxZ - h.minZ;
    const holeCenterZ = (h.minZ + h.maxZ) / 2;

    // 2. Dinding di bawah lubang jendela
    if (h.minY > 0.01) {
      const bottomPart = new THREE.Mesh(
        new THREE.BoxGeometry(wallThickness, h.minY, holeWidth),
        wallMat
      );
      bottomPart.position.set(0, h.minY / 2, holeCenterZ);
      leftWallGroup.add(bottomPart);
    }

    // 3. Dinding di atas lubang jendela
    const topHeight = wallHeight - h.maxY;
    if (topHeight > 0.01) {
      const topPart = new THREE.Mesh(
        new THREE.BoxGeometry(wallThickness, topHeight, holeWidth),
        wallMat
      );
      topPart.position.set(0, h.maxY + topHeight / 2, holeCenterZ);
      leftWallGroup.add(topPart);
    }

    currentZ = h.maxZ;
  });

  // 4. Pilar penutup terakhir sampai ujung depan ruangan (z = +4)
  const endPillarDepth = (roomSize / 2) - currentZ;
  if (endPillarDepth > 0.01) {
    const endPillar = new THREE.Mesh(
      new THREE.BoxGeometry(wallThickness, wallHeight, endPillarDepth),
      wallMat
    );
    endPillar.position.set(0, wallHeight / 2, currentZ + endPillarDepth / 2);
    leftWallGroup.add(endPillar);
  }

  leftWallGroup.children.forEach(part => {
    part.castShadow = true;
    part.receiveShadow = true;
  });
}

// Bangun dinding sementara sebelum aset .glb selesai di-load
buildLeftWallWithHoles(null);

// D. Dinding Samping Kanan
const rightWallGroup = new THREE.Group();
const rightWallGeo = new THREE.BoxGeometry(0.2, wallHeight, roomSize);
const rightWall = new THREE.Mesh(rightWallGeo, wallMat);
rightWall.position.set(roomSize / 2, wallHeight / 2, 0);
rightWall.receiveShadow = true;
scene.add(rightWall);

// E. Karpet Vintage (Olive Green dengan Lis Krem Klasik)
const rugGroup = new THREE.Group();
const rugBorder = new THREE.Mesh(
  new THREE.BoxGeometry(2.9, 0.015, 2.2),
  new THREE.MeshStandardMaterial({ color: 0xdfd3b8, roughness: 0.9 })
);
const rugInner = new THREE.Mesh(
  new THREE.BoxGeometry(2.65, 0.02, 1.95),
  new THREE.MeshStandardMaterial({ color: 0x6b7c54, roughness: 0.92 })
);
rugBorder.receiveShadow = true;
rugInner.receiveShadow = true;
rugGroup.add(rugBorder, rugInner);
rugGroup.position.set(0.35, 0.01, 0.75);
scene.add(rugGroup);

// ==========================================
// 4. PENYIMPANAN & PEMUATAN ASET 3D
// ==========================================
const objectsMap = {
  bed: null,
  wardrobe: null,
  desk: null,
  window: null,
  lamp: null,
  frame1: null,
  frame2: null,
  clock: null,
  wallSign: null
};

const loader = new GLTFLoader();
const textureLoader = new THREE.TextureLoader();
const loadingEl = document.getElementById('loader');
let loadedCount = 0;
const totalAssets = 6; // 6 model .glb (wardrobe, bed, lamp, window, desk, clock)

function checkLoading() {
  loadedCount++;
  if (loadedCount >= totalAssets && loadingEl) {
    loadingEl.style.opacity = '0';
    setTimeout(() => loadingEl.remove(), 500);
    updateControlValues();
  }
}

// Layout awal aset .glb (Jendela digeser agak ke kanan di z = 1.1)
const assetFiles = [
  { key: 'wardrobe', path: 'assets/wardrobe.glb', pos: [2.2, 0, -3.3],   rotY: Math.PI },
  { key: 'bed',      path: 'assets/bed.glb',      pos: [-1.5, 0, -2.5],  rotY: 0 },
  { key: 'lamp',     path: 'assets/lamp.glb',     pos: [-0.2, 0, -3.3],  rotY: 0 },
  { key: 'window',   path: 'assets/window.glb',   pos: [-3.92, 2.1, 1.1], rotY: Math.PI / 2 },
  { key: 'desk',     path: 'assets/desk.glb',     pos: [-3.25, 0, 1.1],  rotY: Math.PI / 2 },
  { key: 'clock',    path: 'assets/clock.glb',    pos: [-1.5, 3.1, -3.89], rotY: 0 }
];

assetFiles.forEach(item => {
  loader.load(item.path, (gltf) => {
    const obj = gltf.scene;
    obj.position.set(...item.pos);
    obj.rotation.y = item.rotY || 0;
    obj.scale.set(1, 1, 1);

    obj.traverse((child) => {
      if (child.isMesh) {
        // Jendela tidak memblokir cahaya agar sinar matahari bisa menembus masuk
        child.castShadow = item.key !== 'window';
        child.receiveShadow = true;

        // Render 2 sisi (DoubleSide) pada jendela agar kusen/bingkai terlihat jelas dari luar & dalam
        if (item.key === 'window' && child.material) {
          child.material.side = THREE.DoubleSide;
        }
      }
      
    });

    scene.add(obj);
    objectsMap[item.key] = obj;

    if (item.key === 'lamp') {
      setLampState(isLampOn);
    }

    if (item.key === 'window') {
      buildLeftWallWithHoles(obj);
    }

    checkLoading();
  }, undefined, (error) => {
    console.warn(`Gagal memuat ${item.path}, menggunakan fallback box.`, error);
    const geo = new THREE.BoxGeometry(0.6, 0.6, 0.2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x8b6f4e });
    const fallbackMesh = new THREE.Mesh(geo, mat);
    fallbackMesh.position.set(...item.pos);
    scene.add(fallbackMesh);
    objectsMap[item.key] = fallbackMesh;
    checkLoading();
  });
});

// ==========================================
// 5. MEMBUAT FRAME VINTAGE MANUAL & FOTO ANGGOTA
// ==========================================
function createVintageFrame({
  width = 0.55,
  height = 0.7,
  borderThickness = 0.045,
  borderDepth = 0.04,
  woodColor = 0x4e301d,
  photoUrl = '',
  fallbackUrl = ''
}) {
  const frameGroup = new THREE.Group();

  const woodMaterial = new THREE.MeshStandardMaterial({
    color: woodColor,
    roughness: 0.55,
    metalness: 0.05,
  });

  // Bingkai Atas & Bawah
  const horizontalGeo = new THREE.BoxGeometry(width, borderThickness, borderDepth);
  const topBar = new THREE.Mesh(horizontalGeo, woodMaterial);
  topBar.position.set(0, (height - borderThickness) / 2, borderDepth / 2);
  topBar.castShadow = true;

  const bottomBar = new THREE.Mesh(horizontalGeo, woodMaterial);
  bottomBar.position.set(0, -(height - borderThickness) / 2, borderDepth / 2);
  bottomBar.castShadow = true;

  // Bingkai Kiri & Kanan
  const innerHeight = height - borderThickness * 2;
  const verticalGeo = new THREE.BoxGeometry(borderThickness, innerHeight, borderDepth);
  const leftBar = new THREE.Mesh(verticalGeo, woodMaterial);
  leftBar.position.set(-(width - borderThickness) / 2, 0, borderDepth / 2);
  leftBar.castShadow = true;

  const rightBar = new THREE.Mesh(verticalGeo, woodMaterial);
  rightBar.position.set((width - borderThickness) / 2, 0, borderDepth / 2);
  rightBar.castShadow = true;

  // Matte Krem Vintage
  const innerWidth = width - borderThickness * 2;
  const matteGeo = new THREE.PlaneGeometry(innerWidth, innerHeight);
  const matteMaterial = new THREE.MeshStandardMaterial({
    color: 0xf2e8d5,
    roughness: 0.85,
  });
  const matteMesh = new THREE.Mesh(matteGeo, matteMaterial);
  matteMesh.position.set(0, 0, borderDepth * 0.45);
  matteMesh.receiveShadow = true;

  // Bidang Foto Anggota (otomatis coba .jpeg lalu fallback ke .jpg jika tidak ketemu)
  const mattePadding = 0.035;
  const photoGeo = new THREE.PlaneGeometry(
    innerWidth - mattePadding * 2,
    innerHeight - mattePadding * 2
  );

  const photoMaterial = new THREE.MeshStandardMaterial({ roughness: 0.35 });
  textureLoader.load(
    photoUrl,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      photoMaterial.map = tex;
      photoMaterial.needsUpdate = true;
    },
    undefined,
    () => {
      if (fallbackUrl) {
        textureLoader.load(fallbackUrl, (texFallback) => {
          texFallback.colorSpace = THREE.SRGBColorSpace;
          photoMaterial.map = texFallback;
          photoMaterial.needsUpdate = true;
        });
      }
    }
  );

  const photoMesh = new THREE.Mesh(photoGeo, photoMaterial);
  photoMesh.position.set(0, 0, borderDepth * 0.48);

  frameGroup.add(topBar, bottomBar, leftBar, rightBar, matteMesh, photoMesh);
  return frameGroup;
}

// Pasang 2 Frame di atas kasur (menempel permukaan backWall di z = -3.898)
const wallSurfaceZ = -roomSize / 2 + 0.1 + 0.002;

const frameConfigs = [
  { key: 'frame1', pos: [-1.05, 2.25, wallSurfaceZ], photo: 'textures/dinar.jpeg', fallback: 'textures/dinar.jpg' },
  { key: 'frame2', pos: [-1.95, 2.25, wallSurfaceZ], photo: 'textures/mega.jpeg',  fallback: 'textures/mega.jpg' }
];

frameConfigs.forEach(item => {
  const frame = createVintageFrame({
    woodColor: 0x4a2c18,
    photoUrl: item.photo,
    fallbackUrl: item.fallback
  });
  frame.position.set(...item.pos);
  scene.add(frame);
  objectsMap[item.key] = frame;
});

// ==========================================
// 6. LAMPU TIDUR INTERAKTIF (INDEPENDEN DARI MODE MALAM)
// ==========================================
let isLampOn = false;
const lampLight = new THREE.PointLight(0xffb347, 0, 8, 1.4);
lampLight.position.set(-0.2, 1.45, -3.15);
lampLight.castShadow = true;
lampLight.shadow.bias = -0.005;
scene.add(lampLight);

function setLampState(turnOn) {
  isLampOn = turnOn;
  lampLight.intensity = turnOn ? 4.5 : 0;

  if (objectsMap.lamp) {
    objectsMap.lamp.traverse((child) => {
      if (child.isMesh && child.material) {
        child.material.emissive = new THREE.Color(turnOn ? 0xff9933 : 0x000000);
        child.material.emissiveIntensity = turnOn ? 0.9 : 0;
      }
    });
  }

  const btnLamp = document.getElementById('btn-lamp');
  if (btnLamp) {
    btnLamp.innerText = turnOn ? 'Lampu: Nyala' : 'Lampu: Mati';
  }
}

// ==========================================
// 6B. [UBAH] HIASAN DINDING KANAN: NEON LED SCRIPT SIGN WARNA COKLAT KAYU VINTAGE
// ==========================================
let isSignOn = true;
let neonLights = [];
let neonMaterial = null;
let neonTexOn = null;
let neonTexOff = null;

// Membuat tekstur tulisan neon transparan bernuansa coklat kayu vintage & pendar warm amber
function generateNeonSignTexture(isOn) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Helper menggambar teks neon script coklat vintage dengan pendar lampu hangat
  function drawNeonScript(text, x, y, fontSize) {
    ctx.font = `italic bold ${fontSize}px "Brush Script MT", "Segoe Script", "Lucida Handwriting", cursive`;

    if (isOn) {
      // Layer 1: Pendar luar lebar (warm amber lembut ke dinding)
      ctx.save();
      ctx.shadowColor = '#b86b28';
      ctx.shadowBlur = 55;
      ctx.strokeStyle = 'rgba(184, 107, 40, 0.7)';
      ctx.lineWidth = 20;
      ctx.strokeText(text, x, y);
      ctx.restore();

      // Layer 2: Pendar tengah (coklat karamel hangat)
      ctx.save();
      ctx.shadowColor = '#ffaa44';
      ctx.shadowBlur = 24;
      ctx.strokeStyle = '#9c6f44'; // Selaras dengan warna lantai kayu (0x9c6f44)
      ctx.lineWidth = 12;
      ctx.strokeText(text, x, y);
      ctx.restore();

      // Layer 3: Inti tulisan coklat kayu tua agar tegas & kontras di dinding
      ctx.save();
      ctx.shadowColor = '#ffcf87';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#4e2e16';
      ctx.strokeStyle = '#6e4220';
      ctx.lineWidth = 3;
      ctx.fillText(text, x, y);
      ctx.strokeText(text, x, y);
      ctx.restore();
    } else {
      // Tampilan tulisan saat lampu dimatikan (coklat kayu matte vintage)
      ctx.save();
      ctx.strokeStyle = '#3b2210';
      ctx.lineWidth = 4;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = '#6e4726';
      ctx.fillText(text, x, y);
      ctx.restore();
    }
  }

  // Baris 1: Kelompok J
  drawNeonScript('Kelompok J', canvas.width / 2, 235, 175);

  // Baris 2: Dinar & Mega + simbol hati ♡
  drawNeonScript('Dinar & Mega ♡', canvas.width / 2, 515, 195);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createNeonWallSign() {
  const signGroup = new THREE.Group();
  const signW = 3.6;
  const signH = 1.4;

  neonTexOn = generateNeonSignTexture(true);
  neonTexOff = generateNeonSignTexture(false);

  // Material transparan agar tulisan menempel langsung di dinding dengan pendar warm amber
  neonMaterial = new THREE.MeshStandardMaterial({
    map: neonTexOn,
    emissiveMap: neonTexOn,
    emissive: new THREE.Color(0xd98a3c),
    emissiveIntensity: 0.95,
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
    roughness: 0.35
  });

  const neonPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(signW, signH),
    neonMaterial
  );
  signGroup.add(neonPlane);

  // 3 titik lampu pendar warm amber di sepanjang tulisan agar dinding memantulkan cahaya hangat
  const lightPositionsX = [-1.1, 0, 1.1];
  lightPositionsX.forEach((lx) => {
    const pLight = new THREE.PointLight(0xffaa44, 1.8, 5.2, 1.6);
    pLight.position.set(lx, 0, 0.28);
    signGroup.add(pLight);
    neonLights.push(pLight);
  });

  // Tempel tipis di permukaan dalam dinding kanan menghadap ke dalam ruangan
  signGroup.position.set(roomSize / 2 - 0.115, 2.45, 0.45);
  signGroup.rotation.y = -Math.PI / 2;

  scene.add(signGroup);
  objectsMap.wallSign = signGroup;
}

function setWallSignState(turnOn) {
  isSignOn = turnOn;
  if (neonMaterial) {
    neonMaterial.map = turnOn ? neonTexOn : neonTexOff;
    neonMaterial.emissiveMap = turnOn ? neonTexOn : null;
    neonMaterial.emissiveIntensity = turnOn ? (isNight ? 1.5 : 0.85) : 0;
    neonMaterial.needsUpdate = true;
  }
  neonLights.forEach((light) => {
    light.intensity = turnOn ? (isNight ? 3.2 : 1.4) : 0;
  });
}

createNeonWallSign();

// ==========================================
// 7. UI INTERAKTIVITAS & KONTROL
// ==========================================
// 1. Kamera Views
document.getElementById('btn-front').addEventListener('click', () => {
  camera.position.set(0, 2.2, 7.5);
  controls.target.set(0, 1.2, 0);
  controls.enabled = false;
});

document.getElementById('btn-top').addEventListener('click', () => {
  camera.position.set(0, 10.5, 0.1);
  controls.target.set(0, 0, 0);
  controls.enabled = false;
});

document.getElementById('btn-orbit').addEventListener('click', () => {
  camera.position.set(0, 5.2, 9.8);
  controls.target.set(0, 1.2, 0);
  controls.enabled = true;
});

// 2. Mode Siang / Malam + Tombol Saklar Lampu Terpisah
let isNight = false;
const btnMode = document.getElementById('btn-mode');

// Tambahkan tombol saklar lampu tepat di samping tombol Mode Siang/Malam
const btnLamp = document.createElement('button');
btnLamp.id = 'btn-lamp';
btnLamp.type = 'button';
btnLamp.innerText = 'Lampu: Mati';
btnLamp.style.marginLeft = '6px';
btnMode.insertAdjacentElement('afterend', btnLamp);

btnLamp.addEventListener('click', () => {
  setLampState(!isLampOn);
});

// [UBAH] Mengatur warna cahaya, rona bayangan (ambientLight), dan sudut/panjang bayangan tiap waktu
function applyTimeAtmosphere(preset) {
  if (preset === 'pagi') {
    isNight = false;
    scene.background = new THREE.Color(0xdbeeff);

    // Bayangan pagi bersemu biru sejuk embun pagi, sinar matahari keemasan lembut
    ambientLight.color.set(0x9bb8d9);
    ambientLight.intensity = 1.1;

    dirLight.color.set(0xffe0a3);
    dirLight.intensity = 1.5;
    dirLight.position.set(-9, 6.5, 5); // Matahari pagi agak rendah -> bayangan memanjang ke kanan depan

    windowLight.color.set(0xffdfa0);
    windowLight.intensity = 18;
    windowLight.target.position.set(1.4, 0, -0.8);

    btnMode.innerText = 'Mode: Siang';
  } else if (preset === 'sore') {
    isNight = false;
    scene.background = new THREE.Color(0xf4b183);

    // Bayangan sore bersemu ungu-hangat senja, sinar matahari jingga pekat
    ambientLight.color.set(0x9e768f);
    ambientLight.intensity = 0.85;

    dirLight.color.set(0xff7b29);
    dirLight.intensity = 1.6;
    dirLight.position.set(-10, 5.0, -3); // Matahari sore rendah dari depan-kiri -> bayangan panjang & dramatis

    windowLight.color.set(0xff6a1a);
    windowLight.intensity = 22;
    windowLight.target.position.set(1.6, 0, 0.8);

    btnMode.innerText = 'Mode: Siang';
  } else if (preset === 'malam') {
    isNight = true;
    scene.background = new THREE.Color(0x0a1128);

    // Bayangan malam gelap biru tua pekat, cahaya bulan biru dingin
    ambientLight.color.set(0x1b2b4b);
    ambientLight.intensity = 0.35;

    dirLight.color.set(0x5c85d6);
    dirLight.intensity = 0.45;
    dirLight.position.set(-6, 8.5, 3);

    windowLight.color.set(0x4d79ff); // Sinar bulan kebiruan menembus jendela
    windowLight.intensity = 7;
    windowLight.target.position.set(0.8, 0, -0.5);

    btnMode.innerText = 'Mode: Malam';
    setLampState(true); // Lampu kamar menyala memberi bayangan hangat oranye di sekitar meja/kasur
  } else {
    // Siang (Default)
    isNight = false;
    scene.background = new THREE.Color(0xcfe8f7);

    // Bayangan siang netral sedikit kebiruan langit cerah, sinar putih hangat
    ambientLight.color.set(0xc9dcf0);
    ambientLight.intensity = 1.3;

    dirLight.color.set(0xfff6e5);
    dirLight.intensity = 1.7;
    dirLight.position.set(-6, 11, 3); // Matahari siang tinggi -> bayangan lebih pendek & tegas

    windowLight.color.set(0xfff5dc);
    windowLight.intensity = 18;
    windowLight.target.position.set(0.5, 0, -0.3);

    btnMode.innerText = 'Mode: Siang';
    
  }
  setWallSignState(isSignOn);
}

btnMode.addEventListener('click', () => {
  if (!isNight) {
    applyTimeAtmosphere('malam');
    selectColor.value = 'malam'; // [BARU] Sinkronkan dropdown
  } else {
    applyTimeAtmosphere('siang');
    selectColor.value = 'siang'; // [BARU] Sinkronkan dropdown
    setLampState(false);
  }
});

// 3. Slider Intensitas & Dropdown Warna Cahaya (Pagi, Siang, Sore, Malam + Warna Custom)
const rangeIntensity = document.getElementById('range-intensity');
const valIntensity = document.getElementById('val-intensity');
rangeIntensity.addEventListener('input', (e) => {
  const val = parseFloat(e.target.value);
  dirLight.intensity = val;
  windowLight.intensity = val * 10;
  valIntensity.innerText = val.toFixed(1);
});

const selectColor = document.getElementById('select-color');
// Isi opsi suasana waktu (Pagi, Siang, Sore, Malam) di dropdown Warna Cahaya
selectColor.innerHTML = `
  <option value="siang">Siang (Putih Cerah)</option>
  <option value="pagi">Pagi (Hangat Lembut)</option>
  <option value="sore">Sore (Jingga Senja)</option>
  <option value="malam">Malam (Biru Bulan)</option>
`;

selectColor.addEventListener('change', (e) => {
  applyTimeAtmosphere(e.target.value);
});

// 4. Panel Transformasi Individual Per Objek
const objectLabels = {
  bed: "Kasur (Bed)",
  wardrobe: "Lemari (Wardrobe)",
  desk: "Meja + Kursi (Desk)",
  window: "Jendela (Window)",
  lamp: "Lampu Lantai (Lamp)",
  frame1: "Figura 1 (Dinar)",
  frame2: "Figura 2 (Mega)",
  clock: "Jam Dinding (Clock)",
  wallSign: "Neon Kelompok J"
};

const panelContainer = document.getElementById('objects-panel-container');
const objectPanels = {};

function clampPosition(val) {
  const limit = 4.0; // Batas geser ±4.0 agar tidak keluar dari ruangan
  return Math.max(-limit, Math.min(limit, val));
}

Object.keys(objectLabels).forEach((key) => {
  const details = document.createElement('details');
  details.className = 'obj-card';
  details.id = `panel-${key}`;

  details.innerHTML = `
    <summary>${objectLabels[key]}</summary>
    <label>Geser X: <span id="val-posx-${key}">0</span></label>
    <input type="range" id="range-posx-${key}" min="-4.0" max="4.0" step="0.1" value="0" />

    <label>Geser Z: <span id="val-posz-${key}">0</span></label>
    <input type="range" id="range-posz-${key}" min="-4.0" max="4.0" step="0.1" value="0" />

    <label>Rotasi Y: <span id="val-roty-${key}">0</span>°</label>
    <input type="range" id="range-roty-${key}" min="0" max="360" step="1" value="0" />

    <label>Skala: <span id="val-scale-${key}">1.0</span></label>
    <input type="range" id="range-scale-${key}" min="0.5" max="2" step="0.1" value="1" />
  `;

  panelContainer.appendChild(details);
  objectPanels[key] = details;

  const rX = details.querySelector(`#range-posx-${key}`);
  const rZ = details.querySelector(`#range-posz-${key}`);
  const rRot = details.querySelector(`#range-roty-${key}`);
  const rScale = details.querySelector(`#range-scale-${key}`);

  const vX = details.querySelector(`#val-posx-${key}`);
  const vZ = details.querySelector(`#val-posz-${key}`);
  const vRot = details.querySelector(`#val-roty-${key}`);
  const vScale = details.querySelector(`#val-scale-${key}`);

  rX.addEventListener('input', (e) => {
    const obj = objectsMap[key];
    if (!obj) return;
    const newX = clampPosition(parseFloat(e.target.value));
    obj.position.x = newX;
    rX.value = newX;
    vX.innerText = newX.toFixed(1);

    if (key === 'lamp') lampLight.position.x = newX;
    if (key === 'window') windowLight.position.x = newX + 0.15;
  });

  rZ.addEventListener('input', (e) => {
    const obj = objectsMap[key];
    if (!obj) return;
    const newZ = clampPosition(parseFloat(e.target.value));
    obj.position.z = newZ;
    rZ.value = newZ;
    vZ.innerText = newZ.toFixed(1);

    if (key === 'lamp') lampLight.position.z = newZ;
    if (key === 'window') {
      windowLight.position.z = newZ;
      buildLeftWallWithHoles(obj);
    }
    
  });

  rRot.addEventListener('input', (e) => {
    const obj = objectsMap[key];
    if (!obj) return;
    const deg = parseFloat(e.target.value);
    obj.rotation.y = THREE.MathUtils.degToRad(deg);
    vRot.innerText = Math.round(deg);
  });

  rScale.addEventListener('input', (e) => {
    const obj = objectsMap[key];
    if (!obj) return;
    const scl = parseFloat(e.target.value);
    obj.scale.set(scl, scl, scl);
    vScale.innerText = scl.toFixed(1);

    if (key === 'window') buildLeftWallWithHoles(obj);
    
  });
});

function updateControlValues() {
  Object.keys(objectLabels).forEach((key) => {
    const obj = objectsMap[key];
    if (!obj) return;

    const rX = document.getElementById(`range-posx-${key}`);
    const rZ = document.getElementById(`range-posz-${key}`);
    const rRot = document.getElementById(`range-roty-${key}`);
    const rScale = document.getElementById(`range-scale-${key}`);

    rX.value = obj.position.x;
    document.getElementById(`val-posx-${key}`).innerText = obj.position.x.toFixed(1);

    rZ.value = obj.position.z;
    document.getElementById(`val-posz-${key}`).innerText = obj.position.z.toFixed(1);

    const rotDeg = THREE.MathUtils.radToDeg(obj.rotation.y) % 360;
    rRot.value = rotDeg >= 0 ? rotDeg : rotDeg + 360;
    document.getElementById(`val-roty-${key}`).innerText = Math.round(rRot.value);

    rScale.value = obj.scale.x;
    document.getElementById(`val-scale-${key}`).innerText = obj.scale.x.toFixed(1);
  });
}

// 5. Raycaster: Klik objek 3D di layar (buka panel & toggle lampu jika klik lampu)
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

renderer.domElement.addEventListener('pointerdown', (event) => {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(mouse, camera);

  const interactableObjects = Object.values(objectsMap).filter(Boolean);
  const intersects = raycaster.intersectObjects(interactableObjects, true);

  if (intersects.length > 0) {
    let clickedMesh = intersects[0].object;

    let foundKey = null;
    while (clickedMesh) {
      for (const [key, rootObj] of Object.entries(objectsMap)) {
        if (rootObj === clickedMesh) {
          foundKey = key;
          break;
        }
      }
      if (foundKey) break;
      clickedMesh = clickedMesh.parent;
    }

    if (foundKey) {
      if (foundKey === 'lamp') {
        setLampState(!isLampOn);
      }
      if (foundKey === 'wallSign') {
        setWallSignState(!isSignOn);
      }
      if (objectPanels[foundKey]) {
        Object.values(objectPanels).forEach(panel => (panel.open = false));
        objectPanels[foundKey].open = true;
        objectPanels[foundKey].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }
});

// Window Resize Handler
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Animation Loop
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();