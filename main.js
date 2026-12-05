import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Setup Scene, Camera, Renderer
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe3ff); // Default Day Mode background

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 5, 10);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement); 

// OrbitControls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;

// Pencahayaan (Lighting)
const ambientLight = new THREE.AmbientLight(0xffffff, 3);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 2);
dirLight.position.set(5, 8, 5);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 1024;
dirLight.shadow.mapSize.height = 1024;
scene.add(dirLight);

// MEMBUAT LANTAI & DINDING KAMAR
const roomSize = 8;
const wallHeight = 3.5;

// A. Lantai Kamar
const floorGeo = new THREE.BoxGeometry(roomSize, 0.2, roomSize);
const floorMat = new THREE.MeshStandardMaterial({ color: 0xe3cca8 });
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.position.y = -0.1;
floor.receiveShadow = true;
scene.add(floor);

// Material untuk dinding
const wallMat = new THREE.MeshStandardMaterial({ color: 0xfaf8f5, roughness: 0.9 });

// B. Dinding Belakang
const backWallGeo = new THREE.BoxGeometry(roomSize, wallHeight, 0.2);
const backWall = new THREE.Mesh(backWallGeo, wallMat);
backWall.position.set(0, wallHeight / 2, -roomSize / 2);
backWall.receiveShadow = true;
scene.add(backWall);

// C. Dinding Samping Kiri
const leftWallGeo = new THREE.BoxGeometry(0.2, wallHeight, roomSize);
const leftWall = new THREE.Mesh(leftWallGeo, wallMat);
leftWall.position.set(-roomSize / 2, wallHeight / 2, 0);
leftWall.receiveShadow = true;
scene.add(leftWall);

// --- PENYIMPANAN OBJEK 3D ---
const objectsMap = {
  bed: null,
  wardrobe: null,
  desk: null,
  window: null,
  lamp: null,
  frame1: null,
  frame2: null,
  clock: null
};

// Loading Textures & Models
const loader = new GLTFLoader();
const loadingEl = document.getElementById('loader');
let loadedCount = 0;
const totalAssets = 8;

function checkLoading() {
  loadedCount++;
  if (loadedCount >= totalAssets) {
    loadingEl.style.opacity = '0';
    setTimeout(() => loadingEl.remove(), 500);
    updateControlValues();
  }
}

// Load 3 Tekstur Foto Anggota
const textureLoader = new THREE.TextureLoader();
const texture1 = textureLoader.load('textures/dinar.jpg', () => applyPhotoTexture(objectsMap.frame1, texture1));
const texture2 = textureLoader.load('textures/mega.jpg', () => applyPhotoTexture(objectsMap.frame2, texture2)); 

function applyPhotoTexture(model, texture) {
  if (!model) return;   
  model.traverse((child) => {
    if (child.isMesh) { 
      child.material = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.2
      });
    }
  });
}

// layout awal asset 3d
const assetFiles = [
  { key: 'wardrobe', path: 'assets/wardrobe.glb', pos: [2.2, 0, -3.3], rotY: Math.PI },
  { key: 'bed',      path: 'assets/bed.glb',      pos: [-1.5, 0, -2.5], rotY: 0 },
  { key: 'lamp',     path: 'assets/lamp.glb',     pos: [-0.2, 0, -3.3], rotY: 0 },
  { key: 'window',   path: 'assets/window.glb',   pos: [-3.88, 1.9, 2.0], rotY: Math.PI / 2 },
  { key: 'desk',     path: 'assets/desk.glb',     pos: [-3.3, 0, 0.5],  rotY: Math.PI / 2 },
    { key: 'frame1', path: 'assets/frame1.glb', pos: [-0.6, 2.5, -3.9] },  
  { key: 'frame2', path: 'assets/frame2.glb', pos: [-2.8, 2.5, -3.9] },  
  { key: 'clock', path: 'assets/clock.glb', pos: [-1.7, 2.5, -3.9] }
];

assetFiles.forEach(item => {
  loader.load(item.path, (gltf) => {
    const obj = gltf.scene;
    obj.position.set(...item.pos);
    obj.rotation.y = item.rotY || 0; // Terapkan rotasi awal
    obj.scale.set(1, 1, 1);

    obj.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    scene.add(obj);
    objectsMap[item.key] = obj;

    // Pastikan status lampu sinkron begitu lamp.glb selesai dimuat
    if (item.key === 'lamp') {
      setLampState(isNight);
    }

    checkLoading();
  }, undefined, (error) => {
    console.warn(`Gagal memuat ${item.path}, menggunakan fallback box.`, error);
    const geo = new THREE.BoxGeometry(0.8, 0.8, 0.8);
    const mat = new THREE.MeshStandardMaterial({ color: 0x888888 });
    const fallbackMesh = new THREE.Mesh(geo, mat);
    fallbackMesh.position.set(...item.pos);
    scene.add(fallbackMesh);
    objectsMap[item.key] = fallbackMesh;
    checkLoading();
  });
});

// ==========================================
// LAMPU TIDUR (POINT LIGHT + EFEK PIJAR)
// ==========================================
const lampLight = new THREE.PointLight(0xffb347, 0, 7, 1.5); // Intensitas awal 0 (mati saat siang)
lampLight.position.set(-0.2, 1.4, -3.1); // Sesuaikan Y dengan tinggi kap lamp.glb
lampLight.castShadow = true;
lampLight.shadow.bias = -0.005;
scene.add(lampLight);

function setLampState(turnOn) {
  lampLight.intensity = turnOn ? 3.5 : 0;

  if (objectsMap.lamp) {
    objectsMap.lamp.traverse((child) => {
      if (child.isMesh && child.material) {
        child.material.emissive = new THREE.Color(turnOn ? 0xff9933 : 0x000000);
        child.material.emissiveIntensity = turnOn ? 0.9 : 0;
      }
    });
  }
}

// Karpet hijau di tengah ruangan (opsional)
const rug = new THREE.Mesh(
  new THREE.BoxGeometry(2.6, 0.02, 2.0),
  new THREE.MeshStandardMaterial({ color: 0x8fa368, roughness: 0.9 })
);
rug.position.set(0.3, 0.01, 0.8);
rug.receiveShadow = true;
scene.add(rug);

// --- UI INTERAKTIVITAS & KONTROL ---
// 1. Kamera Views
document.getElementById('btn-front').addEventListener('click', () => {
  camera.position.set(0, 2, 7);
  controls.target.set(0, 1, 0);
  controls.enabled = false;
});

document.getElementById('btn-top').addEventListener('click', () => {
  camera.position.set(0, 10, 0);
  controls.target.set(0, 0, 0);
  controls.enabled = false;
});

document.getElementById('btn-orbit').addEventListener('click', () => {
  camera.position.set(0, 5, 10);
  controls.target.set(0, 0, 0);
  controls.enabled = true;
});

// 2. Mode Siang / Malam
// 2. Mode Siang / Malam
let isNight = false;
const btnMode = document.getElementById('btn-mode');
btnMode.addEventListener('click', () => {
  isNight = !isNight;
  if (isNight) {
    scene.background = new THREE.Color(0x0a1128);
    ambientLight.intensity = 0.25;
    dirLight.intensity = 0.2;
    btnMode.innerText = "Mode: Malam";
    setLampState(true); // Lampu kamar menyala hangat
  } else {
    scene.background = new THREE.Color(0xbfe3ff);
    ambientLight.intensity = 3;
    dirLight.intensity = 2;
    btnMode.innerText = "Mode: Siang";
    setLampState(false); // Lampu kamar mati saat siang
  }
});

// 3. Slider Intensitas & Warna Cahaya
const rangeIntensity = document.getElementById('range-intensity');
const valIntensity = document.getElementById('val-intensity');
rangeIntensity.addEventListener('input', (e) => {
  const val = parseFloat(e.target.value);
  dirLight.intensity = val;
  valIntensity.innerText = val.toFixed(1);
});

const selectColor = document.getElementById('select-color');
selectColor.addEventListener('change', (e) => {
  dirLight.color.set(e.target.value);
});

// 4. Panel Transformasi Individual Per Objek (Revisi Masukan Dosen)
const objectLabels = {
  bed: "Kasur (Bed)",
  wardrobe: "Lemari (Wardrobe)",
  desk: "Meja + Kursi (Desk)",
  window: "Jendela (Window)",
  lamp: "Lampu Lantai (Lamp)",
  frame1: "Figura 1 (Dinar)",
  frame2: "Figura 2 (Mega)",
  clock: "Jam Dinding (Clock)"
};

const panelContainer = document.getElementById('objects-panel-container');
const objectPanels = {};

function clampPosition(val) {
  const limit = 3.5;
  return Math.max(-limit, Math.min(limit, val));
}

// Generate panel kontrol tersendiri untuk setiap objek
Object.keys(objectLabels).forEach((key) => {
  const details = document.createElement('details');
  details.className = 'obj-card';
  details.id = `panel-${key}`;

  details.innerHTML = `
    <summary>${objectLabels[key]}</summary>
    <label>Geser X: <span id="val-posx-${key}">0</span></label>
    <input type="range" id="range-posx-${key}" min="-3.5" max="3.5" step="0.1" value="0" />

    <label>Geser Z: <span id="val-posz-${key}">0</span></label>
    <input type="range" id="range-posz-${key}" min="-3.4" max="3.4" step="0.1" value="0" />

    <label>Rotasi Y: <span id="val-roty-${key}">0</span>°</label>
    <input type="range" id="range-roty-${key}" min="0" max="360" step="1" value="0" />

    <label>Skala: <span id="val-scale-${key}">1.0</span></label>
    <input type="range" id="range-scale-${key}" min="0.5" max="2" step="0.1" value="1" />
  `;

  panelContainer.appendChild(details);
  objectPanels[key] = details;

  // Event listeners khusus untuk objek ini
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
  });

  rZ.addEventListener('input', (e) => {
    const obj = objectsMap[key];
    if (!obj) return;
    const newZ = clampPosition(parseFloat(e.target.value));
    obj.position.z = newZ;
    rZ.value = newZ;
    vZ.innerText = newZ.toFixed(1);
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
  });
});

// Sinkronkan nilai awal semua panel setelah semua aset 3D selesai dimuat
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

// D. Dinding Samping Kanan
const rightWallGeo = new THREE.BoxGeometry(0.2, wallHeight, roomSize);
const rightWall = new THREE.Mesh(rightWallGeo, wallMat);
rightWall.position.set(roomSize / 2, wallHeight / 2, 0);
rightWall.receiveShadow = true;
scene.add(rightWall);

// 5. Raycaster: Klik langsung benda 3D di layar untuk membuka panelnya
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

    // Cari root object yang cocok dengan objectsMap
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

    if (foundKey && objectPanels[foundKey]) {
      // Tutup panel lain dan buka panel objek yang diklik
      Object.values(objectPanels).forEach(panel => (panel.open = false));
      objectPanels[foundKey].open = true;
      objectPanels[foundKey].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
