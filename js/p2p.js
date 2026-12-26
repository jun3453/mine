/**
 * P2P 通信管理 (PeerJS v1.5.x) - mine
 */

export const PACKET_TYPES = {
  GUEST_JOIN: 'GUEST_JOIN',
  LOBBY_STATE: 'LOBBY_STATE',
  PLAYER_READY: 'PLAYER_READY',
  START_ROUND: 'START_ROUND',
  START_TURN: 'START_TURN',
  SUBMIT_ACTION: 'SUBMIT_ACTION',
  CANCEL_SUBMISSION: 'CANCEL_SUBMISSION',
  SUBMISSION_STATUS: 'SUBMISSION_STATUS',
  START_REVEAL: 'START_REVEAL',
  REVEAL_CARD: 'REVEAL_CARD',
  REVEAL_FINISH: 'REVEAL_FINISH',
  SHOW_ROUND_RESULT: 'SHOW_ROUND_RESULT',
  START_FINAL_REVEAL: 'START_FINAL_REVEAL',
  FINAL_REVEAL_STEP: 'FINAL_REVEAL_STEP',
  BACK_TO_LOBBY: 'BACK_TO_LOBBY',
  KICK_PLAYER: 'KICK_PLAYER',
  SKIP_ROUND: 'SKIP_ROUND',
  LIVE_REACTION: 'LIVE_REACTION'
};

export function createEmptyStats() {
  return {
    mineHits: 0,
    safeHits: 0,
    hunterHits: 0,
    roundsGuessed: 0
  };
}

export async function ensurePeerJS() {
  if (window.Peer) return window.Peer;

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
    script.onload = () => resolve(window.Peer);
    script.onerror = () => reject(new Error('PeerJSの読み込みに失敗しました'));
    document.head.appendChild(script);
  });
}

/**
 * ホスト側P2Pマネージャー
 */
export class HostPeerManager {
  constructor({
    onReady,
    onPlayerJoin,
    onPlayerLeave,
    onPlayerReadyChange,
    onActionSubmit,
    onPlayerUnsubmit,
    onRevealCard,
    onRevealFinish,
    onLiveReaction,
    onError
  }) {
    this.onReady = onReady;
    this.onPlayerJoin = onPlayerJoin;
    this.onPlayerLeave = onPlayerLeave;
    this.onPlayerReadyChange = onPlayerReadyChange;
    this.onActionSubmit = onActionSubmit;
    this.onPlayerUnsubmit = onPlayerUnsubmit;
    this.onRevealCard = onRevealCard;
    this.onRevealFinish = onRevealFinish;
    this.onLiveReaction = onLiveReaction;
    this.onError = onError;

    this.peer = null;
    this.myPeerId = null;
    this.myPlayerName = 'ホスト';
    this.myReady = false;
    this.myThemeData = null; // { theme, items, imageMode, searchPrefix, itemImages }
    this.myCumulativeScore = 0;
    this.myStats = createEmptyStats();
    this.gameMode = 'survival';

    // Map<peerId, { name, conn, isReady, themeData, submitted, action, cumulativeScore, stats }>
    this.players = new Map();
  }

  async start(hostPlayerName) {
    this.myPlayerName = hostPlayerName;
    await ensurePeerJS();

    this.peer = new window.Peer();

    this.peer.on('open', (id) => {
      this.myPeerId = id;
      console.log('[Host] Peer ready. ID:', id);
      if (this.onReady) this.onReady(id);
    });

    this.peer.on('connection', (conn) => {
      this.handleIncomingConnection(conn);
    });

    this.peer.on('error', (err) => {
      console.error('[Host] Peer error:', err);
      if (this.onError) this.onError(err);
    });
  }

  handleIncomingConnection(conn) {
    const peerId = conn.peer;

    conn.on('open', () => {
      console.log('[Host] ゲスト接続確立:', peerId);
    });

    conn.on('data', (data) => {
      try {
        const packet = typeof data === 'string' ? JSON.parse(data) : data;
        this.handlePacket(peerId, conn, packet);
      } catch (e) {
        console.error('[Host] パケットパースエラー:', e, data);
      }
    });

    const handleDisconnect = () => {
      console.log('[Host] ゲスト切断検知:', peerId);
      const player = this.players.get(peerId);
      if (!player) return;
      this.players.delete(peerId);
      this.broadcastLobbyState();
      if (this.onPlayerLeave) {
        this.onPlayerLeave(peerId, player.name || 'Unknown');
      }
    };

    conn.on('close', handleDisconnect);
    conn.on('error', (err) => {
      console.warn('[Host] 接続エラー検知:', peerId, err);
      handleDisconnect();
    });
  }

  handlePacket(peerId, conn, packet) {
    if (!packet || !packet.type) return;

    switch (packet.type) {
      case PACKET_TYPES.GUEST_JOIN: {
        const name = (packet.payload && packet.payload.name) ? packet.payload.name.trim() : 'ゲスト';
        this.players.set(peerId, {
          name,
          conn,
          isReady: false,
          themeData: null,
          submitted: false,
          action: null,
          cumulativeScore: 0,
          stats: createEmptyStats()
        });
        console.log(`[Host] プレイヤー参加: ${name} (${peerId})`);
        this.broadcastLobbyState();
        if (this.onPlayerJoin) this.onPlayerJoin(peerId, name);
        break;
      }

      case PACKET_TYPES.PLAYER_READY: {
        const player = this.players.get(peerId);
        if (player) {
          player.isReady = Boolean(packet.payload && packet.payload.isReady);
          player.themeData = (packet.payload && packet.payload.themeData) || null;
          this.broadcastLobbyState();
          if (this.onPlayerReadyChange) this.onPlayerReadyChange(peerId, player.isReady);
        }
        break;
      }

      case PACKET_TYPES.SUBMIT_ACTION: {
        const player = this.players.get(peerId);
        if (player) {
          player.submitted = true;
          player.action = packet.payload || null;
          if (this.onActionSubmit) this.onActionSubmit(peerId, player.name, player.action);
        }
        break;
      }

      case PACKET_TYPES.CANCEL_SUBMISSION: {
        const player = this.players.get(peerId);
        if (player) {
          player.submitted = false;
          player.action = null;
          if (this.onPlayerUnsubmit) this.onPlayerUnsubmit(peerId, player.name);
        }
        break;
      }

      case PACKET_TYPES.REVEAL_CARD: {
        this.broadcast(PACKET_TYPES.REVEAL_CARD, packet.payload);
        if (this.onRevealCard) this.onRevealCard(packet.payload);
        break;
      }

      case PACKET_TYPES.REVEAL_FINISH: {
        if (this.onRevealFinish) this.onRevealFinish();
        break;
      }

      case PACKET_TYPES.LIVE_REACTION: {
        if (packet.payload) {
          this.broadcastExcept(peerId, PACKET_TYPES.LIVE_REACTION, packet.payload);
          if (this.onLiveReaction) this.onLiveReaction(packet.payload);
        }
        break;
      }
    }
  }

  getSubmissionStatusList(roundHostId, hostSubmitted, roundPhase = 'guesser_pick') {
    const isRoomHostRoundHost = this.myPeerId === roundHostId;
    const isHostSetup = roundPhase === 'host_setup';
    const list = [];

    const addEntry = (id, name, submitted, isRH, isHost, isDisconnected) => {
      if (isHostSetup) {
        if (!isRH) return;
        list.push({
          id,
          name,
          submitted: Boolean(submitted),
          isRoundHost: true,
          isHost,
          isDisconnected
        });
      } else {
        list.push({
          id,
          name,
          submitted: isRH ? true : Boolean(submitted),
          isRoundHost: isRH,
          isHost,
          isDisconnected
        });
      }
    };

    addEntry(this.myPeerId, this.myPlayerName, hostSubmitted, isRoomHostRoundHost, true, false);
    for (const [peerId, p] of this.players.entries()) {
      const isDisconnected = Boolean(p.conn && !p.conn.open);
      addEntry(peerId, p.name, p.submitted, peerId === roundHostId, false, isDisconnected);
    }
    return list;
  }

  broadcastSubmissionStatus(roundHostId, hostSubmitted, roundPhase = 'guesser_pick') {
    const list = this.getSubmissionStatusList(roundHostId, hostSubmitted, roundPhase);
    this.broadcast(PACKET_TYPES.SUBMISSION_STATUS, { statusList: list });
    return list;
  }

  hasActiveGuessers(roundHostId) {
    if (this.myPeerId !== roundHostId) return true;
    for (const p of this.players.values()) {
      if (!p.conn || p.conn.open) return true;
    }
    return false;
  }

  setHostReady(isReady, themeData) {
    this.myReady = isReady;
    this.myThemeData = themeData;
    this.broadcastLobbyState();
  }

  getAllPlayersList() {
    const list = [
      {
        id: this.myPeerId,
        name: this.myPlayerName,
        isReady: this.myReady,
        isHost: true
      }
    ];
    for (const [peerId, p] of this.players.entries()) {
      list.push({
        id: peerId,
        name: p.name,
        isReady: p.isReady,
        isHost: false
      });
    }
    return list;
  }

  isEveryoneReady() {
    if (!this.myReady) return false;
    if (this.players.size === 0) return true;
    for (const p of this.players.values()) {
      if (!p.isReady) return false;
    }
    return true;
  }

  collectAllSubmittedThemes() {
    const themes = [];
    if (this.myThemeData && this.myThemeData.theme) {
      themes.push({
        creatorId: this.myPeerId,
        creatorName: this.myPlayerName,
        ...this.myThemeData
      });
    }
    for (const [peerId, p] of this.players.entries()) {
      if (p.themeData && p.themeData.theme) {
        themes.push({
          creatorId: peerId,
          creatorName: p.name,
          ...p.themeData
        });
      }
    }
    return themes;
  }

  setGameMode(mode) {
    this.gameMode = mode || 'survival';
    this.broadcastLobbyState();
  }

  broadcastLobbyState() {
    const list = this.getAllPlayersList();
    this.broadcast(PACKET_TYPES.LOBBY_STATE, { players: list, gameMode: this.gameMode });
  }

  broadcast(type, payload = null) {
    const packet = JSON.stringify({ type, payload });
    for (const [peerId, player] of this.players.entries()) {
      if (player.conn && player.conn.open) {
        try {
          player.conn.send(packet);
        } catch (e) {
          console.warn(`[Host] 送信失敗 (${peerId}):`, e);
        }
      }
    }
  }

  broadcastExcept(excludePeerId, type, payload = null) {
    const packet = JSON.stringify({ type, payload });
    for (const [peerId, player] of this.players.entries()) {
      if (peerId === excludePeerId) continue;
      if (player.conn && player.conn.open) {
        try {
          player.conn.send(packet);
        } catch (e) {
          console.warn(`[Host] 中継送信失敗 (${peerId}):`, e);
        }
      }
    }
  }

  sendLiveReaction(payload) {
    this.broadcast(PACKET_TYPES.LIVE_REACTION, payload);
  }

  startRound(roundInfo) {
    for (const player of this.players.values()) {
      player.submitted = false;
      player.action = null;
    }
    this.broadcast(PACKET_TYPES.START_ROUND, roundInfo);
  }

  startTurn(turnPayload) {
    for (const player of this.players.values()) {
      player.submitted = false;
      player.action = null;
    }
    this.broadcast(PACKET_TYPES.START_TURN, turnPayload);
  }

  showRoundResult(roundResultPayload) {
    this.broadcast(PACKET_TYPES.SHOW_ROUND_RESULT, roundResultPayload);
  }

  startReveal(resultPayload) {
    this.broadcast(PACKET_TYPES.START_REVEAL, resultPayload);
  }

  revealCard(stepPayload) {
    this.broadcast(PACKET_TYPES.REVEAL_CARD, stepPayload);
  }

  revealFinish() {
    this.broadcast(PACKET_TYPES.REVEAL_FINISH, null);
  }

  startFinalReveal(payload) {
    this.broadcast(PACKET_TYPES.START_FINAL_REVEAL, payload);
  }

  finalRevealStep(stepPayload) {
    this.broadcast(PACKET_TYPES.FINAL_REVEAL_STEP, stepPayload);
  }

  resetSessionScores() {
    this.myCumulativeScore = 0;
    this.myStats = createEmptyStats();
    for (const player of this.players.values()) {
      player.cumulativeScore = 0;
      player.stats = createEmptyStats();
    }
  }

  backToLobby() {
    this.myReady = false;
    this.resetSessionScores();
    for (const player of this.players.values()) {
      player.isReady = false;
      player.submitted = false;
      player.action = null;
    }
    this.broadcast(PACKET_TYPES.BACK_TO_LOBBY, null);
    this.broadcastLobbyState();
  }

  kickPlayer(peerId, reason = 'ホストによりキックされました') {
    const player = this.players.get(peerId);
    if (!player) return null;

    if (player.conn && player.conn.open) {
      try {
        player.conn.send(JSON.stringify({
          type: PACKET_TYPES.KICK_PLAYER,
          payload: { reason }
        }));
      } catch (e) {
        console.warn(`[Host] キック通知送信失敗 (${peerId}):`, e);
      }
      setTimeout(() => {
        try {
          player.conn.close();
        } catch (e) {}
      }, 100);
    }

    const kickedName = player.name;
    this.players.delete(peerId);
    this.broadcastLobbyState();
    return { peerId, name: kickedName };
  }

  skipRound(payload) {
    this.broadcast(PACKET_TYPES.SKIP_ROUND, payload);
  }

  areAllSubmissionsReceived(hostSubmitted, roundHostId = null, roundPhase = 'guesser_pick') {
    const isRoomHostRoundHost = this.myPeerId === roundHostId;
    if (roundPhase === 'host_setup') {
      if (isRoomHostRoundHost) return Boolean(hostSubmitted);
      const rh = this.players.get(roundHostId);
      return Boolean(rh && rh.submitted);
    }

    if (!isRoomHostRoundHost && !hostSubmitted) {
      return false;
    }
    for (const [peerId, p] of this.players.entries()) {
      if (p.conn && !p.conn.open) {
        console.warn(`[Host] プレイヤー ${p.name} (${peerId}) は切断中のため提出チェック対象外`);
        continue;
      }
      if (peerId === roundHostId) {
        continue;
      }
      if (!p.submitted) return false;
    }
    return true;
  }

  getInviteUrl() {
    if (!this.myPeerId) return '';
    return `${window.location.origin}${window.location.pathname}?room=${this.myPeerId}`;
  }

  destroy() {
    if (this.peer) this.peer.destroy();
  }
}

/**
 * ゲスト側P2Pマネージャー
 */
export class GuestPeerManager {
  constructor({
    onConnected,
    onLobbyStateUpdate,
    onRoundStart,
    onTurnStart,
    onSubmissionStatusUpdate,
    onRevealStart,
    onRevealCard,
    onRevealFinish,
    onRoundResultShow,
    onFinalRevealStart,
    onFinalRevealStep,
    onBackToLobby,
    onHostDisconnected,
    onKicked,
    onSkipRound,
    onLiveReaction,
    onError
  }) {
    this.onConnected = onConnected;
    this.onLobbyStateUpdate = onLobbyStateUpdate;
    this.onRoundStart = onRoundStart;
    this.onTurnStart = onTurnStart;
    this.onSubmissionStatusUpdate = onSubmissionStatusUpdate;
    this.onRevealStart = onRevealStart;
    this.onRevealCard = onRevealCard;
    this.onRevealFinish = onRevealFinish;
    this.onRoundResultShow = onRoundResultShow;
    this.onFinalRevealStart = onFinalRevealStart;
    this.onFinalRevealStep = onFinalRevealStep;
    this.onBackToLobby = onBackToLobby;
    this.onHostDisconnected = onHostDisconnected;
    this.onKicked = onKicked;
    this.onSkipRound = onSkipRound;
    this.onLiveReaction = onLiveReaction;
    this.onError = onError;

    this.peer = null;
    this.conn = null;
    this.myPeerId = null;
    this.playerName = '';
    this.hostPeerId = '';
  }

  async connect(hostId, playerName) {
    await ensurePeerJS();
    this.hostPeerId = hostId.trim();
    this.playerName = playerName.trim() || 'ゲスト';

    this.peer = new window.Peer();

    this.peer.on('open', (id) => {
      this.myPeerId = id;
      this.conn = this.peer.connect(this.hostPeerId, { reliable: true });

      this.conn.on('open', () => {
        this.send(PACKET_TYPES.GUEST_JOIN, { name: this.playerName });
        if (this.onConnected) this.onConnected(id);
      });

      this.conn.on('data', (data) => {
        try {
          const packet = typeof data === 'string' ? JSON.parse(data) : data;
          this.handlePacket(packet);
        } catch (e) {
          console.error('[Guest] パケットパースエラー:', e, data);
        }
      });

      this.conn.on('close', () => {
        if (this.onHostDisconnected) this.onHostDisconnected();
      });

      this.conn.on('error', (err) => {
        if (this.onError) this.onError(err);
      });
    });

    this.peer.on('error', (err) => {
      if (this.onError) this.onError(err);
    });
  }

  handlePacket(packet) {
    if (!packet || !packet.type) return;

    switch (packet.type) {
      case PACKET_TYPES.LOBBY_STATE:
        if (this.onLobbyStateUpdate) this.onLobbyStateUpdate(packet.payload.players, packet.payload.gameMode);
        break;

      case PACKET_TYPES.START_ROUND:
        if (this.onRoundStart) this.onRoundStart(packet.payload);
        break;

      case PACKET_TYPES.START_TURN:
        if (this.onTurnStart) this.onTurnStart(packet.payload);
        break;

      case PACKET_TYPES.SUBMISSION_STATUS:
        if (this.onSubmissionStatusUpdate) this.onSubmissionStatusUpdate(packet.payload.statusList);
        break;

      case PACKET_TYPES.START_REVEAL:
        if (this.onRevealStart) this.onRevealStart(packet.payload);
        break;

      case PACKET_TYPES.REVEAL_CARD:
        if (this.onRevealCard) this.onRevealCard(packet.payload);
        break;

      case PACKET_TYPES.REVEAL_FINISH:
        if (this.onRevealFinish) this.onRevealFinish();
        break;

      case PACKET_TYPES.SHOW_ROUND_RESULT:
        if (this.onRoundResultShow) this.onRoundResultShow(packet.payload);
        break;

      case PACKET_TYPES.START_FINAL_REVEAL:
        if (this.onFinalRevealStart) this.onFinalRevealStart(packet.payload);
        break;

      case PACKET_TYPES.FINAL_REVEAL_STEP:
        if (this.onFinalRevealStep) this.onFinalRevealStep(packet.payload);
        break;

      case PACKET_TYPES.BACK_TO_LOBBY:
        if (this.onBackToLobby) this.onBackToLobby();
        break;

      case PACKET_TYPES.KICK_PLAYER:
        if (this.onKicked) this.onKicked(packet.payload);
        break;

      case PACKET_TYPES.SKIP_ROUND:
        if (this.onSkipRound) this.onSkipRound(packet.payload);
        break;

      case PACKET_TYPES.LIVE_REACTION:
        if (this.onLiveReaction && packet.payload) this.onLiveReaction(packet.payload);
        break;
    }
  }

  send(type, payload = null) {
    if (this.conn && this.conn.open) {
      this.conn.send(JSON.stringify({ type, payload }));
    }
  }

  sendReady(isReady, themeData) {
    this.send(PACKET_TYPES.PLAYER_READY, { isReady, themeData });
  }

  submitAction(actionPayload) {
    if (!this.conn || !this.conn.open) {
      if (this.onError) this.onError(new Error('ホストとの接続が切断されています。画面を再読み込みしてください。'));
      return false;
    }
    this.send(PACKET_TYPES.SUBMIT_ACTION, actionPayload);
    return true;
  }

  cancelSubmission() {
    if (!this.conn || !this.conn.open) return false;
    this.send(PACKET_TYPES.CANCEL_SUBMISSION, null);
    return true;
  }

  sendRevealCard(stepPayload) {
    if (!this.conn || !this.conn.open) return false;
    this.send(PACKET_TYPES.REVEAL_CARD, stepPayload);
    return true;
  }

  sendRevealFinish() {
    if (!this.conn || !this.conn.open) return false;
    this.send(PACKET_TYPES.REVEAL_FINISH, null);
    return true;
  }

  sendLiveReaction(payload) {
    if (!this.conn || !this.conn.open) return false;
    this.send(PACKET_TYPES.LIVE_REACTION, payload);
    return true;
  }

  destroy() {
    if (this.conn) this.conn.close();
    if (this.peer) this.peer.destroy();
  }
}
