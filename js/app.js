/**
 * mine — メインアプリケーションコントローラ
 */

import { HostPeerManager, GuestPeerManager, createEmptyStats } from './p2p.js';
import {
  WORD_ROLES,
  GAME_MODES,
  GAME_MODE_META,
  SCORING_RULES_BY_MODE,
  LIVE_REACTIONS,
  MAX_COMMENT_LENGTH,
  MAX_REASON_LENGTH,
  THEME_EXAMPLES,
  MIN_ITEMS,
  MAX_ITEMS
} from './config.js';
import {
  validateHostAssignments,
  evaluateTurn,
  calculateSpecialAwards
} from './scoring.js';
import { fetchItemImage, openImageSearchWindow } from './image-fetcher.js';
import { MineRevealManager } from './mine-reveal.js';
import { FinalRevealManager } from './final-reveal.js';

function isSafeImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return /^(https?:\/\/|data:image\/)/i.test(url.trim());
}

// 画面要素
const screens = {
  connecting: document.getElementById('screen-connecting'),
  lobby: document.getElementById('screen-lobby'),
  playing: document.getElementById('screen-playing'),
  reveal: document.getElementById('screen-reveal'),
  result: document.getElementById('screen-result'),
  finalReveal: document.getElementById('screen-final-reveal')
};

const connectionIndicator = document.getElementById('connection-indicator');
const connectionStatusText = document.getElementById('connection-status-text');
const btnLeaveRoom = document.getElementById('btn-leave-room');

// 接続画面
const tabBtnGuest = document.getElementById('tab-btn-guest');
const tabBtnHost = document.getElementById('tab-btn-host');
const panelGuestConnect = document.getElementById('panel-guest-connect');
const panelHostCreate = document.getElementById('panel-host-create');
const inputPlayerName = document.getElementById('input-player-name');
const inputHostId = document.getElementById('input-host-id');
const btnJoinRoom = document.getElementById('btn-join-room');
const inputHostName = document.getElementById('input-host-name');
const btnCreateRoom = document.getElementById('btn-create-room');
const hostRoomInfo = document.getElementById('host-room-info');
const inviteLinkText = document.getElementById('invite-link-text');
const btnCopyInvite = document.getElementById('btn-copy-invite');
const btnHostEnterLobby = document.getElementById('btn-host-enter-lobby');

// ロビー画面
const lobbyPlayerList = document.getElementById('lobby-player-list');
const playerCountEl = document.getElementById('player-count');
const lobbyReadySummary = document.getElementById('lobby-ready-summary');
const lobbyModeRoleBadge = document.getElementById('lobby-mode-role-badge');
const btnModeSurvival = document.getElementById('btn-mode-survival');
const btnModeQuick = document.getElementById('btn-mode-quick');
const btnModeHunter = document.getElementById('btn-mode-hunter');
const lobbyModeDesc = document.getElementById('lobby-mode-desc');
const lobbyModePayoutPreview = document.getElementById('lobby-mode-payout-preview');
const hostGameControls = document.getElementById('host-game-controls');
const guestWaitingPanel = document.getElementById('guest-waiting-panel');
const btnStartGame = document.getElementById('btn-start-game');
const btnForceStartGame = document.getElementById('btn-force-start-game');
const hostStartHint = document.getElementById('host-start-hint');

// お題フォーム
const checkboxSkipTheme = document.getElementById('checkbox-skip-theme');
const themeInputsContainer = document.getElementById('theme-inputs-container');
const inputMyTheme = document.getElementById('input-my-theme');
const inputSearchPrefix = document.getElementById('input-search-prefix');
const btnRandomExample = document.getElementById('btn-random-example');
const radioThemeImageModes = document.querySelectorAll('input[name="theme-image-mode"]');
const imageModeDescText = document.getElementById('image-mode-desc-text');
const imageModeItemHint = document.getElementById('image-mode-item-hint');
const btnFetchAllImages = document.getElementById('btn-fetch-all-images');
const itemInputsList = document.getElementById('item-inputs-list');
const btnAddItemField = document.getElementById('btn-add-item-field');
const btnToggleReady = document.getElementById('btn-toggle-ready');
const btnToggleBulkInput = document.getElementById('btn-toggle-bulk-input');
const bulkInputContainer = document.getElementById('bulk-input-container');
const textareaBulkItems = document.getElementById('textarea-bulk-items');
const btnApplyBulkItems = document.getElementById('btn-apply-bulk-items');
const prefixFetchWrap = document.getElementById('prefix-fetch-wrap');
const prefixHintText = document.getElementById('prefix-hint-text');

// プレイ画面
const playingRoundBadge = document.getElementById('playing-round-badge');
const playingTurnBadge = document.getElementById('playing-turn-badge');
const playingModeBadge = document.getElementById('playing-mode-badge');
const playingHostBadge = document.getElementById('playing-host-badge');
const playingThemeTitle = document.getElementById('playing-theme-title');
const playingThemeCreator = document.getElementById('playing-theme-creator');
const playingSearchPrefixBadge = document.getElementById('playing-search-prefix-badge');
const playingSearchPrefixText = document.getElementById('playing-search-prefix-text');
const playingRoleBanner = document.getElementById('playing-role-banner');
const playingRoleMainText = document.getElementById('playing-role-main-text');
const playingRoleSubText = document.getElementById('playing-role-sub-text');

const hostSetupPanel = document.getElementById('host-setup-panel');
const hostMineCountEl = document.getElementById('host-mine-count');
const hostFavCountEl = document.getElementById('host-fav-count');
const hostNormalCountEl = document.getElementById('host-normal-count');
const hostValidationHint = document.getElementById('host-validation-hint');
const hostWordGrid = document.getElementById('host-word-grid');

const guesserPickPanel = document.getElementById('guesser-pick-panel');
const boostControlPanel = document.getElementById('boost-control-panel');
const btnBoostToggle = document.getElementById('btn-boost-toggle');
const boostStateLabel = document.getElementById('boost-state-label');
const boostSubLabel = document.getElementById('boost-sub-label');
const payoutFavVal = document.getElementById('payout-fav-val');
const payoutNormalVal = document.getElementById('payout-normal-val');
const payoutMineVal = document.getElementById('payout-mine-val');
const guesserWordGrid = document.getElementById('guesser-word-grid');
const inputGuesserComment = document.getElementById('input-guesser-comment');

const btnSubmitAction = document.getElementById('btn-submit-action');
const btnEditAgainAction = document.getElementById('btn-edit-again-action');
const submitStatusMsg = document.getElementById('submit-status-msg');
const submitGuideHint = document.getElementById('submit-guide-hint');
const submissionCountBadge = document.getElementById('submission-count-badge');
const submissionPlayersList = document.getElementById('submission-players-list');
const hostPlayingControls = document.getElementById('host-playing-controls');
const btnForceReveal = document.getElementById('btn-force-reveal');
const btnForceSkipRound = document.getElementById('btn-force-skip-round');

// リビール画面
const revealFlashOverlay = document.getElementById('reveal-flash-overlay');
const revealStageContainer = document.getElementById('reveal-stage-container');
const revealRoundBadge = document.getElementById('reveal-round-badge');
const revealTurnBadge = document.getElementById('reveal-turn-badge');
const revealModeBadge = document.getElementById('reveal-mode-badge');
const revealHostNameTitle = document.getElementById('reveal-host-name-title');
const revealThemeTitle = document.getElementById('reveal-theme-title');
const revealAnnouncerBanner = document.getElementById('reveal-announcer-banner');
const revealAnnouncerIcon = document.getElementById('reveal-announcer-icon');
const revealAnnouncerText = document.getElementById('reveal-announcer-text');
const revealWordGrid = document.getElementById('reveal-word-grid');
const revealHostControls = document.getElementById('reveal-host-controls');
const revealGuestControls = document.getElementById('reveal-guest-controls');
const revealHostNotice = document.getElementById('reveal-host-notice');
const revealNoticeHostName = document.getElementById('reveal-notice-hostname');
const btnRevealNext = document.getElementById('btn-reveal-next');
const btnRevealSkip = document.getElementById('btn-reveal-skip');
const revealFinishedActionCard = document.getElementById('reveal-finished-action-card');
const revealFinishedIcon = document.getElementById('reveal-finished-icon');
const revealFinishedText = document.getElementById('reveal-finished-text');
const revealFinishedGuestWait = document.getElementById('reveal-finished-guest-wait');
const btnRevealGoResult = document.getElementById('btn-reveal-go-result');
const revealConfettiCanvas = document.getElementById('reveal-confetti-canvas');

// ラウンド結果画面
const resultRoundTitle = document.getElementById('result-round-title');
const resultRoundSubtitle = document.getElementById('result-round-subtitle');
const roundScoresContainer = document.getElementById('round-scores-container');
const resultBreakdownGrid = document.getElementById('result-breakdown-grid');
const resultHostControls = document.getElementById('result-host-controls');
const resultGuestWaiting = document.getElementById('result-guest-waiting');
const btnNextAction = document.getElementById('btn-next-action');

// 最終結果画面
const finalRevealTotalRounds = document.getElementById('final-reveal-total-rounds');
const finalRevealAnnouncerBanner = document.getElementById('final-reveal-announcer-banner');
const finalRevealAnnouncerIcon = document.getElementById('final-reveal-announcer-icon');
const finalRevealAnnouncerText = document.getElementById('final-reveal-announcer-text');
const finalStandingsList = document.getElementById('final-standings-list');
const finalAwardsSection = document.getElementById('final-awards-section');
const finalAwardsGrid = document.getElementById('final-awards-grid');
const finalRevealHostControls = document.getElementById('final-reveal-host-controls');
const finalRevealGuestControls = document.getElementById('final-reveal-guest-controls');
const finalRankPickers = document.getElementById('final-rank-pickers');
const btnFinalRevealNext = document.getElementById('btn-final-reveal-next');
const btnFinalRevealSkip = document.getElementById('btn-final-reveal-skip');
const finalRevealFinishedCard = document.getElementById('final-reveal-finished-card');
const finalRevealWinnerText = document.getElementById('final-reveal-winner-text');
const btnFinalBackLobby = document.getElementById('btn-final-back-lobby');
const finalConfettiCanvas = document.getElementById('final-confetti-canvas');

const reactionStage = document.getElementById('reaction-stage');
const reactionDock = document.getElementById('reaction-dock');
const toastContainer = document.getElementById('toast-container');

// アプリケーション状態
let currentRole = null; // 'host' | 'guest'
let myPeerId = null;
let myName = '';
let isReady = false;
let selectedGameMode = GAME_MODES.SURVIVAL;
let hostPeer = null;
let guestPeer = null;

// セッション進行状態 (ホストのみ管理)
let roundPlan = [];
let currentRoundIndex = 0;
let hostSubmittedThisRound = false;
let hostActionThisRound = null;
let turnFinalized = false;
let hostTurnNumber = 1;
let roundHostAssignments = null; // string[] | null
let roundHostReasons = []; // string[]
let roundOpenedIndices = []; // number[]
let roundOpenedHistory = new Map(); // itemIndex -> { turnNumber, pickers }
let roundPlayerHistory = new Map(); // peerId -> { playerName, roundScore, turns: [] }
let latestTurnEval = null;

// 現在のラウンド情報 (全員)
let currentRoundInfo = null;
let currentTurnNumber = 1;
let openedCardsMap = {}; // { [itemIndex]: role }
let currentTurnRevealPayload = null;
let currentRoundResultPayload = null;
let isMyActionSubmitted = false;

// プレイ中の自分の入力状態
let hostAssignments = []; // string[] ('normal' | 'mine' | 'favorite')
let hostReasons = []; // string[]
let guesserSelectedIndex = null; // number | null
let guesserIsBoost = false;
let lastReactionSentAt = 0;

let mineRevealManager = null;
let finalRevealManager = null;

// ==================================================
// ユーティリティ
// ==================================================

function showScreen(screenKey) {
  Object.entries(screens).forEach(([key, el]) => {
    if (!el) return;
    if (key === screenKey) {
      el.classList.add('active');
    } else {
      el.classList.remove('active');
    }
  });

  const showReactionBar = screenKey === 'reveal' || screenKey === 'result' || screenKey === 'finalReveal';
  if (reactionDock) {
    reactionDock.style.display = showReactionBar ? 'flex' : 'none';
  }
  document.body.classList.toggle('has-reaction-dock', showReactionBar);

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function spawnFloatingReaction({ emoji, label, senderName }) {
  if (!reactionStage) return;
  while (reactionStage.childElementCount >= 35) {
    reactionStage.firstElementChild?.remove();
  }

  const bubble = document.createElement('div');
  bubble.className = 'reaction-float-bubble';
  const leftPercent = 8 + Math.random() * 78;
  bubble.style.left = `${leftPercent}%`;

  const emojiEl = document.createElement('span');
  emojiEl.className = 'reaction-float-emoji';
  emojiEl.textContent = emoji || '😂';

  const labelEl = document.createElement('span');
  labelEl.textContent = label || '';

  bubble.appendChild(emojiEl);
  if (label) bubble.appendChild(labelEl);

  if (senderName) {
    const senderEl = document.createElement('span');
    senderEl.className = 'reaction-float-sender';
    senderEl.textContent = senderName;
    bubble.appendChild(senderEl);
  }

  reactionStage.appendChild(bubble);
  setTimeout(() => {
    bubble.remove();
  }, 2400);
}

function renderReactionDock() {
  if (!reactionDock) return;
  reactionDock.innerHTML = '';

  LIVE_REACTIONS.forEach((rx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-reaction';
    btn.textContent = `${rx.emoji} ${rx.label}`;
    btn.addEventListener('click', () => {
      const now = Date.now();
      if (now - lastReactionSentAt < 180) return;
      lastReactionSentAt = now;

      const payload = {
        id: rx.id,
        emoji: rx.emoji,
        label: rx.label,
        senderName: myName || 'プレイヤー'
      };
      spawnFloatingReaction(payload);
      if (currentRole === 'host' && hostPeer) {
        hostPeer.sendLiveReaction(payload);
      } else if (currentRole === 'guest' && guestPeer) {
        guestPeer.sendLiveReaction(payload);
      }
    });
    reactionDock.appendChild(btn);
  });
}

function showToast(message, type = 'info', duration = 3400) {
  if (!toastContainer) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, duration);
}

function setConnectionStatus(connected, text) {
  if (connectionIndicator) {
    if (connected) {
      connectionIndicator.classList.add('connected');
    } else {
      connectionIndicator.classList.remove('connected');
    }
  }
  if (connectionStatusText) {
    connectionStatusText.textContent = text;
  }
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ==================================================
// ロビーお題フォーム制御
// ==================================================

function getImageMode() {
  const checked = document.querySelector('input[name="theme-image-mode"]:checked');
  return checked ? checked.value : 'text';
}

function setImageModeUI(mode) {
  const isImage = mode === 'image';
  if (themeInputsContainer) {
    themeInputsContainer.classList.toggle('is-image-mode', isImage);
  }
  radioThemeImageModes.forEach((radio) => {
    const parentLabel = radio.closest('.mode-pill-btn');
    const active = radio.value === mode;
    if (active) radio.checked = true;
    if (parentLabel) parentLabel.classList.toggle('active', active);
  });
  if (imageModeDescText) {
    imageModeDescText.textContent = isImage
      ? '画像ありモード: カードに画像＋ワード名が表示されます。'
      : '通常モード: 選択肢がテキストカードで表示されます。（ゲーム中の🔍で画像検索可能）';
  }
  if (prefixFetchWrap) prefixFetchWrap.style.display = isImage ? 'block' : 'none';
  if (btnFetchAllImages) btnFetchAllImages.style.display = isImage ? 'inline-flex' : 'none';
  if (imageModeItemHint) imageModeItemHint.style.display = isImage ? 'block' : 'none';
  if (prefixHintText) {
    prefixHintText.textContent = isImage
      ? 'アイテム検索時やWikipedia取得時に「プレフィックス ＋ アイテム名」で画像を探せます（空欄OK）。'
      : 'アイテムの 🔍 を押したとき「プレフィックス ＋ アイテム名」で画像検索されます。';
  }
}

radioThemeImageModes.forEach((radio) => {
  radio.addEventListener('change', (e) => setImageModeUI(e.target.value));
});

function updateItemRowNumbers() {
  const rows = itemInputsList.querySelectorAll('.item-input-row');
  rows.forEach((row, idx) => {
    const badge = row.querySelector('.item-num-badge');
    if (badge) badge.textContent = `${idx + 1}.`;
    const removeBtn = row.querySelector('.btn-remove-item');
    if (removeBtn) {
      removeBtn.disabled = rows.length <= MIN_ITEMS;
    }
  });
  if (btnAddItemField) {
    btnAddItemField.disabled = rows.length >= MAX_ITEMS || isReady;
  }
}

function setRowImagePreview(slot, url) {
  if (!slot) return;
  slot.innerHTML = '';
  if (isSafeImageUrl(url)) {
    slot.dataset.imageUrl = url.trim();
    const img = document.createElement('img');
    img.src = url.trim();
    img.alt = 'preview';
    slot.appendChild(img);
  } else {
    delete slot.dataset.imageUrl;
    slot.textContent = '画像';
  }
}

function createItemInputRow(initialText = '', initialImageUrl = '') {
  const row = document.createElement('div');
  row.className = 'item-input-row';

  const numBadge = document.createElement('span');
  numBadge.className = 'item-num-badge';

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'item-text-input';
  input.placeholder = '選択肢ワード';
  input.maxLength = 30;
  input.value = initialText;
  input.disabled = isReady;

  const thumbSlot = document.createElement('div');
  thumbSlot.className = 'item-image-thumb-slot';
  thumbSlot.title = '画像をドロップ、またはクリックしてURLを入力';
  setRowImagePreview(thumbSlot, initialImageUrl);

  thumbSlot.addEventListener('click', () => {
    if (isReady) return;
    const current = thumbSlot.dataset.imageUrl || '';
    const entered = window.prompt('画像のURLを入力してください (空欄で削除)', current);
    if (entered === null) return;
    if (!entered.trim()) {
      setRowImagePreview(thumbSlot, '');
    } else if (isSafeImageUrl(entered)) {
      setRowImagePreview(thumbSlot, entered);
    } else {
      showToast('有効な http(s):// または data:image/ のURLを指定してください', 'warning');
    }
  });

  thumbSlot.addEventListener('dragover', (e) => {
    if (isReady) return;
    e.preventDefault();
    thumbSlot.classList.add('drag-over');
  });
  thumbSlot.addEventListener('dragleave', () => thumbSlot.classList.remove('drag-over'));
  thumbSlot.addEventListener('drop', (e) => {
    if (isReady) return;
    e.preventDefault();
    thumbSlot.classList.remove('drag-over');
    const url = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (isSafeImageUrl(url)) {
      setRowImagePreview(thumbSlot, url);
      showToast('画像をセットしました！', 'success', 1800);
      return;
    }
    const html = e.dataTransfer.getData('text/html');
    if (html) {
      const m = html.match(/src=["']([^"']+)["']/i);
      if (m && isSafeImageUrl(m[1])) {
        setRowImagePreview(thumbSlot, m[1]);
        showToast('画像をセットしました！', 'success', 1800);
        return;
      }
    }
    showToast('画像URLを取得できませんでした。枠をクリックしてURLを貼り付けてください。', 'warning');
  });

  const btnSearch = document.createElement('button');
  btnSearch.type = 'button';
  btnSearch.className = 'btn-search-item-img';
  btnSearch.title = 'Google画像検索を開く';
  btnSearch.textContent = '🔍';
  btnSearch.addEventListener('click', () => {
    const val = input.value.trim();
    const prefix = inputSearchPrefix ? inputSearchPrefix.value.trim() : '';
    const q = prefix ? `${prefix} ${val}` : val;
    if (!q) {
      showToast('先に選択肢ワードを入力してください', 'warning');
      return;
    }
    openImageSearchWindow(q);
  });

  const btnRemove = document.createElement('button');
  btnRemove.type = 'button';
  btnRemove.className = 'btn-remove-item';
  btnRemove.textContent = '✕';
  btnRemove.disabled = isReady;
  btnRemove.addEventListener('click', () => {
    if (isReady) return;
    if (itemInputsList.querySelectorAll('.item-input-row').length <= MIN_ITEMS) return;
    row.remove();
    updateItemRowNumbers();
  });

  row.appendChild(numBadge);
  row.appendChild(input);
  row.appendChild(thumbSlot);
  row.appendChild(btnSearch);
  row.appendChild(btnRemove);
  return row;
}

function setFormItems(items, imageMap = {}) {
  itemInputsList.innerHTML = '';
  const list = items.slice(0, MAX_ITEMS);
  while (list.length < MIN_ITEMS) list.push('');
  list.forEach((txt) => {
    itemInputsList.appendChild(createItemInputRow(txt, imageMap[txt] || ''));
  });
  updateItemRowNumbers();
}

function loadRandomExample() {
  if (isReady) return;
  const ex = THEME_EXAMPLES[Math.floor(Math.random() * THEME_EXAMPLES.length)];
  inputMyTheme.value = ex.theme;
  if (inputSearchPrefix) inputSearchPrefix.value = ex.searchPrefix || '';
  setFormItems(ex.items);
}

function collectMyThemeData() {
  if (checkboxSkipTheme && checkboxSkipTheme.checked) {
    return null;
  }
  const theme = inputMyTheme.value.trim();
  const searchPrefix = inputSearchPrefix ? inputSearchPrefix.value.trim() : '';
  const imageMode = getImageMode();
  const items = [];
  const itemImages = {};

  itemInputsList.querySelectorAll('.item-input-row').forEach((row) => {
    const val = row.querySelector('.item-text-input').value.trim();
    if (!val) return;
    items.push(val);
    const slot = row.querySelector('.item-image-thumb-slot');
    if (slot && isSafeImageUrl(slot.dataset.imageUrl)) {
      itemImages[val] = slot.dataset.imageUrl;
    }
  });

  return {
    theme,
    items,
    imageMode,
    searchPrefix,
    itemImages
  };
}

function setThemeFormDisabled(disabled) {
  if (checkboxSkipTheme) checkboxSkipTheme.disabled = disabled;
  const skipChecked = checkboxSkipTheme && checkboxSkipTheme.checked;
  const inputsLocked = disabled || skipChecked;
  inputMyTheme.disabled = inputsLocked;
  if (inputSearchPrefix) inputSearchPrefix.disabled = inputsLocked;
  if (btnRandomExample) btnRandomExample.disabled = inputsLocked;
  if (btnToggleBulkInput) btnToggleBulkInput.disabled = inputsLocked;
  if (btnFetchAllImages) btnFetchAllImages.disabled = inputsLocked;
  radioThemeImageModes.forEach((r) => { r.disabled = inputsLocked; });
  itemInputsList.querySelectorAll('input, button.btn-remove-item').forEach((el) => {
    el.disabled = inputsLocked;
  });
  if (btnAddItemField) {
    const count = itemInputsList.querySelectorAll('.item-input-row').length;
    btnAddItemField.disabled = inputsLocked || count >= MAX_ITEMS;
  }
}

// ==================================================
// ロビー表示更新
// ==================================================

function renderGameModeUI(mode) {
  const activeMode = GAME_MODE_META[mode] ? mode : GAME_MODES.SURVIVAL;
  selectedGameMode = activeMode;
  const meta = GAME_MODE_META[activeMode];
  const rules = SCORING_RULES_BY_MODE[activeMode];
  const isHost = currentRole === 'host';

  if (lobbyModeRoleBadge) {
    lobbyModeRoleBadge.textContent = isHost ? '👑 ホストが選択可能' : '🔒 ホストが設定中';
  }

  const modeBtns = [btnModeSurvival, btnModeQuick, btnModeHunter];
  modeBtns.forEach((btn) => {
    if (!btn) return;
    const isSel = btn.dataset.mode === activeMode;
    btn.classList.toggle('is-selected', isSel);
    btn.classList.toggle('is-readonly', !isHost);
    btn.disabled = !isHost;
  });

  if (lobbyModeDesc) {
    lobbyModeDesc.textContent = meta.description;
  }

  if (lobbyModePayoutPreview && rules) {
    lobbyModePayoutPreview.innerHTML = '';
    const items = activeMode === GAME_MODES.HUNTER
      ? [
          `💣地雷(目標): +${rules.normal.mine} / 🔥+${rules.boost.mine}`,
          `⚪普通: ${rules.normal.normal} / 🔥${rules.boost.normal}`,
          `💖好き(逆地雷): ${rules.normal.favorite} / 🔥${rules.boost.favorite}`
        ]
      : [
          `💖好き: +${rules.normal.favorite} / 🔥+${rules.boost.favorite}`,
          `⚪普通: +${rules.normal.normal} / 🔥${rules.boost.normal}`,
          `💣地雷: ${rules.normal.mine} / 🔥${rules.boost.mine}`
        ];
    items.forEach((txt) => {
      const span = document.createElement('span');
      span.textContent = txt;
      lobbyModePayoutPreview.appendChild(span);
    });
  }
}

function renderLobbyPlayers(players, gameModeFromHost = null) {
  if (gameModeFromHost) {
    renderGameModeUI(gameModeFromHost);
  } else {
    renderGameModeUI(selectedGameMode);
  }
  if (!lobbyPlayerList) return;
  lobbyPlayerList.innerHTML = '';
  if (playerCountEl) playerCountEl.textContent = String(players.length);

  const readyCount = players.filter((p) => p.isReady).length;
  if (lobbyReadySummary) {
    lobbyReadySummary.textContent = `${readyCount} / ${players.length} 人 Ready`;
  }

  players.forEach((p) => {
    const row = document.createElement('div');
    row.className = 'player-item';

    const left = document.createElement('div');
    left.className = 'player-name-wrap';
    const icon = document.createElement('span');
    icon.textContent = p.isHost ? '👑' : '👤';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = p.name + (p.id === myPeerId ? ' (あなた)' : '');
    left.appendChild(icon);
    left.appendChild(nameSpan);

    const right = document.createElement('div');
    right.className = 'player-status-actions';
    const statusPill = document.createElement('span');
    statusPill.className = `status-pill ${p.isReady ? 'ready' : 'waiting'}`;
    statusPill.textContent = p.isReady ? '✅ Ready' : '⏳ 準備中';
    right.appendChild(statusPill);

    if (currentRole === 'host' && !p.isHost) {
      const kickBtn = document.createElement('button');
      kickBtn.type = 'button';
      kickBtn.className = 'btn-kick';
      kickBtn.textContent = '追放';
      kickBtn.addEventListener('click', () => {
        if (!confirm(`${p.name} さんをルームから追放しますか？`)) return;
        const kicked = hostPeer.kickPlayer(p.id);
        if (kicked) showToast(`${kicked.name} さんを追放しました`, 'warning');
      });
      right.appendChild(kickBtn);
    }

    row.appendChild(left);
    row.appendChild(right);
    lobbyPlayerList.appendChild(row);
  });

  if (currentRole === 'host' && hostPeer) {
    const allReady = hostPeer.isEveryoneReady();
    btnStartGame.disabled = !allReady;
    if (btnForceStartGame) {
      btnForceStartGame.style.display = (!allReady && hostPeer.players.size > 0) ? 'block' : 'none';
    }
    if (hostStartHint) {
      hostStartHint.textContent = allReady
        ? '全員の準備が整いました！ゲームを開始できます！'
        : '全員がお題を入力してReadyになると開始できます。';
    }
  }
}

// ==================================================
// セッション＆ラウンド進行 (ホスト側)
// ==================================================

function buildRoundPlan() {
  const allPlayers = [
    { id: hostPeer.myPeerId, name: hostPeer.myPlayerName },
    ...Array.from(hostPeer.players.entries()).map(([id, p]) => ({ id, name: p.name }))
  ];
  const shuffledPlayers = shuffleArray(allPlayers);
  const submittedThemes = shuffleArray(hostPeer.collectAllSubmittedThemes());
  const usedPresetThemes = new Set(submittedThemes.map((t) => t.theme));

  const plan = [];
  for (let i = 0; i < shuffledPlayers.length; i++) {
    const roundHost = shuffledPlayers[i];
    let themeObj = submittedThemes[i];
    if (!themeObj) {
      const candidates = THEME_EXAMPLES.filter((ex) => !usedPresetThemes.has(ex.theme));
      const pool = candidates.length > 0 ? candidates : THEME_EXAMPLES;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      usedPresetThemes.add(picked.theme);
      themeObj = {
        creatorId: 'preset',
        creatorName: '運営プリセット',
        theme: picked.theme,
        items: [...picked.items],
        imageMode: 'text',
        searchPrefix: picked.searchPrefix || '',
        itemImages: {}
      };
    }

    plan.push({
      roundNumber: i + 1,
      totalRounds: shuffledPlayers.length,
      gameMode: hostPeer.gameMode || GAME_MODES.SURVIVAL,
      roundHostId: roundHost.id,
      roundHostName: roundHost.name,
      theme: themeObj.theme,
      items: themeObj.items,
      creatorName: themeObj.creatorName,
      imageMode: themeObj.imageMode || 'text',
      searchPrefix: themeObj.searchPrefix || '',
      itemImages: themeObj.itemImages || {}
    });
  }
  return plan;
}

function startRoundAtIndex(index) {
  currentRoundIndex = index;
  turnFinalized = false;
  hostSubmittedThisRound = false;
  hostActionThisRound = null;
  hostTurnNumber = 1;
  roundHostAssignments = null;
  roundHostReasons = [];
  roundOpenedIndices = [];
  roundOpenedHistory = new Map();
  roundPlayerHistory = new Map();
  latestTurnEval = null;

  const roundInfo = roundPlan[index];
  if (!roundInfo) return;

  hostPeer.startRound(roundInfo);
  onRoundStartClient(roundInfo);
  hostPeer.broadcastSubmissionStatus(roundInfo.roundHostId, false, true);
  renderSubmissionStatusList(hostPeer.getSubmissionStatusList(roundInfo.roundHostId, false, true));
}

function checkAndProceedToReveal(force = false) {
  if (currentRole !== 'host' || turnFinalized || !currentRoundInfo) return;

  const roundHostId = currentRoundInfo.roundHostId;
  const isRoomHostRoundHost = roundHostId === hostPeer.myPeerId;
  const isFirstTurn = hostTurnNumber === 1;

  if (isFirstTurn) {
    let hostAssignmentsData = null;
    let hostReasonsData = [];
    if (isRoomHostRoundHost) {
      if (hostSubmittedThisRound && hostActionThisRound && hostActionThisRound.role === 'host') {
        hostAssignmentsData = hostActionThisRound.assignments;
        hostReasonsData = hostActionThisRound.reasons || [];
      }
    } else {
      const p = hostPeer.players.get(roundHostId);
      if (p && p.submitted && p.action && p.action.role === 'host') {
        hostAssignmentsData = p.action.assignments;
        hostReasonsData = p.action.reasons || [];
      }
    }

    if (!force) {
      if (!hostPeer.areAllSubmissionsReceived(hostSubmittedThisRound, roundHostId, true)) return;
    } else {
      if (!hostAssignmentsData) {
        showToast('主役がまだ地雷・好きを設定していないためオープンへ進めません。「ラウンドをスキップ」を使用してください。', 'warning', 4500);
        return;
      }
    }
    roundHostAssignments = [...hostAssignmentsData];
    roundHostReasons = [...hostReasonsData];
  } else {
    if (!force && !hostPeer.areAllSubmissionsReceived(hostSubmittedThisRound, roundHostId, false)) {
      return;
    }
  }

  turnFinalized = true;

  // 予想側プレイヤーリストを構築
  const guessers = [];
  if (!isRoomHostRoundHost) {
    guessers.push({
      peerId: hostPeer.myPeerId,
      playerName: hostPeer.myPlayerName,
      action: hostSubmittedThisRound && hostActionThisRound && hostActionThisRound.role === 'guesser'
        ? hostActionThisRound
        : null
    });
  }
  for (const [peerId, p] of hostPeer.players.entries()) {
    if (peerId === roundHostId) continue;
    guessers.push({
      peerId,
      playerName: p.name,
      action: p.submitted && p.action && p.action.role === 'guesser' ? p.action : null
    });
  }

  const roundMode = currentRoundInfo.gameMode || GAME_MODES.SURVIVAL;
  const evalRes = evaluateTurn(
    currentRoundInfo.items,
    roundHostAssignments,
    roundOpenedIndices,
    guessers,
    roundMode,
    roundHostReasons
  );
  latestTurnEval = evalRes;
  roundOpenedIndices = evalRes.nextOpenedIndices;

  // 累計スコア・統計・ラウンド履歴を更新
  evalRes.turnPlayerResults.forEach((res) => {
    const isMe = res.peerId === hostPeer.myPeerId;
    const statsTarget = isMe ? hostPeer.myStats : hostPeer.players.get(res.peerId)?.stats;
    if (isMe) {
      hostPeer.myCumulativeScore += res.score;
    } else {
      const pObj = hostPeer.players.get(res.peerId);
      if (pObj) pObj.cumulativeScore += res.score;
    }

    if (statsTarget && res.outcome !== 'none') {
      statsTarget.roundsGuessed += 1;
      if (roundMode === GAME_MODES.HUNTER) {
        if (res.isMineHit) statsTarget.hunterHits = (statsTarget.hunterHits || 0) + 1;
        if (res.outcome === 'boost_mine') statsTarget.boostHunterHits = (statsTarget.boostHunterHits || 0) + 1;
        if (res.isFavoriteHit) statsTarget.mineHits += 1;
        if (res.outcome === 'boost_favorite') statsTarget.boostMineHits += 1;
        if (res.outcome === 'boost_normal') statsTarget.boostNormalMisses += 1;
      } else {
        if (res.isMineHit) statsTarget.mineHits += 1;
        if (res.outcome === 'boost_mine') statsTarget.boostMineHits += 1;
        if (res.outcome === 'boost_favorite') statsTarget.boostFavoriteHits += 1;
        if (res.isFavoriteHit) statsTarget.favoriteHits += 1;
        if (res.outcome === 'boost_normal') statsTarget.boostNormalMisses += 1;
      }
    }

    if (!roundPlayerHistory.has(res.peerId)) {
      roundPlayerHistory.set(res.peerId, {
        peerId: res.peerId,
        playerName: res.playerName,
        roundScore: 0,
        turns: []
      });
    }
    const ph = roundPlayerHistory.get(res.peerId);
    ph.roundScore += res.score;
    ph.turns.push({
      turnNumber: hostTurnNumber,
      chosenWord: res.chosenWord,
      isBoost: res.isBoost,
      comment: res.comment,
      score: res.score,
      badgeText: res.badgeText,
      isMineHit: res.isMineHit,
      isFavoriteHit: res.isFavoriteHit,
      isDangerHit: res.isDangerHit,
      isJackpotHit: res.isJackpotHit
    });
  });

  evalRes.turnItems.forEach((item) => {
    if (item.status === 'picked_this_turn') {
      roundOpenedHistory.set(item.itemIndex, {
        turnNumber: hostTurnNumber,
        pickers: item.pickers
      });
    }
  });

  const turnRevealPayload = {
    turnNumber: hostTurnNumber,
    roundNumber: currentRoundInfo.roundNumber,
    totalRounds: currentRoundInfo.totalRounds,
    gameMode: roundMode,
    roundHostId: currentRoundInfo.roundHostId,
    roundHostName: currentRoundInfo.roundHostName,
    theme: currentRoundInfo.theme,
    imageMode: currentRoundInfo.imageMode,
    itemImages: currentRoundInfo.itemImages,
    turnItems: evalRes.turnItems,
    pickedIndicesThisTurn: evalRes.pickedIndicesThisTurn,
    revealOrderIndices: evalRes.revealOrderIndices,
    remainingUnopenedCount: evalRes.remainingUnopenedCount,
    endReason: evalRes.endReason,
    shouldEndRound: evalRes.shouldEndRound
  };

  hostPeer.startReveal(turnRevealPayload);
  onRevealStartClient(turnRevealPayload);
}

function onRevealAdvanceHost() {
  if (currentRole !== 'host' || !latestTurnEval || !currentRoundInfo) return;

  if (!latestTurnEval.shouldEndRound) {
    // 同じお題で次ターンへ継続！
    hostTurnNumber += 1;
    turnFinalized = false;
    hostSubmittedThisRound = false;
    hostActionThisRound = null;

    const openedCards = roundOpenedIndices.map((itemIndex) => ({
      itemIndex,
      role: roundHostAssignments[itemIndex] || WORD_ROLES.NORMAL
    }));

    const turnPayload = {
      turnNumber: hostTurnNumber,
      openedCards
    };
    hostPeer.startTurn(turnPayload);
    onTurnStartClient(turnPayload);
    hostPeer.broadcastSubmissionStatus(currentRoundInfo.roundHostId, false, false);
    renderSubmissionStatusList(hostPeer.getSubmissionStatusList(currentRoundInfo.roundHostId, false, false));
  } else {
    finalizeAndShowRoundResult();
  }
}

function finalizeAndShowRoundResult() {
  const playerResults = Array.from(roundPlayerHistory.values()).sort((a, b) => b.roundScore - a.roundScore);
  const fullItemBreakdown = currentRoundInfo.items.map((text, itemIndex) => {
    const hist = roundOpenedHistory.get(itemIndex);
    const role = roundHostAssignments[itemIndex] || WORD_ROLES.NORMAL;
    const rawReason =
      role === WORD_ROLES.MINE || role === WORD_ROLES.FAVORITE
        ? (roundHostReasons[itemIndex] || '').trim().slice(0, MAX_REASON_LENGTH)
        : '';
    return {
      itemIndex,
      text,
      role,
      reason: rawReason,
      openedTurn: hist ? hist.turnNumber : null,
      pickers: hist ? hist.pickers : []
    };
  });

  const roundResultPayload = {
    roundNumber: currentRoundInfo.roundNumber,
    totalRounds: currentRoundInfo.totalRounds,
    gameMode: currentRoundInfo.gameMode || GAME_MODES.SURVIVAL,
    roundHostId: currentRoundInfo.roundHostId,
    roundHostName: currentRoundInfo.roundHostName,
    theme: currentRoundInfo.theme,
    totalTurns: hostTurnNumber,
    endReason: latestTurnEval.endReason,
    playerResults,
    itemBreakdown: fullItemBreakdown
  };

  hostPeer.showRoundResult(roundResultPayload);
  onRoundResultShowClient(roundResultPayload);
}

// ==================================================
// プレイ画面 (主役 / 予想側 共通)
// ==================================================

function onRoundStartClient(roundInfo) {
  currentRoundInfo = roundInfo;
  currentTurnNumber = 1;
  openedCardsMap = {};
  currentTurnRevealPayload = null;
  currentRoundResultPayload = null;
  isMyActionSubmitted = false;

  hostAssignments = roundInfo.items.map(() => WORD_ROLES.NORMAL);
  hostReasons = roundInfo.items.map(() => '');
  guesserSelectedIndex = null;
  guesserIsBoost = false;
  if (inputGuesserComment) {
    inputGuesserComment.value = '';
    inputGuesserComment.disabled = false;
  }

  const mode = roundInfo.gameMode || GAME_MODES.SURVIVAL;
  const meta = GAME_MODE_META[mode] || GAME_MODE_META[GAME_MODES.SURVIVAL];

  playingRoundBadge.textContent = `ROUND ${roundInfo.roundNumber} / ${roundInfo.totalRounds}`;
  if (playingTurnBadge) {
    playingTurnBadge.style.display = mode === GAME_MODES.SURVIVAL ? 'inline-flex' : 'none';
    playingTurnBadge.textContent = 'TURN 1';
  }
  if (playingModeBadge) {
    playingModeBadge.textContent = meta.shortName;
  }
  playingHostBadge.textContent = `👑 主役: ${roundInfo.roundHostName}`;
  playingThemeTitle.textContent = roundInfo.theme;
  playingThemeCreator.textContent = `💡 出題者: ${roundInfo.creatorName}`;

  if (roundInfo.searchPrefix) {
    playingSearchPrefixBadge.style.display = 'inline-flex';
    playingSearchPrefixText.textContent = roundInfo.searchPrefix;
  } else {
    playingSearchPrefixBadge.style.display = 'none';
  }

  renderPlayingTurnState();
  if (hostPlayingControls) {
    hostPlayingControls.style.display = currentRole === 'host' ? 'block' : 'none';
  }

  showScreen('playing');
}

function onTurnStartClient(turnPayload) {
  if (!currentRoundInfo || !turnPayload) return;
  currentTurnNumber = turnPayload.turnNumber || (currentTurnNumber + 1);
  openedCardsMap = {};
  (turnPayload.openedCards || []).forEach((c) => {
    openedCardsMap[c.itemIndex] = c.role;
  });

  guesserSelectedIndex = null;
  guesserIsBoost = false;
  if (inputGuesserComment) {
    inputGuesserComment.value = '';
    inputGuesserComment.disabled = false;
  }
  const isRoundHost = currentRoundInfo.roundHostId === myPeerId;
  // ターン2以降の主役は設定変更不可の観戦モード（自動提出済み扱い）
  isMyActionSubmitted = isRoundHost;

  if (playingTurnBadge) playingTurnBadge.textContent = `TURN ${currentTurnNumber}`;
  renderPlayingTurnState();
  showScreen('playing');
}

function renderPlayingTurnState() {
  if (!currentRoundInfo) return;
  const isRoundHost = currentRoundInfo.roundHostId === myPeerId;
  const isFirstTurn = currentTurnNumber === 1;
  const mode = currentRoundInfo.gameMode || GAME_MODES.SURVIVAL;

  if (isRoundHost) {
    playingRoleBanner.className = 'role-action-banner role-host';
    if (isFirstTurn) {
      playingRoleMainText.textContent = mode === GAME_MODES.HUNTER
        ? 'あなたが主役です！相手に当てられないよう地雷を隠してください！'
        : 'あなたが主役です！地雷と好きなワードを仕込んでください！';
      playingRoleSubText.textContent = '地雷は1個以上必須（全部地雷はNG）。好きは0個でもOK！個数は相手に非公開です。';
    } else {
      playingRoleMainText.textContent = `👑 ターン ${currentTurnNumber} 観戦中！`;
      playingRoleSubText.textContent = 'みんながあなたの地雷を避けきれるか見守りましょう！';
    }
    hostSetupPanel.style.display = 'block';
    guesserPickPanel.style.display = 'none';
    renderHostWordGrid();
  } else {
    playingRoleBanner.className = 'role-action-banner role-guesser';
    if (mode === GAME_MODES.HUNTER) {
      playingRoleMainText.textContent = `🎯 地雷当て！${currentRoundInfo.roundHostName} さんの「💣 地雷」を当てろ！`;
      playingRoleSubText.textContent = '主役の地雷を当てれば高得点！逆に「💖 好き」を選ぶと大減点！';
    } else if (mode === GAME_MODES.QUICK) {
      playingRoleMainText.textContent = `⚡ 高速1ターン勝負！${currentRoundInfo.roundHostName} さんの地雷を避けろ！`;
      playingRoleSubText.textContent = '自信があるなら「🔥 好きな奴倍率ボタン」をONにして一発高得点を狙おう！';
    } else if (isFirstTurn) {
      playingRoleMainText.textContent = `${currentRoundInfo.roundHostName} さんの地雷を避けてワードを1つ選べ！`;
      playingRoleSubText.textContent = '選ばれたワードだけが開き、地雷がなければ次ターンへ続行します！';
    } else {
      const remainingCount = currentRoundInfo.items.length - Object.keys(openedCardsMap).length;
      playingRoleMainText.textContent = `🔥 サバイバル続行！ターン ${currentTurnNumber}（残り ${remainingCount} 枚）`;
      playingRoleSubText.textContent = 'まだ開いていないワードから1つ選べ！（残りが地雷だけになれば完全クリア！）';
    }
    hostSetupPanel.style.display = 'none';
    guesserPickPanel.style.display = 'block';
    updateBoostUI();
    renderGuesserWordGrid();
  }

  updateSubmitControlsUI();
}

function renderHostWordGrid() {
  if (!hostWordGrid || !currentRoundInfo) return;
  hostWordGrid.innerHTML = '';

  const isImage = currentRoundInfo.imageMode === 'image';
  const itemImages = currentRoundInfo.itemImages || {};

  currentRoundInfo.items.forEach((word, idx) => {
    const role = hostAssignments[idx] || WORD_ROLES.NORMAL;
    const isAlreadyOpened = Object.prototype.hasOwnProperty.call(openedCardsMap, idx);
    const card = document.createElement('div');
    card.className = `word-choice-card host-role-${role}`;
    if (isMyActionSubmitted) card.classList.add('is-locked');
    if (isAlreadyOpened) card.classList.add('is-already-opened');

    // ヘッダー行（現在の役割バッジ＋検索）
    const headerRow = document.createElement('div');
    headerRow.className = 'word-card-header-row';
    const badge = document.createElement('span');
    badge.className = 'word-card-badge';
    const roleLabel = role === WORD_ROLES.MINE ? '💣 地雷' : role === WORD_ROLES.FAVORITE ? '💖 好き' : '⚪ 普通';
    badge.textContent = isAlreadyOpened ? `${roleLabel} (公開済)` : roleLabel;

    const searchBtn = document.createElement('button');
    searchBtn.type = 'button';
    searchBtn.className = 'word-card-search-btn';
    searchBtn.textContent = '🔍';
    searchBtn.title = '画像検索';
    searchBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const q = currentRoundInfo.searchPrefix ? `${currentRoundInfo.searchPrefix} ${word}` : word;
      openImageSearchWindow(q);
    });

    headerRow.appendChild(badge);
    headerRow.appendChild(searchBtn);
    card.appendChild(headerRow);

    if (isImage) {
      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'word-card-thumb-wrap';
      if (isSafeImageUrl(itemImages[word])) {
        const img = document.createElement('img');
        img.src = itemImages[word];
        img.alt = word;
        img.className = 'word-card-thumb';
        thumbWrap.appendChild(img);
      } else {
        const ph = document.createElement('div');
        ph.className = 'word-card-thumb-placeholder';
        ph.textContent = '🖼️';
        thumbWrap.appendChild(ph);
      }
      card.appendChild(thumbWrap);
    }

    const title = document.createElement('div');
    title.className = 'word-card-title';
    title.textContent = word;
    card.appendChild(title);

    // 3択クイックボタン (誤操作防止 & スマホ操作最適化)
    const quickBtns = document.createElement('div');
    quickBtns.className = 'host-role-quick-btns';

    const rolesMeta = [
      { key: WORD_ROLES.MINE, label: '💣地雷', activeCls: 'active-mine' },
      { key: WORD_ROLES.NORMAL, label: '⚪普通', activeCls: 'active-normal' },
      { key: WORD_ROLES.FAVORITE, label: '💖好き', activeCls: 'active-favorite' }
    ];

    rolesMeta.forEach((rm) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn-role-mini ${role === rm.key ? rm.activeCls : ''}`;
      b.textContent = rm.label;
      b.disabled = isMyActionSubmitted;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isMyActionSubmitted) return;
        hostAssignments[idx] = rm.key;
        renderHostWordGrid();
        updateSubmitControlsUI();
      });
      quickBtns.appendChild(b);
    });

    card.appendChild(quickBtns);

    if (role === WORD_ROLES.MINE || role === WORD_ROLES.FAVORITE) {
      const reasonWrap = document.createElement('div');
      reasonWrap.className = 'host-reason-input-wrap';
      const reasonInput = document.createElement('input');
      reasonInput.type = 'text';
      reasonInput.className = 'host-reason-input';
      reasonInput.maxLength = MAX_REASON_LENGTH;
      reasonInput.placeholder = role === WORD_ROLES.MINE
        ? '💣 地雷の理由メモ (任意)'
        : '💖 好きな理由メモ (任意)';
      reasonInput.value = hostReasons[idx] || '';
      reasonInput.disabled = isMyActionSubmitted;

      ['click', 'mousedown', 'keydown'].forEach((evtName) => {
        reasonInput.addEventListener(evtName, (e) => e.stopPropagation());
      });
      reasonInput.addEventListener('input', (e) => {
        hostReasons[idx] = e.target.value;
      });
      reasonWrap.appendChild(reasonInput);
      card.appendChild(reasonWrap);
    }

    // カード本体クリックでも循環切替
    card.addEventListener('click', () => {
      if (isMyActionSubmitted) return;
      const cur = hostAssignments[idx];
      hostAssignments[idx] =
        cur === WORD_ROLES.NORMAL ? WORD_ROLES.MINE :
        cur === WORD_ROLES.MINE ? WORD_ROLES.FAVORITE : WORD_ROLES.NORMAL;
      renderHostWordGrid();
      updateSubmitControlsUI();
    });

    hostWordGrid.appendChild(card);
  });

  // カウント更新
  const valRes = validateHostAssignments(currentRoundInfo.items.length, hostAssignments);
  hostMineCountEl.textContent = String(valRes.mineCount);
  hostFavCountEl.textContent = String(valRes.favoriteCount);
  hostNormalCountEl.textContent = String(valRes.normalCount);

  if (valRes.valid) {
    hostValidationHint.textContent = '✅ 設定OK！ 送信ボタンを押して確定してください。';
    hostValidationHint.classList.add('is-valid');
  } else {
    hostValidationHint.textContent = `⚠️ ${valRes.reason}`;
    hostValidationHint.classList.remove('is-valid');
  }
}

function updateBoostUI() {
  if (!boostControlPanel || !btnBoostToggle) return;
  const mode = (currentRoundInfo && currentRoundInfo.gameMode) || GAME_MODES.SURVIVAL;
  const meta = GAME_MODE_META[mode] || GAME_MODE_META[GAME_MODES.SURVIVAL];
  const modeRules = SCORING_RULES_BY_MODE[mode] || SCORING_RULES_BY_MODE[GAME_MODES.SURVIVAL];
  const rules = guesserIsBoost ? modeRules.boost : modeRules.normal;

  boostControlPanel.classList.toggle('is-boost-on', guesserIsBoost);
  btnBoostToggle.setAttribute('aria-pressed', guesserIsBoost ? 'true' : 'false');
  btnBoostToggle.disabled = isMyActionSubmitted;

  const titleEl = btnBoostToggle.querySelector('.boost-title');
  if (titleEl) {
    titleEl.innerHTML = '';
    titleEl.appendChild(document.createTextNode(`${meta.boostButtonTitle}：`));
    const strong = document.createElement('strong');
    strong.id = 'boost-state-label';
    strong.textContent = guesserIsBoost ? 'ON 🔥 (ハイリスク・ハイリターン！)' : 'OFF (通常モード)';
    titleEl.appendChild(strong);
  }

  boostSubLabel.textContent = guesserIsBoost ? meta.boostOnSub : meta.boostOffSub;

  if (mode === GAME_MODES.HUNTER) {
    payoutFavVal.parentElement.firstChild.textContent = '💣地雷(目標): ';
    payoutFavVal.textContent = `+${rules.mine}`;
    payoutNormalVal.parentElement.firstChild.textContent = '⚪普通: ';
    payoutNormalVal.textContent = `${rules.normal}`;
    payoutMineVal.parentElement.firstChild.textContent = '💖好き(逆地雷): ';
    payoutMineVal.textContent = `${rules.favorite}`;
  } else {
    payoutFavVal.parentElement.firstChild.textContent = '💖好き: ';
    payoutFavVal.textContent = `+${rules.favorite}`;
    payoutNormalVal.parentElement.firstChild.textContent = '⚪普通: ';
    payoutNormalVal.textContent = rules.normal > 0 ? `+${rules.normal}` : '0 (空振り)';
    payoutMineVal.parentElement.firstChild.textContent = '💣地雷: ';
    payoutMineVal.textContent = `${rules.mine}`;
  }
}

function renderGuesserWordGrid() {
  if (!guesserWordGrid || !currentRoundInfo) return;
  guesserWordGrid.innerHTML = '';
  if (inputGuesserComment) {
    inputGuesserComment.disabled = isMyActionSubmitted;
  }

  const isImage = currentRoundInfo.imageMode === 'image';
  const itemImages = currentRoundInfo.itemImages || {};

  currentRoundInfo.items.forEach((word, idx) => {
    const isAlreadyOpened = Object.prototype.hasOwnProperty.call(openedCardsMap, idx);
    const openedRole = openedCardsMap[idx];
    const isSelected = !isAlreadyOpened && guesserSelectedIndex === idx;

    const card = document.createElement('div');
    card.className = 'word-choice-card';
    if (isAlreadyOpened) {
      card.classList.add('is-already-opened', `role-${openedRole}`);
    } else if (isSelected) {
      card.classList.add('is-selected');
      if (guesserIsBoost) card.classList.add('is-boosted');
    }
    if (isMyActionSubmitted) card.classList.add('is-locked');

    const headerRow = document.createElement('div');
    headerRow.className = 'word-card-header-row';
    const badge = document.createElement('span');
    badge.className = 'word-card-badge';
    if (isAlreadyOpened) {
      badge.textContent = openedRole === WORD_ROLES.FAVORITE ? '💖 公開済(好き)' : '✅ 公開済(普通)';
    } else {
      badge.textContent = isSelected
        ? (guesserIsBoost ? '🔥 倍率ONで選択中' : '🎯 選択中')
        : `#${idx + 1}`;
    }

    const searchBtn = document.createElement('button');
    searchBtn.type = 'button';
    searchBtn.className = 'word-card-search-btn';
    searchBtn.textContent = '🔍';
    searchBtn.title = '画像検索';
    searchBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const q = currentRoundInfo.searchPrefix ? `${currentRoundInfo.searchPrefix} ${word}` : word;
      openImageSearchWindow(q);
    });

    headerRow.appendChild(badge);
    headerRow.appendChild(searchBtn);
    card.appendChild(headerRow);

    if (isImage) {
      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'word-card-thumb-wrap';
      if (isSafeImageUrl(itemImages[word])) {
        const img = document.createElement('img');
        img.src = itemImages[word];
        img.alt = word;
        img.className = 'word-card-thumb';
        thumbWrap.appendChild(img);
      } else {
        const ph = document.createElement('div');
        ph.className = 'word-card-thumb-placeholder';
        ph.textContent = '🖼️';
        thumbWrap.appendChild(ph);
      }
      card.appendChild(thumbWrap);
    }

    const title = document.createElement('div');
    title.className = 'word-card-title';
    title.textContent = word;
    card.appendChild(title);

    card.addEventListener('click', () => {
      if (isMyActionSubmitted || isAlreadyOpened) return;
      guesserSelectedIndex = idx;
      renderGuesserWordGrid();
      updateSubmitControlsUI();
    });

    guesserWordGrid.appendChild(card);
  });
}

function updateSubmitControlsUI() {
  if (!currentRoundInfo) return;
  const isRoundHost = currentRoundInfo.roundHostId === myPeerId;
  const isFirstTurn = currentTurnNumber === 1;

  if (isRoundHost && !isFirstTurn) {
    submitStatusMsg.textContent = '👑 主役観戦モード：他のプレイヤーの選択を待っています...';
    submitStatusMsg.style.display = 'block';
    btnSubmitAction.style.display = 'none';
    btnEditAgainAction.style.display = 'none';
    submitGuideHint.style.display = 'none';
    return;
  }

  if (isMyActionSubmitted) {
    submitStatusMsg.textContent = '送信完了！ 他のプレイヤーの選択を待っています...';
    submitStatusMsg.style.display = 'block';
    btnSubmitAction.style.display = 'none';
    btnEditAgainAction.style.display = 'block';
    submitGuideHint.style.display = 'none';
    return;
  }

  submitStatusMsg.style.display = 'none';
  btnSubmitAction.style.display = 'block';
  btnEditAgainAction.style.display = 'none';
  submitGuideHint.style.display = 'block';

  if (isRoundHost) {
    const valRes = validateHostAssignments(currentRoundInfo.items.length, hostAssignments);
    btnSubmitAction.disabled = !valRes.valid;
    btnSubmitAction.textContent = '✅ この地雷・好き設定で確定して送信';
    submitGuideHint.textContent = valRes.valid
      ? '準備完了！送信すると待機状態になります。'
      : valRes.reason;
  } else {
    const hasSelection = guesserSelectedIndex !== null;
    btnSubmitAction.disabled = !hasSelection;
    btnSubmitAction.textContent = guesserIsBoost
      ? '🔥 倍率ONでこのワードに賭ける！'
      : '✅ このワードを選んで送信';
    submitGuideHint.textContent = hasSelection
      ? `選択中: 「${currentRoundInfo.items[guesserSelectedIndex]}」(${guesserIsBoost ? '好きな奴倍率ON 🔥' : '通常'})`
      : 'ワードを1つ選択すると送信できます。';
  }
}

function renderSubmissionStatusList(statusList) {
  if (!submissionPlayersList || !submissionCountBadge) return;
  submissionPlayersList.innerHTML = '';

  const activeList = statusList.filter((s) => !s.isDisconnected);
  const doneCount = activeList.filter((s) => s.submitted).length;
  submissionCountBadge.textContent = `${doneCount} / ${activeList.length} 人 提出完了`;

  statusList.forEach((s) => {
    const chip = document.createElement('span');
    chip.className = 'sub-player-chip';
    if (s.submitted) chip.classList.add('is-done');
    if (s.isDisconnected) chip.classList.add('is-disconnected');

    const roleTag = s.isRoundHost ? '👑' : '👤';
    const stateTag = s.isDisconnected ? ' (切断)' : s.submitted ? ' ✅' : ' ⏳';
    chip.textContent = `${roleTag} ${s.name}${stateTag}`;
    submissionPlayersList.appendChild(chip);
  });
}

// ==================================================
// リビール & 結果表示 (クライアント共通)
// ==================================================

function initRevealManagersIfNeeded() {
  if (!mineRevealManager) {
    mineRevealManager = new MineRevealManager({
      confettiCanvas: revealConfettiCanvas,
      onBroadcastStep: (stepPayload) => {
        if (currentRole === 'host') {
          hostPeer.revealCard(stepPayload);
        } else {
          guestPeer.sendRevealCard(stepPayload);
        }
      },
      onGoResult: () => {
        if (currentRole === 'host') {
          onRevealAdvanceHost();
        } else {
          guestPeer.sendRevealFinish();
        }
      }
    });

    mineRevealManager.bindElements({
      stageEl: revealStageContainer,
      gridEl: revealWordGrid,
      announcerBanner: revealAnnouncerBanner,
      announcerIcon: revealAnnouncerIcon,
      announcerText: revealAnnouncerText,
      controlsEl: revealHostControls,
      guestControlsEl: revealGuestControls,
      hostNoticeEl: revealHostNotice,
      hostNoticeNameEl: revealNoticeHostName,
      btnNext: btnRevealNext,
      btnSkip: btnRevealSkip,
      finishedCard: revealFinishedActionCard,
      finishedIconEl: revealFinishedIcon,
      finishedTextEl: revealFinishedText,
      finishedGuestWaitEl: revealFinishedGuestWait,
      btnGoResult: btnRevealGoResult,
      flashOverlay: revealFlashOverlay
    });
  }

  if (!finalRevealManager) {
    finalRevealManager = new FinalRevealManager({
      confettiCanvas: finalConfettiCanvas,
      onFinished: () => {
        if (currentRole === 'host') {
          hostPeer.backToLobby();
          onBackToLobbyClient();
        }
      },
      onBroadcastStep: (stepPayload) => {
        if (currentRole === 'host') {
          hostPeer.finalRevealStep(stepPayload);
        }
      }
    });

    finalRevealManager.bindElements({
      listEl: finalStandingsList,
      announcerBanner: finalRevealAnnouncerBanner,
      announcerIcon: finalRevealAnnouncerIcon,
      announcerText: finalRevealAnnouncerText,
      hostControlsEl: finalRevealHostControls,
      guestControlsEl: finalRevealGuestControls,
      rankPickersEl: finalRankPickers,
      btnNext: btnFinalRevealNext,
      btnSkip: btnFinalRevealSkip,
      finishedCard: finalRevealFinishedCard,
      btnBackLobby: btnFinalBackLobby,
      totalRoundsEl: finalRevealTotalRounds,
      winnerMsgEl: finalRevealWinnerText,
      awardsSectionEl: finalAwardsSection,
      awardsGridEl: finalAwardsGrid
    });
  }
}

function onRevealStartClient(turnRevealPayload) {
  currentTurnRevealPayload = turnRevealPayload;
  initRevealManagersIfNeeded();

  const mode = turnRevealPayload.gameMode || GAME_MODES.SURVIVAL;
  const meta = GAME_MODE_META[mode] || GAME_MODE_META[GAME_MODES.SURVIVAL];

  revealRoundBadge.textContent = `ROUND ${turnRevealPayload.roundNumber} / ${turnRevealPayload.totalRounds}`;
  if (revealTurnBadge) {
    revealTurnBadge.style.display = mode === GAME_MODES.SURVIVAL ? 'inline-flex' : 'none';
    revealTurnBadge.textContent = `TURN ${turnRevealPayload.turnNumber || 1}`;
  }
  if (revealModeBadge) {
    revealModeBadge.textContent = meta.shortName;
  }
  revealHostNameTitle.textContent = `${turnRevealPayload.roundHostName} さんの地雷＆好き`;
  revealThemeTitle.textContent = turnRevealPayload.theme;

  const isRoundHost = turnRevealPayload.roundHostId === myPeerId;
  const isRoomHost = currentRole === 'host';
  const canControl = isRoundHost || isRoomHost;
  const isRoomHostButNotRoundHost = isRoomHost && !isRoundHost;

  mineRevealManager.initStage(turnRevealPayload, {
    canControl,
    isRoomHostButNotRoundHost,
    roundHostName: turnRevealPayload.roundHostName
  });

  showScreen('reveal');
}

function onRoundResultShowClient(roundResultPayload) {
  currentRoundResultPayload = roundResultPayload;
  showRoundResultScreen();
}

function showRoundResultScreen() {
  if (!currentRoundResultPayload) return;
  const p = currentRoundResultPayload;

  const endBadge =
    p.endReason === 'mine_hit' ? '💥 地雷爆発で即終了' :
    p.endReason === 'only_mines_left' ? '🛡️ 地雷のみ残して完全クリア' :
    p.endReason === 'hunter_end' ? '🎯 地雷当て決着' :
    p.endReason === 'quick_end' ? '⚡ 高速1ターン決着' : '終了';

  resultRoundTitle.textContent = `Round ${p.roundNumber} 結果発表！`;
  resultRoundSubtitle.textContent = `主役: ${p.roundHostName} / お題: ${p.theme}（全${p.totalTurns}ターン・${endBadge}）`;

  // 予想プレイヤーのスコア一覧
  roundScoresContainer.innerHTML = '';
  if (!p.playerResults || p.playerResults.length === 0) {
    const emptyMsg = document.createElement('p');
    emptyMsg.className = 'hint-text';
    emptyMsg.textContent = 'このラウンドの予想プレイヤーはいませんでした（ソロテストモード）。';
    roundScoresContainer.appendChild(emptyMsg);
  } else {
    p.playerResults.forEach((res) => {
      const hasDanger = (res.turns || []).some((t) => t.isDangerHit);
      const hasJackpot = (res.turns || []).some((t) => t.isJackpotHit);

      const row = document.createElement('div');
      row.className = 'score-row';
      if (hasDanger) row.classList.add('is-mine-hit');
      else if (hasJackpot) row.classList.add('is-fav-hit');

      const left = document.createElement('div');
      left.className = 'score-row-left';
      const nameEl = document.createElement('div');
      nameEl.className = 'score-row-name';
      nameEl.textContent = res.playerName;

      const historyWrap = document.createElement('div');
      historyWrap.className = 'score-history-chips';
      (res.turns || []).forEach((t) => {
        const chip = document.createElement('span');
        chip.className = 'history-turn-chip';
        if (t.isDangerHit) chip.classList.add('is-mine');
        else if (t.isJackpotHit) chip.classList.add('is-fav');
        const sign = t.score > 0 ? `+${t.score}` : `${t.score}`;
        const commentPart = t.comment ? `「${t.comment}」` : '';
        chip.textContent = `T${t.turnNumber}: ${t.chosenWord}${t.isBoost ? '🔥' : ''} (${sign})${commentPart}`;
        historyWrap.appendChild(chip);
      });

      left.appendChild(nameEl);
      left.appendChild(historyWrap);

      const right = document.createElement('div');
      right.className = 'score-row-right';
      const deltaEl = document.createElement('span');
      const sign = res.roundScore > 0 ? '+' : '';
      deltaEl.className = `score-delta ${res.roundScore > 0 ? 'plus' : res.roundScore < 0 ? 'minus' : 'zero'}`;
      deltaEl.textContent = `${sign}${res.roundScore}点`;

      right.appendChild(deltaEl);

      row.appendChild(left);
      row.appendChild(right);
      roundScoresContainer.appendChild(row);
    });
  }

  // 全ワード正体まとめボード
  resultBreakdownGrid.innerHTML = '';
  p.itemBreakdown.forEach((item) => {
    const card = document.createElement('div');
    card.className = `reveal-word-card is-revealed role-${item.role}`;

    const badge = document.createElement('div');
    badge.className = `reveal-card-status status-${item.role}`;
    const roleText =
      item.role === WORD_ROLES.MINE ? '💣 地雷' :
      item.role === WORD_ROLES.FAVORITE ? '💖 好き' : '⚪ 普通';
    badge.textContent = item.openedTurn ? `${roleText} (T${item.openedTurn}開放)` : `${roleText} (未開放)`;

    const title = document.createElement('div');
    title.className = 'reveal-card-word';
    title.textContent = item.text;

    const pickersWrap = document.createElement('div');
    pickersWrap.className = 'reveal-card-pickers';
    if (item.pickers && item.pickers.length > 0) {
      item.pickers.forEach((pk) => {
        const chip = document.createElement('span');
        chip.className = `picker-chip ${pk.isBoost ? 'picker-chip-boost' : 'picker-chip-normal'}`;
        const sign = pk.score > 0 ? `+${pk.score}` : `${pk.score}`;
        chip.textContent = `${pk.playerName} (${sign})`;
        pickersWrap.appendChild(chip);
      });
    } else {
      const none = document.createElement('span');
      none.className = 'picker-none-label';
      none.textContent = '選択者なし';
      pickersWrap.appendChild(none);
    }

    card.appendChild(badge);
    card.appendChild(title);
    card.appendChild(pickersWrap);

    if (item.reason) {
      const reasonBox = document.createElement('div');
      reasonBox.className = 'reveal-host-reason';
      reasonBox.textContent = `👑 主役の理由: 「${item.reason}」`;
      card.appendChild(reasonBox);
    }

    resultBreakdownGrid.appendChild(card);
  });

  if (currentRole === 'host') {
    resultHostControls.style.display = 'block';
    resultGuestWaiting.style.display = 'none';
    const isLastRound = currentRoundIndex + 1 >= roundPlan.length;
    btnNextAction.textContent = isLastRound
      ? '🏆 最終総合ランキング発表へ進む ➔'
      : '次のラウンドへ進む ➔';
  } else {
    resultHostControls.style.display = 'none';
    resultGuestWaiting.style.display = 'block';
  }

  showScreen('result');
}

function onFinalRevealStartClient(payload) {
  initRevealManagersIfNeeded();
  finalRevealManager.initStage(
    payload.cumulativeScores,
    payload.specialAwards,
    payload.totalRounds,
    currentRole === 'host'
  );
  showScreen('finalReveal');
}

function onBackToLobbyClient() {
  isReady = false;
  currentRoundInfo = null;
  currentTurnRevealPayload = null;
  currentRoundResultPayload = null;
  openedCardsMap = {};
  if (mineRevealManager) mineRevealManager.cleanup();
  if (finalRevealManager) finalRevealManager.cleanup();

  btnToggleReady.classList.remove('is-ready');
  btnToggleReady.textContent = '✅ このお題でReady！';
  setThemeFormDisabled(false);
  showScreen('lobby');
}

// ==================================================
// イベントリスナー登録
// ==================================================

tabBtnGuest.addEventListener('click', () => {
  tabBtnGuest.classList.add('active');
  tabBtnHost.classList.remove('active');
  panelGuestConnect.style.display = 'block';
  panelHostCreate.style.display = 'none';
});

tabBtnHost.addEventListener('click', () => {
  tabBtnHost.classList.add('active');
  tabBtnGuest.classList.remove('active');
  panelHostCreate.style.display = 'block';
  panelGuestConnect.style.display = 'none';
});

btnCreateRoom.addEventListener('click', async () => {
  const name = inputHostName.value.trim() || 'ホスト';
  myName = name;
  currentRole = 'host';
  btnCreateRoom.disabled = true;
  btnCreateRoom.textContent = '開設中...';

  hostPeer = new HostPeerManager({
    onReady: (id) => {
      myPeerId = id;
      setConnectionStatus(true, 'ホスト待機中');
      btnLeaveRoom.style.display = 'inline-flex';
      inviteLinkText.textContent = hostPeer.getInviteUrl();
      hostRoomInfo.style.display = 'block';
      btnCreateRoom.style.display = 'none';
      showToast('ルームを開設しました！招待リンクを共有してください。', 'success');
    },
    onPlayerJoin: (_peerId, pName) => {
      showToast(`${pName} さんが参加しました！`, 'success');
      renderLobbyPlayers(hostPeer.getAllPlayersList());
    },
    onPlayerLeave: (_peerId, pName) => {
      showToast(`${pName} さんが退出しました`, 'warning');
      if (screens.lobby.classList.contains('active')) {
        renderLobbyPlayers(hostPeer.getAllPlayersList());
      } else if (screens.playing.classList.contains('active') && currentRoundInfo) {
        const isFirstTurn = hostTurnNumber === 1;
        hostPeer.broadcastSubmissionStatus(currentRoundInfo.roundHostId, hostSubmittedThisRound, isFirstTurn);
        renderSubmissionStatusList(hostPeer.getSubmissionStatusList(currentRoundInfo.roundHostId, hostSubmittedThisRound, isFirstTurn));
        checkAndProceedToReveal(false);
      }
    },
    onPlayerReadyChange: () => {
      renderLobbyPlayers(hostPeer.getAllPlayersList());
    },
    onActionSubmit: (_peerId, pName) => {
      showToast(`${pName} さんが提出しました`, 'info', 1800);
      if (currentRoundInfo) {
        const isFirstTurn = hostTurnNumber === 1;
        hostPeer.broadcastSubmissionStatus(currentRoundInfo.roundHostId, hostSubmittedThisRound, isFirstTurn);
        renderSubmissionStatusList(hostPeer.getSubmissionStatusList(currentRoundInfo.roundHostId, hostSubmittedThisRound, isFirstTurn));
        checkAndProceedToReveal(false);
      }
    },
    onPlayerUnsubmit: (_peerId, pName) => {
      showToast(`${pName} さんが再編集に戻りました`, 'info', 1800);
      if (currentRoundInfo) {
        const isFirstTurn = hostTurnNumber === 1;
        hostPeer.broadcastSubmissionStatus(currentRoundInfo.roundHostId, hostSubmittedThisRound, isFirstTurn);
        renderSubmissionStatusList(hostPeer.getSubmissionStatusList(currentRoundInfo.roundHostId, hostSubmittedThisRound, isFirstTurn));
      }
    },
    onRevealCard: (payload) => {
      if (mineRevealManager) mineRevealManager.syncStepFromRemote(payload);
    },
    onRevealFinish: () => {
      onRevealAdvanceHost();
    },
    onLiveReaction: (payload) => {
      spawnFloatingReaction(payload);
    },
    onError: (err) => {
      showToast(`通信エラー: ${err.message || err}`, 'error');
      btnCreateRoom.disabled = false;
      btnCreateRoom.textContent = '👑 ルームを開設する';
    }
  });

  try {
    await hostPeer.start(name);
  } catch (e) {
    showToast(`開設失敗: ${e.message}`, 'error');
    btnCreateRoom.disabled = false;
    btnCreateRoom.textContent = '👑 ルームを開設する';
  }
});

btnCopyInvite.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(inviteLinkText.textContent);
    showToast('招待リンクをコピーしました！', 'success');
  } catch {
    showToast('コピーに失敗しました。URLを手動で選択してください。', 'warning');
  }
});

btnHostEnterLobby.addEventListener('click', () => {
  hostGameControls.style.display = 'block';
  guestWaitingPanel.style.display = 'none';
  renderLobbyPlayers(hostPeer.getAllPlayersList());
  showScreen('lobby');
});

btnJoinRoom.addEventListener('click', async () => {
  const name = inputPlayerName.value.trim();
  const hostId = inputHostId.value.trim();
  if (!name) {
    showToast('名前を入力してください', 'warning');
    return;
  }
  if (!hostId) {
    showToast('ホストのルームIDを入力してください', 'warning');
    return;
  }

  myName = name;
  currentRole = 'guest';
  btnJoinRoom.disabled = true;
  btnJoinRoom.textContent = '接続中...';

  guestPeer = new GuestPeerManager({
    onConnected: (id) => {
      myPeerId = id;
      setConnectionStatus(true, '接続中');
      btnLeaveRoom.style.display = 'inline-flex';
      hostGameControls.style.display = 'none';
      guestWaitingPanel.style.display = 'block';
      showScreen('lobby');
      showToast('ルームに参加しました！', 'success');
    },
    onLobbyStateUpdate: (players, gameMode) => {
      renderLobbyPlayers(players, gameMode);
    },
    onRoundStart: (roundInfo) => {
      onRoundStartClient(roundInfo);
    },
    onTurnStart: (turnPayload) => {
      onTurnStartClient(turnPayload);
    },
    onSubmissionStatusUpdate: (statusList) => {
      renderSubmissionStatusList(statusList);
    },
    onRevealStart: (resultPayload) => {
      onRevealStartClient(resultPayload);
    },
    onRevealCard: (payload) => {
      if (mineRevealManager) mineRevealManager.syncStepFromRemote(payload);
    },
    onRevealFinish: () => {
      showRoundResultScreen();
    },
    onRoundResultShow: (roundResultPayload) => {
      onRoundResultShowClient(roundResultPayload);
    },
    onFinalRevealStart: (payload) => {
      onFinalRevealStartClient(payload);
    },
    onFinalRevealStep: (payload) => {
      if (finalRevealManager) finalRevealManager.syncStepFromHost(payload);
    },
    onBackToLobby: () => {
      onBackToLobbyClient();
    },
    onHostDisconnected: () => {
      showToast('ホストとの接続が切断されました。', 'error', 5000);
      setConnectionStatus(false, '切断');
    },
    onKicked: (payload) => {
      alert(payload?.reason || 'ルームから追放されました。');
      window.location.href = window.location.pathname;
    },
    onSkipRound: (payload) => {
      showToast(payload?.message || 'ラウンドがスキップされました', 'warning');
    },
    onLiveReaction: (payload) => {
      spawnFloatingReaction(payload);
    },
    onError: (err) => {
      showToast(`接続エラー: ${err.message || err}`, 'error');
      btnJoinRoom.disabled = false;
      btnJoinRoom.textContent = '🎮 ルームに参加する';
    }
  });

  try {
    await guestPeer.connect(hostId, name);
  } catch (e) {
    showToast(`接続失敗: ${e.message}`, 'error');
    btnJoinRoom.disabled = false;
    btnJoinRoom.textContent = '🎮 ルームに参加する';
  }
});

btnLeaveRoom.addEventListener('click', () => {
  if (!confirm('ルームから退出しますか？')) return;
  if (hostPeer) hostPeer.destroy();
  if (guestPeer) guestPeer.destroy();
  window.location.href = window.location.pathname;
});

// ロビー操作
checkboxSkipTheme.addEventListener('change', () => {
  setThemeFormDisabled(isReady);
});

btnRandomExample.addEventListener('click', loadRandomExample);

btnAddItemField.addEventListener('click', () => {
  if (isReady) return;
  const count = itemInputsList.querySelectorAll('.item-input-row').length;
  if (count >= MAX_ITEMS) return;
  itemInputsList.appendChild(createItemInputRow(''));
  updateItemRowNumbers();
});

btnToggleBulkInput.addEventListener('click', () => {
  const isHidden = bulkInputContainer.style.display === 'none';
  bulkInputContainer.style.display = isHidden ? 'block' : 'none';
});

btnApplyBulkItems.addEventListener('click', () => {
  if (isReady) return;
  const raw = textareaBulkItems.value;
  const parsed = raw
    .split(/[\n,、]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parsed.length < MIN_ITEMS) {
    showToast(`最低${MIN_ITEMS}個以上のワードを入力してください`, 'warning');
    return;
  }
  setFormItems(parsed.slice(0, MAX_ITEMS));
  bulkInputContainer.style.display = 'none';
  showToast(`${Math.min(parsed.length, MAX_ITEMS)}個の選択肢を反映しました`, 'success');
});

btnFetchAllImages.addEventListener('click', async () => {
  if (isReady) return;
  const prefix = inputSearchPrefix ? inputSearchPrefix.value.trim() : '';
  const rows = Array.from(itemInputsList.querySelectorAll('.item-input-row'));
  const targets = rows.filter((r) => r.querySelector('.item-text-input').value.trim());
  if (targets.length === 0) {
    showToast('先に選択肢ワードを入力してください', 'warning');
    return;
  }
  btnFetchAllImages.disabled = true;
  btnFetchAllImages.textContent = '取得中...';

  let successCount = 0;
  for (const row of targets) {
    const word = row.querySelector('.item-text-input').value.trim();
    const slot = row.querySelector('.item-image-thumb-slot');
    const url = await fetchItemImage(word, prefix);
    if (url) {
      setRowImagePreview(slot, url);
      successCount++;
    }
  }

  btnFetchAllImages.disabled = false;
  btnFetchAllImages.textContent = '⚡ Wikipediaから画像を一括取得';
  showToast(`Wikipediaから ${successCount} / ${targets.length} 件の画像を取得しました`, 'success');
});

btnToggleReady.addEventListener('click', () => {
  if (!isReady) {
    const skip = checkboxSkipTheme.checked;
    let themeData = null;
    if (!skip) {
      themeData = collectMyThemeData();
      if (!themeData.theme) {
        showToast('お題タイトルを入力するか、「お題をスキップ」にチェックを入れてください', 'warning');
        return;
      }
      if (themeData.items.length < MIN_ITEMS) {
        showToast(`選択肢は最低${MIN_ITEMS}個以上入力してください`, 'warning');
        return;
      }
    }
    isReady = true;
    setThemeFormDisabled(true);
    btnToggleReady.classList.add('is-ready');
    btnToggleReady.textContent = '↩ Ready解除して編集に戻る';
    if (currentRole === 'host') {
      hostPeer.setHostReady(true, themeData);
      renderLobbyPlayers(hostPeer.getAllPlayersList());
    } else {
      guestPeer.sendReady(true, themeData);
    }
  } else {
    isReady = false;
    setThemeFormDisabled(false);
    btnToggleReady.classList.remove('is-ready');
    btnToggleReady.textContent = '✅ このお題でReady！';
    if (currentRole === 'host') {
      hostPeer.setHostReady(false, null);
      renderLobbyPlayers(hostPeer.getAllPlayersList());
    } else {
      guestPeer.sendReady(false, null);
    }
  }
});

function startGameSession() {
  if (currentRole !== 'host') return;
  hostPeer.resetSessionScores();
  roundPlan = buildRoundPlan();
  startRoundAtIndex(0);
}

btnStartGame.addEventListener('click', startGameSession);
btnForceStartGame.addEventListener('click', () => {
  if (!confirm('まだReadyでないプレイヤーがいますが、ゲームを開始しますか？')) return;
  startGameSession();
});

// プレイ画面操作
btnBoostToggle.addEventListener('click', () => {
  if (isMyActionSubmitted) return;
  guesserIsBoost = !guesserIsBoost;
  updateBoostUI();
  renderGuesserWordGrid();
  updateSubmitControlsUI();
});

btnSubmitAction.addEventListener('click', () => {
  if (!currentRoundInfo || isMyActionSubmitted) return;
  const isRoundHost = currentRoundInfo.roundHostId === myPeerId;

  let actionPayload = null;
  if (isRoundHost) {
    const valRes = validateHostAssignments(currentRoundInfo.items.length, hostAssignments);
    if (!valRes.valid) {
      showToast(valRes.reason, 'warning');
      return;
    }
    actionPayload = {
      role: 'host',
      assignments: [...hostAssignments],
      reasons: hostReasons.map((r) => (r || '').trim().slice(0, MAX_REASON_LENGTH))
    };
  } else {
    if (guesserSelectedIndex === null) {
      showToast('ワードを1つ選んでください', 'warning');
      return;
    }
    const comment = inputGuesserComment
      ? inputGuesserComment.value.trim().slice(0, MAX_COMMENT_LENGTH)
      : '';
    actionPayload = {
      role: 'guesser',
      itemIndex: guesserSelectedIndex,
      isBoost: guesserIsBoost,
      comment
    };
  }

  isMyActionSubmitted = true;
  if (isRoundHost) {
    renderHostWordGrid();
  } else {
    updateBoostUI();
    renderGuesserWordGrid();
  }
  updateSubmitControlsUI();

  if (currentRole === 'host') {
    const isFirstTurn = hostTurnNumber === 1;
    hostSubmittedThisRound = true;
    hostActionThisRound = actionPayload;
    hostPeer.broadcastSubmissionStatus(currentRoundInfo.roundHostId, true, isFirstTurn);
    renderSubmissionStatusList(hostPeer.getSubmissionStatusList(currentRoundInfo.roundHostId, true, isFirstTurn));
    checkAndProceedToReveal(false);
  } else {
    guestPeer.submitAction(actionPayload);
  }
});

btnEditAgainAction.addEventListener('click', () => {
  if (!currentRoundInfo || !isMyActionSubmitted) return;
  if (currentRoundInfo.roundHostId === myPeerId && currentTurnNumber > 1) return;
  isMyActionSubmitted = false;
  const isRoundHost = currentRoundInfo.roundHostId === myPeerId;
  if (isRoundHost) {
    renderHostWordGrid();
  } else {
    updateBoostUI();
    renderGuesserWordGrid();
  }
  updateSubmitControlsUI();

  if (currentRole === 'host') {
    const isFirstTurn = hostTurnNumber === 1;
    hostSubmittedThisRound = false;
    hostActionThisRound = null;
    hostPeer.broadcastSubmissionStatus(currentRoundInfo.roundHostId, false, isFirstTurn);
    renderSubmissionStatusList(hostPeer.getSubmissionStatusList(currentRoundInfo.roundHostId, false, isFirstTurn));
  } else {
    guestPeer.cancelSubmission();
  }
});

btnForceReveal.addEventListener('click', () => {
  if (currentRole !== 'host') return;
  checkAndProceedToReveal(true);
});

btnForceSkipRound.addEventListener('click', () => {
  if (currentRole !== 'host') return;
  if (!confirm('このラウンドをスキップして次へ進みますか？')) return;
  hostPeer.skipRound({ message: 'ホストがラウンドをスキップしました' });
  if (currentRoundIndex + 1 < roundPlan.length) {
    startRoundAtIndex(currentRoundIndex + 1);
  } else {
    triggerFinalRevealSession();
  }
});

function triggerFinalRevealSession() {
  const playerStatsList = [
    {
      peerId: hostPeer.myPeerId,
      playerName: hostPeer.myPlayerName,
      totalScore: hostPeer.myCumulativeScore,
      ...hostPeer.myStats
    },
    ...Array.from(hostPeer.players.entries()).map(([id, p]) => ({
      peerId: id,
      playerName: p.name,
      totalScore: p.cumulativeScore,
      ...(p.stats || createEmptyStats())
    }))
  ];

  const cumulativeScores = playerStatsList.map((p) => ({
    peerId: p.peerId,
    playerName: p.playerName,
    totalScore: p.totalScore
  }));
  const specialAwards = calculateSpecialAwards(playerStatsList);

  const payload = {
    cumulativeScores,
    specialAwards,
    totalRounds: roundPlan.length
  };
  hostPeer.startFinalReveal(payload);
  onFinalRevealStartClient(payload);
}

btnNextAction.addEventListener('click', () => {
  if (currentRole !== 'host') return;
  if (currentRoundIndex + 1 < roundPlan.length) {
    startRoundAtIndex(currentRoundIndex + 1);
  } else {
    triggerFinalRevealSession();
  }
});

[btnModeSurvival, btnModeQuick, btnModeHunter].forEach((btn) => {
  if (!btn) return;
  btn.addEventListener('click', () => {
    if (currentRole !== 'host' || !hostPeer) return;
    const mode = btn.dataset.mode;
    if (!GAME_MODE_META[mode]) return;
    hostPeer.setGameMode(mode);
    renderGameModeUI(mode);
    showToast(`ルールを「${GAME_MODE_META[mode].name}」に変更しました`, 'info', 2200);
  });
});

// ==================================================
// 初期化
// ==================================================

(function init() {
  loadRandomExample();
  setImageModeUI('text');
  renderReactionDock();

  const params = new URLSearchParams(window.location.search);
  const roomParam = params.get('room');
  if (roomParam && inputHostId) {
    inputHostId.value = roomParam.trim();
    tabBtnGuest.click();
    showToast('招待リンクからルームIDを読み込みました。名前を入力して参加してください！', 'info', 4000);
  }
})();
