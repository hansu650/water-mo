const gameState = {
    score: 0,
    timeRemaining: 60,
    isGameActive: false,
    fruits: [],
    particles: [],
    bladeTrails: [],
    handLandmarks: null,
    fingerTip: { x: 0, y: 0, z: 0 },
    prevFingerTip: { x: 0, y: 0, z: 0 },
    lastFrameTime: 0,
    lastSpawnTime: 0,
    spawnInterval: 1500,
    defaultSpawnInterval: 1500,
    roundStartTime: 0,
    defaultRoundDuration: 60,
    desktopSpawnRange: 24,
    mobileSpawnRange: 14,
    frameCount: 0,
    activeQuote: '',
    activeQuoteGlyphs: [],
    quoteSpawnPool: [],
    revealedGlyphCounts: {},
    debugVisible: true,
};

const videoElement = document.getElementById('video');
const gameCanvas = document.getElementById('game-canvas');
const handCanvas = document.getElementById('hand-canvas');
const handCtx = handCanvas.getContext('2d');
const scoreElement = document.getElementById('score');
const livesElement = document.getElementById('lives');
const startScreen = document.getElementById('start-screen');
const startButton = document.getElementById('start-button');
const gameOverScreen = document.getElementById('game-over');
const restartButton = document.getElementById('restart-button');
const finalScoreElement = document.getElementById('final-score');
const loadingScreen = document.getElementById('loading');
const startQuoteElement = document.getElementById('start-quote');
const activeQuoteElement = document.getElementById('active-quote');
const finalQuoteElement = document.getElementById('final-quote');
const loadingQuoteElement = document.getElementById('loading-quote');
const ambientQuoteElement = document.getElementById('ambient-quote');

const quoteLibrary = [
    '指尖所至，虚空生墨。',
    '一挥手，便把无形斩成风景。',
    '墨不是落在纸上，而是落在时间里。',
    '当身体成为笔，世界便有了新的留白。',
    '每一次挥动，都是人与机器的一次对话。',
    '技术捕捉动作，艺术回应心意。',
    '虚空无纸，万象皆可成画。',
    '墨刃划过之处，现实与幻境短暂相逢。',
    '人以手势入画，AI 以算法回声。',
    '所见是光影，所感是气韵。',
    '一念起，墨色生；一手落，万象开。',
    '真正的交互，不是控制屏幕，而是唤醒屏幕。',
    '水墨本无声，因人的动作而有了呼吸。',
    '在虚拟之中，我们重新看见身体的存在。',
    'AI 不替人作画，它让人的动作成为画。',
    '刀光未必锋利，也可以温柔如墨。',
    '每一道轨迹，都是身体写下的诗。',
    '屏幕不是边界，而是一面会回应的镜子。',
    '指尖一动，山水未远。',
    '让算法退后一步，让想象站到光里。'
];

const quotePunctuationPattern = /[，。；、？！,.!?:：\s]/u;
const glyphMaterialCache = new Map();
const glyphGeometry = new THREE.PlaneGeometry(4.2, 4.2);
const glyphPalettes = [
    { ink: '#16181b', wash: 'rgba(22, 24, 27, 0.18)', accent: '#daa520' },
    { ink: '#243746', wash: 'rgba(36, 55, 70, 0.18)', accent: '#c38f3e' },
    { ink: '#5d2f2f', wash: 'rgba(93, 47, 47, 0.16)', accent: '#d7b06b' },
    { ink: '#37524a', wash: 'rgba(55, 82, 74, 0.16)', accent: '#d7b06b' }
];

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ canvas: gameCanvas, alpha: true, antialias: false });

if (isMobileDevice()) {
    renderer.setPixelRatio(Math.min(0.5, window.devicePixelRatio * 0.5));
} else {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
}

renderer.setClearColor(0xdceef7, 0.0);
renderer.setSize(getRenderWidth(), window.innerHeight);

const ambientLight = new THREE.AmbientLight(0xf7fdff, 0.82);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 0.88);
directionalLight.position.set(2, 12, 12);
scene.add(directionalLight);

camera.position.z = 20;

let hands;

function isMobileDevice() {
    const userAgent = navigator.userAgent || navigator.vendor || window.opera;
    const isIOS = /iPad|iPhone|iPod/.test(userAgent) && !window.MSStream;
    const isAndroid = /android/i.test(userAgent);
    return isIOS || isAndroid;
}

function isSinglePaneLayout() {
    return window.innerWidth <= 900;
}

function getRenderWidth() {
    return isSinglePaneLayout() ? window.innerWidth : window.innerWidth * 0.5;
}

function getStageOffsetX() {
    return isSinglePaneLayout() ? 0 : window.innerWidth * 0.5;
}

function escapeHtml(value) {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');
}

function shuffleArray(values) {
    for (let index = values.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [values[index], values[swapIndex]] = [values[swapIndex], values[index]];
    }
    return values;
}

function splitQuoteIntoGlyphs(quote) {
    return Array.from(quote).filter((character) => !quotePunctuationPattern.test(character));
}

function pickRandomQuote(previousQuote = '') {
    let nextQuote = quoteLibrary[Math.floor(Math.random() * quoteLibrary.length)];

    if (quoteLibrary.length > 1) {
        while (nextQuote === previousQuote) {
            nextQuote = quoteLibrary[Math.floor(Math.random() * quoteLibrary.length)];
        }
    }

    return nextQuote;
}

function rebuildQuoteSpawnPool() {
    gameState.quoteSpawnPool = shuffleArray([...gameState.activeQuoteGlyphs]);
}

function getNextGlyphCharacter() {
    if (!gameState.quoteSpawnPool.length) {
        rebuildQuoteSpawnPool();
    }

    return gameState.quoteSpawnPool.pop() || '墨';
}

function renderQuoteProgress() {
    if (!gameState.activeQuote || !activeQuoteElement) {
        return;
    }

    const seenGlyphCounts = {};
    const markup = Array.from(gameState.activeQuote).map((character) => {
        if (quotePunctuationPattern.test(character)) {
            return `<span class="quote-punc">${escapeHtml(character)}</span>`;
        }

        seenGlyphCounts[character] = (seenGlyphCounts[character] || 0) + 1;
        const revealedCount = gameState.revealedGlyphCounts[character] || 0;
        const revealed = seenGlyphCounts[character] <= revealedCount;

        return `<span class="quote-char${revealed ? ' revealed' : ''}">${escapeHtml(character)}</span>`;
    }).join('');

    activeQuoteElement.innerHTML = markup;
}

function syncQuoteDisplays() {
    if (startQuoteElement) {
        startQuoteElement.textContent = gameState.activeQuote;
    }

    if (loadingQuoteElement) {
        loadingQuoteElement.textContent = gameState.activeQuote;
    }

    if (ambientQuoteElement) {
        ambientQuoteElement.textContent = gameState.activeQuote;
    }

    if (finalQuoteElement) {
        finalQuoteElement.textContent = gameState.activeQuote;
    }

    renderQuoteProgress();
}

function selectRoundQuote() {
    gameState.activeQuote = pickRandomQuote(gameState.activeQuote);
    gameState.activeQuoteGlyphs = splitQuoteIntoGlyphs(gameState.activeQuote);
    gameState.revealedGlyphCounts = {};
    rebuildQuoteSpawnPool();
    syncQuoteDisplays();
}

function updateQuoteProgress(character) {
    if (!character) {
        renderQuoteProgress();
        return;
    }

    const totalMatches = gameState.activeQuoteGlyphs.filter((glyph) => glyph === character).length;
    const currentMatches = gameState.revealedGlyphCounts[character] || 0;

    if (currentMatches < totalMatches) {
        gameState.revealedGlyphCounts[character] = currentMatches + 1;
    }

    renderQuoteProgress();
}

function createGlyphTexture(character, palette) {
    const canvas = document.createElement('canvas');
    const size = 512;
    const context = canvas.getContext('2d');

    canvas.width = size;
    canvas.height = size;

    const wash = context.createRadialGradient(
        size * 0.5,
        size * 0.5,
        size * 0.12,
        size * 0.5,
        size * 0.5,
        size * 0.42
    );
    wash.addColorStop(0, palette.wash);
    wash.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = wash;
    context.beginPath();
    context.arc(size * 0.5, size * 0.5, size * 0.34, 0, Math.PI * 2);
    context.fill();

    for (let index = 0; index < 6; index += 1) {
        const radius = 12 + Math.random() * 24;
        const x = 112 + Math.random() * 288;
        const y = 112 + Math.random() * 288;
        context.fillStyle = `rgba(18, 24, 27, ${0.03 + Math.random() * 0.05})`;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
    }

    context.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    context.lineWidth = 8;
    context.beginPath();
    context.arc(size * 0.5, size * 0.5, size * 0.31, 0, Math.PI * 2);
    context.stroke();

    context.font = `600 ${Math.floor(size * 0.56)}px "STKaiti", "KaiTi", "DFKai-SB", "Songti SC", serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.shadowColor = 'rgba(18, 24, 27, 0.18)';
    context.shadowBlur = 18;
    context.fillStyle = palette.ink;
    context.fillText(character, size * 0.5, size * 0.53);

    context.shadowBlur = 0;
    context.fillStyle = palette.accent;
    context.beginPath();
    context.arc(size * 0.78, size * 0.24, 9, 0, Math.PI * 2);
    context.fill();

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
}

function getGlyphMaterial(character) {
    const paletteIndex = Math.floor(Math.random() * glyphPalettes.length);
    const cacheKey = `${character}-${paletteIndex}`;

    if (!glyphMaterialCache.has(cacheKey)) {
        const texture = createGlyphTexture(character, glyphPalettes[paletteIndex]);
        const material = new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            side: THREE.DoubleSide,
            depthWrite: false,
        });
        glyphMaterialCache.set(cacheKey, material);
    }

    return glyphMaterialCache.get(cacheKey);
}

async function setupHandTracking() {
    if (!window.Hands || !window.Camera) {
        throw new Error('MediaPipe dependencies are unavailable.');
    }

    hands = new Hands({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
    });

    hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 0,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
    });

    hands.onResults(onHandResults);

    let width = 640;
    let height = 360;

    if (isMobileDevice()) {
        width *= 0.5;
        height *= 0.5;
    }

    const trackingCamera = new Camera(videoElement, {
        onFrame: async () => {
            await hands.send({ image: videoElement });
        },
        width,
        height,
    });

    await trackingCamera.start();
}

function onHandResults(results) {
    if (gameState.frameCount % 2 === 0) {
        handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);
    }

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        gameState.handLandmarks = results.multiHandLandmarks[0];

        if (gameState.debugVisible && gameState.frameCount % 2 === 0) {
            drawHandLandmarks(results.multiHandLandmarks[0]);
        }

        gameState.prevFingerTip = { ...gameState.fingerTip };

        const indexTip = gameState.handLandmarks[8];
        gameState.fingerTip = {
            x: 1 - indexTip.x,
            y: indexTip.y,
            z: indexTip.z,
        };

        const distance = Math.sqrt(
            Math.pow(gameState.fingerTip.x - gameState.prevFingerTip.x, 2) +
            Math.pow(gameState.fingerTip.y - gameState.prevFingerTip.y, 2)
        );

        if (distance > 0.02 && gameState.isGameActive) {
            createBladeTrail(
                gameState.fingerTip.x * getRenderWidth(),
                gameState.fingerTip.y * window.innerHeight,
                gameState.prevFingerTip.x * getRenderWidth(),
                gameState.prevFingerTip.y * window.innerHeight
            );
        }
    } else {
        gameState.handLandmarks = null;
    }

    gameState.frameCount += 1;
}

function drawHandLandmarks(landmarks) {
    const canvasWidth = handCanvas.width;
    const canvasHeight = handCanvas.height;
    const mirroredLandmarks = landmarks.map((landmark) => ({
        x: 1 - landmark.x,
        y: landmark.y,
        z: landmark.z,
    }));

    const connections = [
        [0, 1], [1, 2], [2, 3], [3, 4],
        [0, 5], [5, 6], [6, 7], [7, 8],
        [0, 9], [9, 10], [10, 11], [11, 12],
        [0, 13], [13, 14], [14, 15], [15, 16],
        [0, 17], [17, 18], [18, 19], [19, 20],
        [0, 5], [5, 9], [9, 13], [13, 17],
    ];

    handCtx.lineWidth = 3;
    handCtx.strokeStyle = 'rgba(34, 30, 30, 0.72)';
    handCtx.beginPath();

    for (const [startIndex, endIndex] of connections) {
        const start = mirroredLandmarks[startIndex];
        const end = mirroredLandmarks[endIndex];
        handCtx.moveTo(start.x * canvasWidth, start.y * canvasHeight);
        handCtx.lineTo(end.x * canvasWidth, end.y * canvasHeight);
    }

    handCtx.stroke();
    handCtx.fillStyle = 'rgba(80, 72, 68, 0.78)';

    for (const landmark of mirroredLandmarks) {
        handCtx.beginPath();
        handCtx.arc(landmark.x * canvasWidth, landmark.y * canvasHeight, 5, 0, 2 * Math.PI);
        handCtx.fill();
    }

    const indexTip = mirroredLandmarks[8];
    handCtx.fillStyle = 'rgba(218, 165, 32, 0.9)';
    handCtx.beginPath();
    handCtx.arc(indexTip.x * canvasWidth, indexTip.y * canvasHeight, 8, 0, 2 * Math.PI);
    handCtx.fill();
}

function createBladeTrail(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx);
    const trail = document.createElement('div');

    trail.className = 'blade-trail';
    trail.style.width = `${length}px`;
    trail.style.left = `${x1 + getStageOffsetX()}px`;
    trail.style.top = `${y1}px`;
    trail.style.transform = `rotate(${angle}rad)`;

    const inkColors = [
        'rgba(20, 20, 20, 0.82)',
        'rgba(46, 40, 38, 0.78)',
        'rgba(80, 80, 80, 0.72)',
        'rgba(218, 165, 32, 0.55)'
    ];
    const randomColor = inkColors[Math.floor(Math.random() * inkColors.length)];
    trail.style.background = `linear-gradient(90deg, rgba(20, 20, 20, 0), ${randomColor})`;
    trail.style.boxShadow = '0 0 10px 2px rgba(20, 20, 20, 0.18), 0 0 14px 2px rgba(218, 165, 32, 0.12)';

    document.body.appendChild(trail);
    gameState.bladeTrails.push({
        element: trail,
        timestamp: Date.now(),
    });
}

function updateBladeTrails() {
    const now = Date.now();

    gameState.bladeTrails = gameState.bladeTrails.filter((trail) => {
        const age = now - trail.timestamp;
        const trailDuration = 350;

        if (age > trailDuration) {
            trail.element.remove();
            return false;
        }

        trail.element.style.opacity = 1 - (age / trailDuration);
        return true;
    });
}

function spawnObject() {
    spawnFruit();
}

function spawnFruit() {
    const character = getNextGlyphCharacter();
    const glyphMesh = new THREE.Mesh(glyphGeometry, getGlyphMaterial(character));

    const xRange = isMobileDevice() ? gameState.mobileSpawnRange : gameState.desktopSpawnRange;

    glyphMesh.position.x = (Math.random() * xRange) - (xRange / 2);
    glyphMesh.position.y = -10;
    glyphMesh.position.z = 0;

    const velocity = {
        x: (Math.random() - 0.5) * 1.5,
        y: 10 + Math.random() * 10,
        z: 0,
        rotationX: (Math.random() - 0.5) * 0.02,
        rotationY: (Math.random() - 0.5) * 0.02,
        rotationZ: (Math.random() - 0.5) * 0.08,
    };

    const fruitObject = {
        mesh: glyphMesh,
        velocity,
        sliced: false,
        type: 'glyph',
        character,
    };

    gameState.fruits.push(fruitObject);
    scene.add(glyphMesh);
}

function updateObjects(deltaTime) {
    gameState.fruits = gameState.fruits.filter((fruit) => {
        fruit.velocity.y -= 8.0 * deltaTime;

        fruit.mesh.position.x += fruit.velocity.x * deltaTime;
        fruit.mesh.position.y += fruit.velocity.y * deltaTime;
        fruit.mesh.position.z += fruit.velocity.z * deltaTime;
        fruit.mesh.rotation.x += fruit.velocity.rotationX;
        fruit.mesh.rotation.y += fruit.velocity.rotationY;
        fruit.mesh.rotation.z += fruit.velocity.rotationZ;

        if (fruit.mesh.position.y < -10) {
            scene.remove(fruit.mesh);
            return false;
        }

        return true;
    });
}

function updateParticles(deltaTime) {
    const now = Date.now();

    gameState.particles = gameState.particles.filter((particle) => {
        particle.velocity.y -= 9.8 * deltaTime;
        particle.mesh.position.x += particle.velocity.x * deltaTime;
        particle.mesh.position.y += particle.velocity.y * deltaTime;
        particle.mesh.position.z += particle.velocity.z * deltaTime;
        particle.mesh.rotation.x += particle.velocity.rotationX;
        particle.mesh.rotation.y += particle.velocity.rotationY;
        particle.mesh.rotation.z += particle.velocity.rotationZ;

        const age = now - particle.createTime;
        if (age > particle.lifetime) {
            scene.remove(particle.mesh);
            return false;
        }

        const opacity = 1 - (age / particle.lifetime);
        if (particle.mesh.material.opacity !== undefined) {
            particle.mesh.material.transparent = true;
            particle.mesh.material.opacity = opacity;
        }

        return true;
    });
}

function calculateHandSpeed() {
    return Math.sqrt(
        Math.pow(gameState.fingerTip.x - gameState.prevFingerTip.x, 2) +
        Math.pow(gameState.fingerTip.y - gameState.prevFingerTip.y, 2)
    );
}

function checkCollisions() {
    if (!gameState.handLandmarks) {
        return;
    }

    const fingerX = (gameState.fingerTip.x * 40) - 20;
    const fingerY = (0.5 - gameState.fingerTip.y) * 15;

    gameState.fruits.forEach((fruit) => {
        if (fruit.sliced) {
            return;
        }

        const dx = fruit.mesh.position.x - fingerX;
        const dy = fruit.mesh.position.y - fingerY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const moveSpeed = calculateHandSpeed();
        const minSliceSpeed = 0.04;
        const sliceDistance = 5;

        if (distance < sliceDistance && moveSpeed > minSliceSpeed) {
            sliceFruit(fruit);
        }
    });
}

function sliceFruit(fruit) {
    fruit.sliced = true;
    createFruitExplosion(fruit);
    gameState.score += 1;
    scoreElement.textContent = gameState.score;
    updateQuoteProgress(fruit.character);
    scene.remove(fruit.mesh);
}

function createFruitExplosion(fruit) {
    const particlePalette = [
        0x1b1818,
        0x45403d,
        0xd8a8b7,
        0xe6decd,
        0xdaa520,
    ];

    for (let index = 0; index < 12; index += 1) {
        const size = 0.25 + Math.random() * 0.38;
        const geometry = Math.random() > 0.45
            ? new THREE.SphereGeometry(size, 8, 8)
            : new THREE.CircleGeometry(size, 8);
        const color = particlePalette[Math.floor(Math.random() * particlePalette.length)];
        const material = new THREE.MeshLambertMaterial({ color, transparent: true });
        const particle = new THREE.Mesh(geometry, material);

        particle.position.copy(fruit.mesh.position);

        const speed = 8 + Math.random() * 8;
        const angle = Math.random() * Math.PI * 2;
        const height = -3 + Math.random() * 6;

        gameState.particles.push({
            mesh: particle,
            velocity: {
                x: Math.cos(angle) * speed,
                y: height,
                z: Math.sin(angle) * speed,
                rotationX: Math.random() * 0.2,
                rotationY: Math.random() * 0.2,
                rotationZ: Math.random() * 0.2,
            },
            createTime: Date.now(),
            lifetime: 800 + Math.random() * 400,
        });

        scene.add(particle);
    }
}

function clearSceneObjects() {
    gameState.fruits.forEach((fruit) => scene.remove(fruit.mesh));
    gameState.particles.forEach((particle) => scene.remove(particle.mesh));
    gameState.fruits = [];
    gameState.particles = [];
}

function clearBladeTrails() {
    gameState.bladeTrails.forEach((trail) => trail.element.remove());
    gameState.bladeTrails = [];
}

function clearVisualEffects() {
    clearBladeTrails();
    gameState.particles.forEach((particle) => scene.remove(particle.mesh));
    gameState.particles = [];
}

function updateTimer(timestamp) {
    const elapsedTime = (timestamp - gameState.roundStartTime) / 1000;
    gameState.timeRemaining = Math.max(0, gameState.defaultRoundDuration - elapsedTime);
    livesElement.textContent = gameState.timeRemaining.toFixed(1);
}

function gameLoop(timestamp) {
    if (!gameState.lastFrameTime) {
        gameState.lastFrameTime = timestamp;
    }

    const deltaTime = (timestamp - gameState.lastFrameTime) / 1000;
    gameState.lastFrameTime = timestamp;

    if (!gameState.isGameActive) {
        return;
    }

    updateTimer(timestamp);

    if (gameState.timeRemaining <= 0) {
        renderer.render(scene, camera);
        endGame();
        return;
    }

    if (timestamp - gameState.lastSpawnTime > gameState.spawnInterval) {
        spawnObject();
        gameState.lastSpawnTime = timestamp;
        gameState.spawnInterval = Math.max(380, gameState.spawnInterval - 40);
    }

    updateObjects(deltaTime);
    updateParticles(deltaTime);
    checkCollisions();
    updateBladeTrails();
    renderer.render(scene, camera);
    gameState.frameCount += 1;
    requestAnimationFrame(gameLoop);
}

function startGame() {
    clearSceneObjects();
    clearBladeTrails();
    handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);

    selectRoundQuote();
    gameState.score = 0;
    gameState.timeRemaining = gameState.defaultRoundDuration;
    gameState.lastSpawnTime = 0;
    gameState.spawnInterval = gameState.defaultSpawnInterval;
    gameState.lastFrameTime = 0;
    gameState.roundStartTime = performance.now();
    gameState.frameCount = 0;
    gameState.handLandmarks = null;
    gameState.revealedGlyphCounts = {};

    scoreElement.textContent = '0';
    livesElement.textContent = gameState.timeRemaining.toFixed(1);
    updateQuoteProgress();

    startScreen.style.display = 'none';
    gameOverScreen.style.display = 'none';
    loadingScreen.style.display = 'none';

    gameState.isGameActive = true;
    requestAnimationFrame(gameLoop);
}

function endGame() {
    gameState.isGameActive = false;
    finalScoreElement.textContent = gameState.score;
    if (finalQuoteElement) {
        finalQuoteElement.textContent = gameState.activeQuote;
    }
    gameOverScreen.style.display = 'flex';
}

function onWindowResize() {
    const renderWidth = getRenderWidth();
    camera.aspect = renderWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(renderWidth, window.innerHeight);
    handCanvas.width = renderWidth;
    handCanvas.height = window.innerHeight;
}

function toggleDebugOverlay() {
    gameState.debugVisible = !gameState.debugVisible;
    handCanvas.style.opacity = gameState.debugVisible ? '1' : '0';
}

async function enterFullscreen() {
    if (document.fullscreenElement) {
        return;
    }

    if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
    }
}

function handleKeyboard(event) {
    const key = event.key.toLowerCase();

    if (key === 'd') {
        toggleDebugOverlay();
    } else if (key === 'c') {
        clearVisualEffects();
    } else if (key === 'r') {
        startGame();
    } else if (key === 'f') {
        enterFullscreen().catch((error) => {
            console.error('Fullscreen request failed:', error);
        });
    }
}

function showFatalMessage(message) {
    const heading = loadingScreen.querySelector('h2');
    const paragraph = loadingScreen.querySelector('p');

    if (heading) {
        heading.textContent = '入境失败';
    }

    if (paragraph) {
        paragraph.textContent = message;
    }

    loadingScreen.style.display = 'flex';
}

async function init() {
    startButton.addEventListener('click', startGame);
    restartButton.addEventListener('click', startGame);
    window.addEventListener('resize', onWindowResize);
    window.addEventListener('keydown', handleKeyboard);

    onWindowResize();
    selectRoundQuote();
    livesElement.textContent = gameState.defaultRoundDuration.toFixed(1);
    scoreElement.textContent = '0';

    if (isMobileDevice() && window.innerWidth < 500) {
        gameState.mobileSpawnRange = 11;
    }

    try {
        await setupHandTracking();
        loadingScreen.style.display = 'none';
    } catch (error) {
        console.error(error);
        showFatalMessage('摄像头或手部识别初始化失败，请检查权限、网络与浏览器环境。');
    }
}

init();
