import "./styles.css";

type Phase = "title" | "playing" | "settling" | "clearing" | "paused" | "gameover";
type PieceType = "I" | "O" | "T" | "S" | "Z" | "J" | "L";
type GameMode = "solo" | "ai" | "team";

interface Piece {
  type: PieceType;
  color: number;
  x: number;
  y: number;
  shape: Cell[];
}

interface Cell {
  x: number;
  y: number;
}

interface ColorTheme {
  base: string;
  grain: string[];
  glow: string;
}

interface AiCharacter {
  id: string;
  name: string;
  trait: string;
  attackEvery: number;
  attackRows: number;
  scoreRate: number;
  avatar: string;
}

interface TeamAiState {
  sand: Uint8Array;
  current: Piece | null;
  dropTimer: number;
  pieceIndex: number;
  scanDirection: number;
  sandTimer: number;
  stableTicks: number;
  targetX: number;
  targetShape: Cell[];
  controlTimer: number;
  thinkTimer: number;
  hardDropping: boolean;
  score: number;
}

const COLS = 10;
const ROWS = 20;
const SUB = 6;
const SAND_W = COLS * SUB;
const SAND_H = ROWS * SUB;
const PIXEL = 6;
const WORLD_W = SAND_W * PIXEL;
const WORLD_H = SAND_H * PIXEL;
const CELL_SIZE = SUB * PIXEL;
const LOCK_DELAY = 400;
const CLEAR_DURATION = 450;
const AI_CONTROL_INTERVAL = 180;
const AI_THINK_DELAY = 650;
const AI_HARD_DROP_INTERVAL = 140;
const AI_HARD_DROP_STEP = 1;
const TAU = Math.PI * 2;

const themes: ColorTheme[] = [
  { base: "#f36f67", grain: ["#f36f67", "#ed625f", "#fb8277"], glow: "#ffd3a7" },
  { base: "#45c7e8", grain: ["#45c7e8", "#36b7dc", "#6fdded"], glow: "#c7f8ff" },
  { base: "#f2c95c", grain: ["#f2c95c", "#e3b64b", "#ffe38a"], glow: "#fff1b8" },
];

const pieceDefs: Record<PieceType, Cell[]> = {
  I: [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }],
  O: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
  T: [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
  S: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
  Z: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
  J: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
  L: [{ x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
};

const pieceOrder: PieceType[] = ["I", "O", "T", "S", "Z", "J", "L"];
const aiCharacters: Record<string, AiCharacter> = {
  moka: { id: "moka", name: "모카", trait: "균형형", attackEvery: 12000, attackRows: 1, scoreRate: 21, avatar: "M" },
  tobi: { id: "tobi", name: "토비", trait: "공격형", attackEvery: 8500, attackRows: 1, scoreRate: 28, avatar: "T" },
  luna: { id: "luna", name: "루나", trait: "방어형", attackEvery: 15500, attackRows: 2, scoreRate: 18, avatar: "L" },
};
const canvasElement = document.querySelector("#game-canvas");
const previewCanvasElement = document.querySelector("#preview-canvas");
const opponentCanvasElement = document.querySelector("#opponent-canvas");
const teammateCanvasElement = document.querySelector("#teammate-canvas");
const teamOpponentOneCanvasElement = document.querySelector("#team-opponent-one-canvas");
const teamOpponentTwoCanvasElement = document.querySelector("#team-opponent-two-canvas");
if (!(canvasElement instanceof HTMLCanvasElement) || !(previewCanvasElement instanceof HTMLCanvasElement) || !(opponentCanvasElement instanceof HTMLCanvasElement) || !(teammateCanvasElement instanceof HTMLCanvasElement) || !(teamOpponentOneCanvasElement instanceof HTMLCanvasElement) || !(teamOpponentTwoCanvasElement instanceof HTMLCanvasElement)) {
  throw new Error("Canvas is not available");
}
const canvas = canvasElement;
const previewCanvas = previewCanvasElement;
const opponentCanvas = opponentCanvasElement;
const teammateCanvas = teammateCanvasElement;
const teamOpponentOneCanvas = teamOpponentOneCanvasElement;
const teamOpponentTwoCanvas = teamOpponentTwoCanvasElement;
const ctx = canvas.getContext("2d")!;
const previewCtx = previewCanvas.getContext("2d")!;
const opponentCtx = opponentCanvas.getContext("2d")!;
const teammateCtx = teammateCanvas.getContext("2d")!;
const teamOpponentOneCtx = teamOpponentOneCanvas.getContext("2d")!;
const teamOpponentTwoCtx = teamOpponentTwoCanvas.getContext("2d")!;

const overlay = document.querySelector<HTMLDivElement>("#overlay")!;
const overlayTitle = document.querySelector<HTMLHeadingElement>("#overlay-title")!;
const overlayCopy = document.querySelector<HTMLParagraphElement>("#overlay-copy")!;
const startButton = document.querySelector<HTMLButtonElement>("#start-button")!;
const multiplayerButton = document.querySelector<HTMLButtonElement>("#multiplayer-button")!;
const shareLinkButton = document.querySelector<HTMLButtonElement>("#share-link-button")!;
const roomModal = document.querySelector<HTMLDivElement>("#room-modal")!;
const closeRoomButton = document.querySelector<HTMLButtonElement>("#close-room")!;
const createRoomButton = document.querySelector<HTMLButtonElement>("#create-room")!;
const roomCreateView = document.querySelector<HTMLDivElement>("#room-create-view")!;
const roomWaitingView = document.querySelector<HTMLDivElement>("#room-waiting-view")!;
const roomDescription = document.querySelector<HTMLParagraphElement>("#room-description")!;
const roomCodeLabel = document.querySelector<HTMLElement>("#room-code")!;
const roomPrivacyLabel = document.querySelector<HTMLElement>("#room-privacy-label")!;
const roomLinkInput = document.querySelector<HTMLInputElement>("#room-link")!;
const copyRoomLinkButton = document.querySelector<HTMLButtonElement>("#copy-room-link")!;
const startAiButton = document.querySelector<HTMLButtonElement>("#start-ai-button")!;
const waitPlayerButton = document.querySelector<HTMLButtonElement>("#wait-player-button")!;
const versusModeOption = document.querySelector<HTMLButtonElement>("#versus-mode-option")!;
const teamModeOption = document.querySelector<HTMLButtonElement>("#team-mode-option")!;
const roomToast = document.querySelector<HTMLParagraphElement>("#room-toast")!;
const waitingStatus = document.querySelector<HTMLParagraphElement>("#waiting-status")!;
const waitingModeDescription = document.querySelector<HTMLParagraphElement>("#waiting-mode-description")!;
const teamRoster = document.querySelector<HTMLDivElement>("#team-roster")!;
const privacyOptions = [...document.querySelectorAll<HTMLInputElement>('input[name="room-privacy"]')];
const phaseLabel = document.querySelector<HTMLSpanElement>("#phase-label")!;
const scoreLabel = document.querySelector<HTMLElement>("#score")!;
const clearsLabel = document.querySelector<HTMLElement>("#clears")!;
const levelLabel = document.querySelector<HTMLElement>("#level")!;
const comboLabel = document.querySelector<HTMLElement>("#combo")!;
const bestScoreLabel = document.querySelector<HTMLElement>("#best-score")!;
const aiCard = document.querySelector<HTMLDivElement>("#ai-card")!;
const teamCard = document.querySelector<HTMLDivElement>("#team-card")!;
const aiAvatar = document.querySelector<HTMLElement>("#ai-avatar")!;
const aiNameLabel = document.querySelector<HTMLElement>("#ai-name")!;
const aiTraitLabel = document.querySelector<HTMLElement>("#ai-trait")!;
const aiScoreLabel = document.querySelector<HTMLElement>("#ai-score")!;
const aiMeterBar = document.querySelector<HTMLElement>("#ai-meter-bar")!;
const aiStatusLabel = document.querySelector<HTMLElement>("#ai-status")!;
const teamScoreLabel = document.querySelector<HTMLElement>("#team-score")!;
const enemyTeamScoreLabel = document.querySelector<HTMLElement>("#enemy-team-score")!;
const teamStatusLabel = document.querySelector<HTMLElement>("#team-status")!;
const musicToggle = document.querySelector<HTMLButtonElement>("#music-toggle")!;
const musicLabel = document.querySelector<HTMLElement>("#music-label")!;

const sand = new Uint8Array(SAND_W * SAND_H);
const opponentSand = new Uint8Array(SAND_W * SAND_H);
const jitterX = new Float32Array(SAND_W * SAND_H);
const jitterY = new Float32Array(SAND_W * SAND_H);
for (let i = 0; i < sand.length; i += 1) {
  const a = Math.sin(i * 12.9898) * 43758.5453;
  const b = Math.sin((i + 71) * 78.233) * 12741.413;
  jitterX[i] = (a - Math.floor(a) - 0.5) * 0.44;
  jitterY[i] = (b - Math.floor(b) - 0.5) * 0.32;
}

let phase: Phase = "title";
let current: Piece | null = null;
let nextType: PieceType | null = null;
let bag: PieceType[] = [];
let score = 0;
let clears = 0;
let level = 1;
let chain = 0;
let bestScore = Number.parseInt(localStorage.getItem("sandfall-best") ?? "0", 10) || 0;
let dropTimer = 0;
let lockTimer = 0;
let stableTicks = 0;
let clearTimer = 0;
let clearCells: number[] = [];
let scanDirection = 1;
let lastTime = performance.now();
let rngState = 0x240809;
let currentRoomLink = localStorage.getItem("sandfall-room-link") ?? "";
let gameMode: GameMode = "solo";
let roomMatchMode: "versus" | "team" = "versus";
let activeAi: AiCharacter | null = null;
let aiTimer = 0;
let aiScore = 0;
let teamAttackTimer = 0;
let teamScore = 0;
let enemyTeamScore = 0;
let opponentCurrent: Piece | null = null;
let opponentDropTimer = 0;
let opponentPieceIndex = 0;
let opponentScanDirection = 1;
let opponentSandTimer = 0;
let opponentStableTicks = 0;
let opponentTargetX = 3;
let opponentTargetShape: Cell[] = [];
let opponentControlTimer = 0;
let opponentThinkTimer = 0;
let opponentHardDropping = false;
function createTeamAiState(): TeamAiState {
  return {
    sand: new Uint8Array(SAND_W * SAND_H),
    current: null,
    dropTimer: 0,
    pieceIndex: 0,
    scanDirection: 1,
    sandTimer: 0,
    stableTicks: 0,
    targetX: 3,
    targetShape: [],
    controlTimer: 0,
    thinkTimer: 0,
    hardDropping: false,
    score: 0,
  };
}

const teammateState = createTeamAiState();
const secondOpponentState = createTeamAiState();
const musicMelody = [440, 523.25, 587.33, 659.25, 587.33, 523.25, 493.88, 523.25];
const musicBass = [110, 146.83, 130.81, 98];
const MUSIC_STEP_MS = 280;
let musicEnabled = localStorage.getItem("sandfall-music") !== "off";
let musicContext: AudioContext | null = null;
let musicMaster: GainNode | null = null;
let musicTimer: number | null = null;
let musicStep = 0;

bestScoreLabel.textContent = `BEST ${bestScore.toLocaleString()}`;

function updateMusicButton(): void {
  musicToggle.classList.toggle("is-muted", !musicEnabled);
  musicToggle.setAttribute("aria-pressed", String(musicEnabled));
  musicToggle.setAttribute("aria-label", musicEnabled ? "BGM 끄기" : "BGM 켜기");
  musicLabel.textContent = musicEnabled ? "BGM 켜짐" : "BGM 꺼짐";
}

function setupMusic(): void {
  if (musicContext) return;
  const AudioContextClass = window.AudioContext;
  if (!AudioContextClass) return;
  musicContext = new AudioContextClass();
  musicMaster = musicContext.createGain();
  musicMaster.gain.value = 0.0001;
  musicMaster.connect(musicContext.destination);
}

function playMusicTone(frequency: number, duration: number, volume: number, type: OscillatorType): void {
  if (!musicContext || !musicMaster) return;
  const now = musicContext.currentTime;
  const oscillator = musicContext.createOscillator();
  const envelope = musicContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  envelope.gain.setValueAtTime(0.0001, now);
  envelope.gain.exponentialRampToValueAtTime(volume, now + 0.025);
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(envelope);
  envelope.connect(musicMaster);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.04);
}

function playMusicStep(): void {
  if (!musicEnabled || !musicContext || !musicMaster) return;
  playMusicTone(musicMelody[musicStep], 0.23, 0.045, "triangle");
  if (musicStep % 4 === 0) {
    playMusicTone(musicBass[Math.floor(musicStep / 4) % musicBass.length], 0.5, 0.032, "sine");
  }
  musicStep = (musicStep + 1) % musicMelody.length;
}

function startMusic(): void {
  if (!musicEnabled) return;
  setupMusic();
  if (!musicContext || !musicMaster) return;
  musicMaster.gain.setTargetAtTime(0.1, musicContext.currentTime, 0.05);
  void musicContext.resume().catch(() => undefined);
  if (musicTimer !== null) return;
  musicStep = 0;
  playMusicStep();
  musicTimer = window.setInterval(playMusicStep, MUSIC_STEP_MS);
}

function stopMusic(): void {
  if (musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
  if (musicContext && musicMaster) musicMaster.gain.setTargetAtTime(0.0001, musicContext.currentTime, 0.05);
}

function toggleMusic(): void {
  musicEnabled = !musicEnabled;
  localStorage.setItem("sandfall-music", musicEnabled ? "on" : "off");
  if (musicEnabled) startMusic();
  else stopMusic();
  updateMusicButton();
}

updateMusicButton();

function roomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const values = new Uint32Array(6);
  if (window.crypto?.getRandomValues) window.crypto.getRandomValues(values);
  for (let i = 0; i < values.length; i += 1) code += alphabet[values[i] % alphabet.length];
  return code;
}

function secretCode(): string {
  return roomCode() + roomCode().slice(0, 2);
}

async function copyInviteLink(): Promise<void> {
  if (!currentRoomLink) return;
  try {
    await navigator.clipboard.writeText(currentRoomLink);
  } catch {
    roomLinkInput.focus();
    roomLinkInput.select();
    document.execCommand("copy");
  }
  roomToast.textContent = "주소가 복사됐어요! 같이 할 친구에게 주소를 전달해보세요!";
}

function updateRoomMatchMode(): void {
  const isTeam = roomMatchMode === "team";
  versusModeOption.classList.toggle("is-selected", !isTeam);
  teamModeOption.classList.toggle("is-selected", isTeam);
  versusModeOption.setAttribute("aria-selected", String(!isTeam));
  teamModeOption.setAttribute("aria-selected", String(isTeam));
  teamRoster.hidden = !isTeam;
  roomDescription.textContent = isTeam
    ? "4명이 한 방에 모여 팀을 나눈 뒤 대결합니다."
    : "공개 방 또는 비공개 방을 만든 뒤 대기방으로 들어갑니다.";
  waitingModeDescription.textContent = isTeam
    ? "방장님, AI 3명과 바로 시작할지 팀원을 기다릴지 선택하세요."
    : "방장님, AI와 바로 시작할지 다른 참가자를 기다릴지 선택하세요.";
  startAiButton.textContent = isTeam ? "AI 3명과 팀전 시작" : "AI와 시작";
  waitingStatus.textContent = isTeam ? "팀원을 기다리는 중이에요." : "참가자를 기다리는 중이에요.";
}

function openRoomModal(): void {
  roomModal.classList.add("is-visible");
  roomModal.setAttribute("aria-hidden", "false");
  roomCreateView.hidden = false;
  roomWaitingView.hidden = true;
  roomMatchMode = "versus";
  updateRoomMatchMode();
  createRoomButton.hidden = false;
  createRoomButton.textContent = "방 만들기";
  privacyOptions.forEach((input) => input.closest(".privacy-option")?.classList.toggle("is-selected", input.checked));
}

function closeRoomModal(): void {
  roomModal.classList.remove("is-visible");
  roomModal.setAttribute("aria-hidden", "true");
}

function openShareLink(): void {
  openRoomModal();
  if (!currentRoomLink) {
    roomDescription.textContent = "먼저 공개 방 또는 비공개 방을 만들면 여기서 초대 주소를 공유할 수 있어요.";
    return;
  }
  showWaitingRoom();
}

function showWaitingRoom(): void {
  const link = new URL(currentRoomLink);
  roomMatchMode = link.searchParams.get("mode") === "team" ? "team" : "versus";
  updateRoomMatchMode();
  roomCreateView.hidden = true;
  roomWaitingView.hidden = false;
  roomCodeLabel.textContent = link.searchParams.get("room") ?? "------";
  roomPrivacyLabel.textContent = link.searchParams.get("privacy") === "private" ? "비공개 방" : "공개 방";
  roomLinkInput.value = currentRoomLink;
  waitingStatus.textContent = "참가자를 기다리는 중이에요.";
  waitPlayerButton.disabled = false;
  waitPlayerButton.textContent = "참가자 기다리기";
  startAiButton.disabled = false;
  void copyInviteLink();
}

function startAiGame(): void {
  activeAi = roomMatchMode === "team" ? null : aiCharacters.moka;
  closeRoomModal();
  startGame(roomMatchMode === "team" ? "team" : "ai");
}

function createRoom(): void {
  const code = roomCode();
  const privacy = privacyOptions.find((input) => input.checked)?.value ?? "public";
  const params = new URLSearchParams({ room: code, privacy, mode: roomMatchMode });
  if (privacy === "private") params.set("invite", secretCode());
  currentRoomLink = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
  localStorage.setItem("sandfall-room-link", currentRoomLink);
  showWaitingRoom();
}

function random(): number {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 0x100000000;
}

function refillBag(): void {
  bag = [...pieceOrder];
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
}

function takeType(): PieceType {
  if (bag.length === 0) refillBag();
  return bag.pop()!;
}

function copyShape(shape: Cell[]): Cell[] {
  return shape.map((cell) => ({ ...cell }));
}

function makePiece(type: PieceType): Piece {
  return { type, color: (pieceOrder.indexOf(type) % themes.length) + 1, x: 3, y: 0, shape: copyShape(pieceDefs[type]) };
}

function rotateShape(shape: Cell[], clockwise: boolean): Cell[] {
  const maxX = Math.max(...shape.map((cell) => cell.x));
  const maxY = Math.max(...shape.map((cell) => cell.y));
  const size = Math.max(maxX, maxY) + 1;
  const rotated = shape.map((cell) => clockwise
    ? { x: size - 1 - cell.y, y: cell.x }
    : { x: cell.y, y: size - 1 - cell.x });
  const minX = Math.min(...rotated.map((cell) => cell.x));
  const minY = Math.min(...rotated.map((cell) => cell.y));
  return rotated.map((cell) => ({ x: cell.x - minX, y: cell.y - minY }));
}

function logicalOccupiedIn(field: Uint8Array, x: number, y: number): boolean {
  if (y < 0) return false;
  if (x < 0 || x >= COLS || y >= ROWS) return true;
  const startX = x * SUB;
  const startY = y * SUB;
  for (let sy = 0; sy < SUB; sy += 1) {
    for (let sx = 0; sx < SUB; sx += 1) {
      if (field[(startY + sy) * SAND_W + startX + sx] !== 0) return true;
    }
  }
  return false;
}

function logicalOccupied(x: number, y: number): boolean {
  return logicalOccupiedIn(sand, x, y);
}

function canPlaceIn(field: Uint8Array, piece: Piece, x = piece.x, y = piece.y, shape = piece.shape): boolean {
  return shape.every((cell) => {
    const gx = x + cell.x;
    const gy = y + cell.y;
    if (gx < 0 || gx >= COLS || gy >= ROWS) return false;
    return gy < 0 || !logicalOccupiedIn(field, gx, gy);
  });
}

function canPlace(piece: Piece, x = piece.x, y = piece.y, shape = piece.shape): boolean {
  return canPlaceIn(sand, piece, x, y, shape);
}

function isGrounded(piece: Piece): boolean {
  return !canPlace(piece, piece.x, piece.y + 1);
}

function setDpi(): void {
  const ratio = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  canvas.width = WORLD_W * ratio;
  canvas.height = WORLD_H * ratio;
  canvas.style.aspectRatio = `${WORLD_W} / ${WORLD_H}`;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function roundedPath(target: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  const r = Math.min(radius, width / 2, height / 2);
  target.beginPath();
  target.moveTo(x + r, y);
  target.arcTo(x + width, y, x + width, y + height, r);
  target.arcTo(x + width, y + height, x, y + height, r);
  target.arcTo(x, y + height, x, y, r);
  target.arcTo(x, y, x + width, y, r);
  target.closePath();
}

function drawPiece(target: CanvasRenderingContext2D, piece: Piece, alpha = 1, ghost = false): void {
  const theme = themes[piece.color - 1];
  target.save();
  target.globalAlpha = alpha;
  piece.shape.forEach((cell) => {
    const x = (piece.x + cell.x) * CELL_SIZE;
    const y = (piece.y + cell.y) * CELL_SIZE;
    if (y + CELL_SIZE < 0 || y > WORLD_H) return;
    roundedPath(target, x + 2, y + 2, CELL_SIZE - 4, CELL_SIZE - 4, 10);
    if (ghost) {
      target.strokeStyle = theme.base;
      target.lineWidth = 2;
      target.stroke();
      return;
    }
    const gradient = target.createLinearGradient(x, y, x + CELL_SIZE, y + CELL_SIZE);
    gradient.addColorStop(0, theme.grain[2]);
    gradient.addColorStop(0.55, theme.base);
    gradient.addColorStop(1, theme.grain[1]);
    target.fillStyle = gradient;
    target.fill();
    target.fillStyle = "rgba(255,255,255,.16)";
    roundedPath(target, x + 6, y + 5, CELL_SIZE - 15, 6, 3);
    target.fill();
  });
  target.restore();
}

function drawPreview(): void {
  previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
  previewCtx.fillStyle = "rgba(7, 13, 24, 0.68)";
  previewCtx.fillRect(0, 0, previewCanvas.width, previewCanvas.height);
  if (!nextType) return;
  const piece = makePiece(nextType);
  const unit = 22;
  const minX = Math.min(...piece.shape.map((cell) => cell.x));
  const maxX = Math.max(...piece.shape.map((cell) => cell.x));
  const minY = Math.min(...piece.shape.map((cell) => cell.y));
  const maxY = Math.max(...piece.shape.map((cell) => cell.y));
  const offsetX = (previewCanvas.width - (maxX - minX + 1) * unit) / 2;
  const offsetY = (previewCanvas.height - (maxY - minY + 1) * unit) / 2;
  const theme = themes[piece.color - 1];
  piece.shape.forEach((cell) => {
    const x = offsetX + (cell.x - minX) * unit;
    const y = offsetY + (cell.y - minY) * unit;
    roundedPath(previewCtx, x + 2, y + 2, unit - 4, unit - 4, 6);
    previewCtx.fillStyle = theme.base;
    previewCtx.fill();
  });
}

function drawSand(): void {
  for (let y = 0; y < SAND_H; y += 1) {
    for (let x = 0; x < SAND_W; x += 1) {
      const index = y * SAND_W + x;
      const color = sand[index];
      if (color === 0) continue;
      const theme = themes[color - 1];
      const drawX = (x + 0.5 + jitterX[index]) * PIXEL;
      const drawY = (y + 0.5 + jitterY[index]) * PIXEL;
      const radius = PIXEL * 0.56;
      ctx.beginPath();
      ctx.fillStyle = theme.grain[index % 3];
      ctx.arc(drawX, drawY, radius, 0, TAU);
      ctx.fill();
      if (clearCells.includes(index)) {
        ctx.beginPath();
        ctx.fillStyle = theme.glow;
        ctx.globalAlpha = 0.72 + Math.sin(clearTimer / 60) * 0.2;
        ctx.arc(drawX, drawY, radius + 1.2, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }
}

function drawScene(): void {
  ctx.clearRect(0, 0, WORLD_W, WORLD_H);
  const background = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  background.addColorStop(0, "#0b1322");
  background.addColorStop(1, "#08101b");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  ctx.fillStyle = "rgba(86, 123, 166, 0.06)";
  ctx.fillRect(0, 0, WORLD_W, CELL_SIZE * 2);
  ctx.strokeStyle = "rgba(245, 200, 75, 0.19)";
  ctx.lineWidth = 1;
  ctx.setLineDash([7, 8]);
  ctx.beginPath();
  ctx.moveTo(0, CELL_SIZE * 2);
  ctx.lineTo(WORLD_W, CELL_SIZE * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  drawSand();

  if (current && phase === "playing") {
    const ghost = { ...current, shape: copyShape(current.shape) };
    while (canPlace(ghost, ghost.x, ghost.y + 1)) ghost.y += 1;
    drawPiece(ctx, ghost, 0.35, true);
    drawPiece(ctx, current);
  }
}

function stepSandField(field: Uint8Array, leftToRight: boolean): boolean {
  let moved = false;
  for (let y = SAND_H - 2; y >= 0; y -= 1) {
    const start = leftToRight ? 0 : SAND_W - 1;
    const end = leftToRight ? SAND_W : -1;
    const delta = leftToRight ? 1 : -1;
    for (let x = start; x !== end; x += delta) {
      const index = y * SAND_W + x;
      if (field[index] === 0) continue;
      const below = index + SAND_W;
      if (field[below] === 0) {
        field[below] = field[index];
        field[index] = 0;
        moved = true;
        continue;
      }
      const firstX = leftToRight ? x - 1 : x + 1;
      const secondX = leftToRight ? x + 1 : x - 1;
      if (firstX >= 0 && firstX < SAND_W && field[below + (firstX - x)] === 0) {
        field[below + (firstX - x)] = field[index];
        field[index] = 0;
        moved = true;
        continue;
      }
      if (secondX >= 0 && secondX < SAND_W && field[below + (secondX - x)] === 0) {
        field[below + (secondX - x)] = field[index];
        field[index] = 0;
        moved = true;
      }
    }
  }
  return moved;
}

function stepSand(): boolean {
  const leftToRight = scanDirection > 0;
  scanDirection *= -1;
  return stepSandField(sand, leftToRight);
}

function findClearCellsIn(field: Uint8Array): number[] {
  const visited = new Uint8Array(field.length);
  const result: number[] = [];
  const queue = new Int32Array(field.length);
  for (let start = 0; start < field.length; start += 1) {
    if (field[start] === 0 || visited[start] === 1) continue;
    const color = field[start];
    let head = 0;
    let tail = 0;
    let touchesLeft = false;
    let touchesRight = false;
    const component: number[] = [];
    queue[tail++] = start;
    visited[start] = 1;
    while (head < tail) {
      const index = queue[head++];
      component.push(index);
      const x = index % SAND_W;
      const y = Math.floor(index / SAND_W);
      if (x === 0) touchesLeft = true;
      if (x === SAND_W - 1) touchesRight = true;
      const neighbors = [index - 1, index + 1, index - SAND_W, index + SAND_W];
      for (const neighbor of neighbors) {
        if (neighbor < 0 || neighbor >= field.length || visited[neighbor] === 1) continue;
        if (Math.abs((neighbor % SAND_W) - x) + Math.abs(Math.floor(neighbor / SAND_W) - y) !== 1) continue;
        if (field[neighbor] !== color) continue;
        visited[neighbor] = 1;
        queue[tail++] = neighbor;
      }
    }
    if (touchesLeft && touchesRight) result.push(...component);
  }
  return result;
}

function findClearCells(): number[] {
  return findClearCellsIn(sand);
}

function addInterferenceRowsToField(field: Uint8Array, rows: number, color: number): boolean {
  const rowCount = Math.min(2, Math.max(1, rows)) * SUB;
  const overflow = field.slice(0, rowCount * SAND_W).some((value) => value !== 0);
  for (let y = 0; y < SAND_H - rowCount; y += 1) {
    for (let x = 0; x < SAND_W; x += 1) field[y * SAND_W + x] = field[(y + rowCount) * SAND_W + x];
  }
  const gapStart = Math.floor(random() * SAND_W);
  for (let y = SAND_H - rowCount; y < SAND_H; y += 1) {
    const gap = (gapStart + Math.floor((y - (SAND_H - rowCount)) / SUB) * 9) % SAND_W;
    for (let x = 0; x < SAND_W; x += 1) field[y * SAND_W + x] = x === gap ? 0 : color;
  }
  return overflow;
}

function removeClearCells(): void {
  const multiplier = Math.min(4, 1 + Math.max(0, chain - 1) * 0.5);
  const attackRows = clearCells.length >= SAND_W ? 2 : 1;
  score += Math.round(clearCells.length * 10 * multiplier);
  clears += 1;
  clearCells.forEach((index) => { sand[index] = 0; });
  if (gameMode === "ai") {
    addInterferenceRowsToField(opponentSand, attackRows, 1);
    aiStatusLabel.textContent = "내 연결로 방해 모래를 보냈어요!";
  } else if (gameMode === "team") {
    addInterferenceRowsToField(opponentSand, attackRows, 1);
    addInterferenceRowsToField(secondOpponentState.sand, attackRows, 1);
    teamStatusLabel.textContent = "팀 공격! 상대 팀에 방해 모래를 보냈어요!";
  }
  clearCells = [];
  updateStats();
  phase = "settling";
  stableTicks = 0;
}

function fillPieceIn(field: Uint8Array, piece: Piece): boolean {
  let overflow = false;
  piece.shape.forEach((cell) => {
    const gx = piece.x + cell.x;
    const gy = piece.y + cell.y;
    if (gy < 0) {
      overflow = true;
      return;
    }
    for (let sy = 0; sy < SUB; sy += 1) {
      for (let sx = 0; sx < SUB; sx += 1) {
        const x = gx * SUB + sx;
        const y = gy * SUB + sy;
        if (x >= 0 && x < SAND_W && y >= 0 && y < SAND_H) field[y * SAND_W + x] = piece.color;
      }
    }
  });
  return overflow;
}

function fillPiece(piece: Piece): boolean {
  return fillPieceIn(sand, piece);
}

function createTestBridge(): void {
  if (phase !== "playing" && phase !== "settling") return;
  const testColor = 1;
  const row = SAND_H - 1;
  for (let x = 0; x < SAND_W; x += 1) sand[row * SAND_W + x] = testColor;
  current = null;
  clearCells = [];
  stableTicks = 0;
  phase = "settling";
  phaseLabel.textContent = "CLEAR TEST";
}

function updateAiPanel(): void {
  if (gameMode !== "ai" || !activeAi) {
    aiCard.hidden = true;
    return;
  }
  teamCard.hidden = true;
  aiCard.hidden = false;
  aiAvatar.textContent = activeAi.avatar;
  aiNameLabel.textContent = activeAi.name;
  aiTraitLabel.textContent = activeAi.trait;
  aiScoreLabel.textContent = Math.floor(aiScore).toLocaleString();
  aiMeterBar.style.width = `${Math.min(100, (aiScore % 1000) / 10)}%`;
}

function updateTeamPanel(): void {
  if (gameMode !== "team") {
    teamCard.hidden = true;
    return;
  }
  aiCard.hidden = true;
  teamCard.hidden = false;
  teamScore = score + teammateState.score;
  enemyTeamScore = aiScore + secondOpponentState.score;
  teamScoreLabel.textContent = Math.floor(teamScore).toLocaleString();
  enemyTeamScoreLabel.textContent = Math.floor(enemyTeamScore).toLocaleString();
}

function addInterferenceRows(rows: number, color: number): void {
  const overflow = addInterferenceRowsToField(sand, rows, color);
  stableTicks = 0;
  if (overflow || (current && !canPlace(current))) gameOver();
}

function updateAi(dt: number): void {
  if (gameMode !== "ai" || !activeAi) return;
  aiScore = Math.min(9999, aiScore + (activeAi.scoreRate * dt) / 1000);
  aiTimer += dt;
  if (aiTimer >= activeAi.attackEvery) {
    aiTimer = 0;
    addInterferenceRows(activeAi.attackRows, 2);
    aiStatusLabel.textContent = "방해 모래를 보냈어요!";
    window.setTimeout(() => {
      if (gameMode === "ai" && phase !== "gameover") aiStatusLabel.textContent = "다음 공격 준비 중";
    }, 1800);
  }
  updateAiPanel();
}

function updateTeamMatch(dt: number): void {
  if (gameMode !== "team") return;
  updateTeamAi(teammateState, dt);
  updateTeamAi(secondOpponentState, dt);
  teamAttackTimer += dt;
  if (teamAttackTimer >= 9800) {
    teamAttackTimer = 0;
    addInterferenceRows(1, 2);
    teamStatusLabel.textContent = "상대 팀이 방해 모래를 보냈어요!";
    window.setTimeout(() => {
      if (gameMode === "team" && phase !== "gameover") teamStatusLabel.textContent = "팀원과 함께 연결을 만들어보세요";
    }, 1800);
  }
  updateTeamPanel();
}

function settleOpponentField(field: Uint8Array): void {
  let direction = 1;
  for (let i = 0; i < 48; i += 1) {
    const moved = stepSandField(field, direction > 0);
    direction *= -1;
    if (!moved) break;
  }
}

function evaluateOpponentField(field: Uint8Array): number {
  let aggregateHeight = 0;
  let holes = 0;
  let maxHeight = 0;
  let bumpiness = 0;
  const heights: number[] = [];
  for (let x = 0; x < SAND_W; x += 1) {
    let top = SAND_H;
    for (let y = 0; y < SAND_H; y += 1) {
      if (field[y * SAND_W + x] !== 0) {
        top = y;
        break;
      }
    }
    const height = top === SAND_H ? 0 : SAND_H - top;
    heights.push(height);
    aggregateHeight += height;
    maxHeight = Math.max(maxHeight, height);
    if (top < SAND_H) {
      for (let y = top; y < SAND_H; y += 1) if (field[y * SAND_W + x] === 0) holes += 1;
    }
  }
  for (let x = 1; x < heights.length; x += 1) bumpiness += Math.abs(heights[x] - heights[x - 1]);
  return aggregateHeight * 0.34 + holes * 4.8 + maxHeight * 1.4 + bumpiness * 0.55;
}

function chooseAiPlacement(field: Uint8Array, piece: Piece): { x: number; shape: Cell[] } {
  let shape = copyShape(piece.shape);
  let bestScore = Number.POSITIVE_INFINITY;
  let bestX = piece.x;
  let bestShape = shape;
  const testedShapes: Cell[][] = [];
  for (let rotation = 0; rotation < 4; rotation += 1) {
    if (!testedShapes.some((candidate) => JSON.stringify(candidate) === JSON.stringify(shape))) testedShapes.push(shape);
    shape = rotateShape(shape, true);
  }
  for (const candidateShape of testedShapes) {
    const width = Math.max(...candidateShape.map((cell) => cell.x)) + 1;
    for (let x = 0; x <= COLS - width; x += 1) {
      const candidate = { ...piece, x, y: 0, shape: candidateShape };
      if (!canPlaceIn(field, candidate)) continue;
      while (canPlaceIn(field, candidate, candidate.x, candidate.y + 1)) candidate.y += 1;
      const simulated = field.slice();
      fillPieceIn(simulated, candidate);
      settleOpponentField(simulated);
      const score = evaluateOpponentField(simulated) + Math.abs(x + width / 2 - COLS / 2) * 0.08;
      if (score < bestScore) {
        bestScore = score;
        bestX = x;
        bestShape = candidateShape;
      }
    }
  }
  return { x: bestX, shape: bestShape };
}

function chooseOpponentPlacement(piece: Piece): { x: number; shape: Cell[] } {
  return chooseAiPlacement(opponentSand, piece);
}

function spawnOpponentPiece(): void {
  const type = pieceOrder[opponentPieceIndex % pieceOrder.length];
  opponentPieceIndex += 1;
  const piece = makePiece(type);
  const placement = chooseOpponentPlacement(piece);
  piece.x = 3;
  piece.shape = copyShape(pieceDefs[type]);
  piece.y = 0;
  opponentTargetX = placement.x;
  opponentTargetShape = copyShape(placement.shape);
  opponentControlTimer = 0;
  opponentThinkTimer = 0;
  opponentHardDropping = false;
  aiStatusLabel.textContent = "놓을 위치를 고르는 중";
  opponentCurrent = piece;
  if (!canPlaceIn(opponentSand, piece)) {
    opponentSand.fill(0);
    piece.y = 0;
  }
}

function updateOpponent(dt: number): void {
  if (gameMode !== "ai" && gameMode !== "team") return;
  opponentSandTimer += dt;
  let movedAny = false;
  while (opponentSandTimer >= 33) {
    opponentSandTimer -= 33;
    movedAny = stepSandField(opponentSand, opponentScanDirection > 0) || movedAny;
    opponentScanDirection *= -1;
  }
  opponentStableTicks = movedAny ? 0 : opponentStableTicks + 1;
  if (opponentStableTicks >= 5) {
    const clearCells = findClearCellsIn(opponentSand);
    if (clearCells.length > 0) {
      clearCells.forEach((index) => { opponentSand[index] = 0; });
      aiScore += clearCells.length * 0.4;
      aiStatusLabel.textContent = "연결을 지웠어요!";
    }
    opponentStableTicks = 0;
  }
  if (!opponentCurrent) spawnOpponentPiece();
  const piece = opponentCurrent;
  if (!piece) return;

  // AI first behaves like a human player: take a moment to rotate and
  // steer the piece into the selected column before hard-dropping it.
  opponentControlTimer += dt;
  if (!opponentHardDropping) {
    if (opponentControlTimer < AI_CONTROL_INTERVAL) return;
    opponentControlTimer = 0;

    const isTargetShape = JSON.stringify(piece.shape) === JSON.stringify(opponentTargetShape);
    if (!isTargetShape && canPlaceIn(opponentSand, piece, piece.x, piece.y, opponentTargetShape)) {
      piece.shape = copyShape(opponentTargetShape);
      aiStatusLabel.textContent = "도형을 회전하는 중";
    }

    if (piece.x !== opponentTargetX) {
      const direction = piece.x < opponentTargetX ? 1 : -1;
      if (canPlaceIn(opponentSand, piece, piece.x + direction, piece.y)) {
        piece.x += direction;
        aiStatusLabel.textContent = "놓을 위치로 이동 중";
      }
    }

    const aligned = piece.x === opponentTargetX
      && JSON.stringify(piece.shape) === JSON.stringify(opponentTargetShape);
    if (aligned) {
      opponentThinkTimer += AI_CONTROL_INTERVAL;
      if (opponentThinkTimer >= AI_THINK_DELAY) {
        opponentHardDropping = true;
        opponentDropTimer = 0;
        aiStatusLabel.textContent = "스페이스 드롭!";
      }
    } else {
      opponentThinkTimer = 0;
    }
    return;
  }

  opponentDropTimer += dt;
  if (opponentDropTimer < AI_HARD_DROP_INTERVAL) return;
  opponentDropTimer = 0;
  let moved = false;
  // Several quick downward steps make the hard drop read as a deliberate
  // space-bar action while keeping the animation visible on screen.
  for (let i = 0; i < AI_HARD_DROP_STEP; i += 1) {
    if (!canPlaceIn(opponentSand, piece, piece.x, piece.y + 1)) break;
    piece.y += 1;
    moved = true;
  }
  if (!moved) {
    fillPieceIn(opponentSand, piece);
    opponentCurrent = null;
    opponentHardDropping = false;
    spawnOpponentPiece();
  }
}

function resetTeamAiState(state: TeamAiState): void {
  state.sand.fill(0);
  state.current = null;
  state.dropTimer = 0;
  state.pieceIndex = 0;
  state.scanDirection = 1;
  state.sandTimer = 0;
  state.stableTicks = 0;
  state.targetX = 3;
  state.targetShape = [];
  state.controlTimer = 0;
  state.thinkTimer = 0;
  state.hardDropping = false;
  state.score = 0;
}

function spawnTeamAiPiece(state: TeamAiState): void {
  const type = pieceOrder[state.pieceIndex % pieceOrder.length];
  state.pieceIndex += 1;
  const piece = makePiece(type);
  const placement = chooseAiPlacement(state.sand, piece);
  piece.x = 3;
  piece.shape = copyShape(pieceDefs[type]);
  piece.y = 0;
  state.targetX = placement.x;
  state.targetShape = copyShape(placement.shape);
  state.controlTimer = 0;
  state.thinkTimer = 0;
  state.hardDropping = false;
  state.current = piece;
  if (!canPlaceIn(state.sand, piece)) {
    state.sand.fill(0);
    piece.y = 0;
  }
}

function updateTeamAi(state: TeamAiState, dt: number): void {
  state.sandTimer += dt;
  let movedAny = false;
  while (state.sandTimer >= 33) {
    state.sandTimer -= 33;
    movedAny = stepSandField(state.sand, state.scanDirection > 0) || movedAny;
    state.scanDirection *= -1;
  }
  state.stableTicks = movedAny ? 0 : state.stableTicks + 1;
  if (state.stableTicks >= 5) {
    const clearCells = findClearCellsIn(state.sand);
    if (clearCells.length > 0) {
      clearCells.forEach((index) => { state.sand[index] = 0; });
      state.score += clearCells.length * 0.4;
    }
    state.stableTicks = 0;
  }
  if (!state.current) spawnTeamAiPiece(state);
  const piece = state.current;
  if (!piece) return;

  state.controlTimer += dt;
  if (!state.hardDropping) {
    if (state.controlTimer < AI_CONTROL_INTERVAL) return;
    state.controlTimer = 0;
    const isTargetShape = JSON.stringify(piece.shape) === JSON.stringify(state.targetShape);
    if (!isTargetShape && canPlaceIn(state.sand, piece, piece.x, piece.y, state.targetShape)) {
      piece.shape = copyShape(state.targetShape);
    }
    if (piece.x !== state.targetX) {
      const direction = piece.x < state.targetX ? 1 : -1;
      if (canPlaceIn(state.sand, piece, piece.x + direction, piece.y)) piece.x += direction;
    }
    const aligned = piece.x === state.targetX && JSON.stringify(piece.shape) === JSON.stringify(state.targetShape);
    if (aligned) {
      state.thinkTimer += AI_CONTROL_INTERVAL;
      if (state.thinkTimer >= AI_THINK_DELAY) {
        state.hardDropping = true;
        state.dropTimer = 0;
      }
    } else {
      state.thinkTimer = 0;
    }
    return;
  }

  state.dropTimer += dt;
  if (state.dropTimer < AI_HARD_DROP_INTERVAL) return;
  state.dropTimer = 0;
  let moved = false;
  for (let i = 0; i < AI_HARD_DROP_STEP; i += 1) {
    if (!canPlaceIn(state.sand, piece, piece.x, piece.y + 1)) break;
    piece.y += 1;
    moved = true;
  }
  if (!moved) {
    fillPieceIn(state.sand, piece);
    state.current = null;
    state.hardDropping = false;
    spawnTeamAiPiece(state);
  }
}

function drawTeamAiScene(targetCanvas: HTMLCanvasElement, targetCtx: CanvasRenderingContext2D, state: TeamAiState): void {
  const unit = targetCanvas.width / SAND_W;
  targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  const background = targetCtx.createLinearGradient(0, 0, 0, targetCanvas.height);
  background.addColorStop(0, "#0b1322");
  background.addColorStop(1, "#08101b");
  targetCtx.fillStyle = background;
  targetCtx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
  targetCtx.strokeStyle = "rgba(245, 200, 75, 0.19)";
  targetCtx.setLineDash([4, 5]);
  targetCtx.beginPath();
  targetCtx.moveTo(0, unit * SUB * 2);
  targetCtx.lineTo(targetCanvas.width, unit * SUB * 2);
  targetCtx.stroke();
  targetCtx.setLineDash([]);
  for (let y = 0; y < SAND_H; y += 1) {
    for (let x = 0; x < SAND_W; x += 1) {
      const index = y * SAND_W + x;
      const color = state.sand[index];
      if (color === 0) continue;
      targetCtx.beginPath();
      targetCtx.fillStyle = themes[color - 1].grain[index % 3];
      targetCtx.arc((x + 0.5 + jitterX[index]) * unit, (y + 0.5 + jitterY[index]) * unit, unit * 0.56, 0, TAU);
      targetCtx.fill();
    }
  }
  const piece = state.current;
  if (!piece) return;
  const theme = themes[piece.color - 1];
  const cellSize = unit * SUB;
  piece.shape.forEach((cell) => {
    const x = (piece.x + cell.x) * cellSize;
    const y = (piece.y + cell.y) * cellSize;
    if (y + cellSize < 0 || y > targetCanvas.height) return;
    roundedPath(targetCtx, x + 1, y + 1, cellSize - 2, cellSize - 2, 5);
    targetCtx.fillStyle = theme.base;
    targetCtx.fill();
  });
}

function drawOpponentScene(targetCanvas: HTMLCanvasElement = opponentCanvas, targetCtx: CanvasRenderingContext2D = opponentCtx): void {
  const unit = targetCanvas.width / SAND_W;
  targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  const background = targetCtx.createLinearGradient(0, 0, 0, targetCanvas.height);
  background.addColorStop(0, "#0b1322");
  background.addColorStop(1, "#08101b");
  targetCtx.fillStyle = background;
  targetCtx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
  targetCtx.strokeStyle = "rgba(245, 200, 75, 0.19)";
  targetCtx.setLineDash([4, 5]);
  targetCtx.beginPath();
  targetCtx.moveTo(0, unit * SUB * 2);
  targetCtx.lineTo(targetCanvas.width, unit * SUB * 2);
  targetCtx.stroke();
  targetCtx.setLineDash([]);

  for (let y = 0; y < SAND_H; y += 1) {
    for (let x = 0; x < SAND_W; x += 1) {
      const index = y * SAND_W + x;
      const color = opponentSand[index];
      if (color === 0) continue;
      targetCtx.beginPath();
      targetCtx.fillStyle = themes[color - 1].grain[index % 3];
      targetCtx.arc((x + 0.5 + jitterX[index]) * unit, (y + 0.5 + jitterY[index]) * unit, unit * 0.56, 0, TAU);
      targetCtx.fill();
    }
  }

  const piece = opponentCurrent;
  if (piece) {
    const theme = themes[piece.color - 1];
    const cellSize = unit * SUB;
    piece.shape.forEach((cell) => {
      const x = (piece.x + cell.x) * cellSize;
      const y = (piece.y + cell.y) * cellSize;
      if (y + cellSize < 0 || y > targetCanvas.height) return;
      roundedPath(targetCtx, x + 1, y + 1, cellSize - 2, cellSize - 2, 5);
      targetCtx.fillStyle = theme.base;
      targetCtx.fill();
    });
  }
}

function lockCurrent(): void {
  if (!current) return;
  const overflow = fillPiece(current);
  current = null;
  dropTimer = 0;
  lockTimer = 0;
  chain = 0;
  if (overflow) {
    gameOver();
    return;
  }
  phase = "settling";
  stableTicks = 0;
}

function spawnNext(): void {
  const type = nextType ?? takeType();
  nextType = takeType();
  current = makePiece(type);
  drawPreview();
  if (!canPlace(current)) {
    gameOver();
    return;
  }
  phase = "playing";
}

function startGame(mode: GameMode = "solo"): void {
  startMusic();
  sand.fill(0);
  gameMode = mode;
  if (mode !== "ai") activeAi = null;
  aiTimer = 0;
  aiScore = 0;
  teamAttackTimer = 0;
  teamScore = 0;
  enemyTeamScore = 0;
  bag = [];
  rngState = 0x240809;
  nextType = takeType();
  current = null;
  score = 0;
  clears = 0;
  level = 1;
  chain = 0;
  dropTimer = 0;
  lockTimer = 0;
  stableTicks = 0;
  clearTimer = 0;
  clearCells = [];
  phase = "playing";
  overlay.classList.remove("is-visible");
  phaseLabel.textContent = mode === "ai" ? "AI MATCH" : mode === "team" ? "2:2 TEAM" : "PLAYING";
  document.body.classList.toggle("versus-mode", mode === "ai");
  document.body.classList.toggle("team-mode", mode === "team");
  opponentSand.fill(0);
  opponentCurrent = null;
  opponentDropTimer = 0;
  opponentPieceIndex = 0;
  opponentScanDirection = 1;
  opponentSandTimer = 0;
  opponentStableTicks = 0;
  opponentTargetX = 3;
  opponentTargetShape = [];
  opponentControlTimer = 0;
  opponentThinkTimer = 0;
  opponentHardDropping = false;
  resetTeamAiState(teammateState);
  resetTeamAiState(secondOpponentState);
  if (activeAi) aiStatusLabel.textContent = "대결 시작!";
  updateAiPanel();
  updateTeamPanel();
  if (mode === "ai" || mode === "team") spawnOpponentPiece();
  if (mode === "team") {
    spawnTeamAiPiece(teammateState);
    spawnTeamAiPiece(secondOpponentState);
    teamStatusLabel.textContent = "팀원과 함께 연결을 만들어보세요";
  }
  spawnNext();
  updateStats();
}

function gameOver(): void {
  phase = "gameover";
  current = null;
  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem("sandfall-best", String(bestScore));
    bestScoreLabel.textContent = `BEST ${bestScore.toLocaleString()}`;
  }
  overlayTitle.textContent = "모래가 넘쳤어요";
  overlayCopy.textContent = gameMode === "team"
    ? `팀 점수 ${Math.floor(teamScore).toLocaleString()} · 연결 ${clears}회`
    : `점수 ${score.toLocaleString()} · 연결 ${clears}회`;
  if (activeAi) aiStatusLabel.textContent = "승부 종료";
  if (gameMode === "team") teamStatusLabel.textContent = "팀전 종료";
  startButton.textContent = "다시 시작";
  overlay.classList.add("is-visible");
  phaseLabel.textContent = "GAME OVER";
}

function togglePause(): void {
  if (phase === "playing") {
    phase = "paused";
    overlayTitle.textContent = "잠시 멈춤";
    overlayCopy.textContent = "P 또는 Esc를 누르면 계속할 수 있습니다.";
    startButton.textContent = "계속하기";
    overlay.classList.add("is-visible");
    phaseLabel.textContent = "PAUSED";
  } else if (phase === "paused") {
    phase = "playing";
    overlay.classList.remove("is-visible");
    phaseLabel.textContent = gameMode === "ai" ? "AI MATCH" : gameMode === "team" ? "2:2 TEAM" : "PLAYING";
    lastTime = performance.now();
  }
}

function tryMove(dx: number, dy: number): boolean {
  if (!current || phase !== "playing") return false;
  const wasGrounded = isGrounded(current);
  if (!canPlace(current, current.x + dx, current.y + dy)) return false;
  current.x += dx;
  current.y += dy;
  if (wasGrounded || isGrounded(current)) lockTimer = 0;
  return true;
}

function rotateCurrent(clockwise: boolean): void {
  if (!current || phase !== "playing") return;
  const nextShape = rotateShape(current.shape, clockwise);
  const kicks = [0, -1, 1, -2, 2];
  const wasGrounded = isGrounded(current);
  for (const kick of kicks) {
    if (canPlace(current, current.x + kick, current.y, nextShape)) {
      current.x += kick;
      current.shape = nextShape;
      if (wasGrounded) lockTimer = 0;
      return;
    }
  }
}

function hardDrop(): void {
  if (!current || phase !== "playing") return;
  let distance = 0;
  while (canPlace(current, current.x, current.y + 1)) {
    current.y += 1;
    distance += 1;
  }
  score += distance * 2;
  lockCurrent();
  updateStats();
}

function updateStats(): void {
  level = 1 + Math.floor(score / 5000);
  scoreLabel.textContent = score.toLocaleString();
  clearsLabel.textContent = String(clears);
  levelLabel.textContent = String(level);
  comboLabel.textContent = chain > 1 ? `x${chain}` : "—";
}

function dropInterval(): number {
  return Math.max(105, 720 - (level - 1) * 52);
}

function update(dt: number): void {
  if (gameMode === "ai" && (phase === "playing" || phase === "settling" || phase === "clearing")) {
    updateAi(dt);
    updateOpponent(dt);
  } else if (gameMode === "team" && (phase === "playing" || phase === "settling" || phase === "clearing")) {
    updateTeamMatch(dt);
    updateOpponent(dt);
  }
  if (phase === "playing" && current) {
    dropTimer += dt;
    if (isGrounded(current)) {
      lockTimer += dt;
      if (lockTimer >= LOCK_DELAY) lockCurrent();
    } else if (dropTimer >= dropInterval()) {
      dropTimer = 0;
      tryMove(0, 1);
    }
  } else if (phase === "settling") {
    const moved = stepSand();
    stableTicks = moved ? 0 : stableTicks + 1;
    if (stableTicks >= 5) {
      clearCells = findClearCells();
      if (clearCells.length > 0) {
        chain += 1;
        clearTimer = 0;
        phase = "clearing";
        updateStats();
      } else {
        chain = 0;
        spawnNext();
        updateStats();
      }
    }
  } else if (phase === "clearing") {
    clearTimer += dt;
    if (clearTimer >= CLEAR_DURATION) removeClearCells();
  }
}

function loop(now: number): void {
  const dt = Math.min(60, now - lastTime);
  lastTime = now;
  update(dt);
  drawScene();
  drawOpponentScene();
  if (gameMode === "team") {
    drawOpponentScene(teamOpponentOneCanvas, teamOpponentOneCtx);
    drawTeamAiScene(teammateCanvas, teammateCtx, teammateState);
    drawTeamAiScene(teamOpponentTwoCanvas, teamOpponentTwoCtx, secondOpponentState);
  }
  requestAnimationFrame(loop);
}

startButton.addEventListener("click", () => {
  if (phase === "paused") togglePause();
  else startGame(phase === "gameover" ? gameMode : "solo");
});
musicToggle.addEventListener("click", toggleMusic);

multiplayerButton.addEventListener("click", openRoomModal);
shareLinkButton.addEventListener("click", openShareLink);
closeRoomButton.addEventListener("click", closeRoomModal);
versusModeOption.addEventListener("click", () => {
  roomMatchMode = "versus";
  updateRoomMatchMode();
});
teamModeOption.addEventListener("click", () => {
  roomMatchMode = "team";
  updateRoomMatchMode();
});
createRoomButton.addEventListener("click", createRoom);
copyRoomLinkButton.addEventListener("click", () => void copyInviteLink());
startAiButton.addEventListener("click", startAiGame);
waitPlayerButton.addEventListener("click", () => {
  waitingStatus.textContent = "참가자를 기다리는 중이에요. 이 창을 닫아도 주소 공유로 다시 열 수 있어요.";
  waitPlayerButton.textContent = "대기 중";
  waitPlayerButton.disabled = true;
});
roomModal.addEventListener("click", (event) => {
  if (event.target === roomModal) closeRoomModal();
});
privacyOptions.forEach((input) => {
  input.addEventListener("change", () => {
    privacyOptions.forEach((option) => option.closest(".privacy-option")?.classList.toggle("is-selected", option.checked));
  });
});

window.addEventListener("resize", setDpi);
window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", "arrowdown", "arrowup", " ", "z", "x", "p", "escape", "r", "c", "enter"].includes(key)) {
    event.preventDefault();
  }
  if (key === "p" || key === "escape") {
    if (phase === "playing" || phase === "paused") togglePause();
    return;
  }
  if (key === "r") {
    startGame(gameMode);
    return;
  }
  if (key === "c") {
    createTestBridge();
    return;
  }
  if (phase === "title" || phase === "gameover") {
    if (key === "enter" || key === " ") startGame();
    return;
  }
  if (phase !== "playing") return;
  if (key === "arrowleft") tryMove(-1, 0);
  else if (key === "arrowright") tryMove(1, 0);
  else if (key === "arrowdown") {
    if (tryMove(0, 1)) {
      score += 1;
      updateStats();
    }
  } else if (key === "arrowup" || key === "x") rotateCurrent(true);
  else if (key === "z") rotateCurrent(false);
  else if (key === " ") hardDrop();
});

setDpi();
drawPreview();
drawScene();
requestAnimationFrame(loop);
