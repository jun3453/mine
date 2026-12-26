/**
 * mine スコアリング・バリデーション・特別賞算出ロジック (2択シンプル版)
 */

import {
  WORD_ROLES,
  GAME_MODES,
  SCORING_RULES_BY_MODE,
  MAX_COMMENT_LENGTH,
  MAX_REASON_LENGTH
} from './config.js';

/**
 * 主役のワード設定（assignments配列）を検証する
 * - 地雷(mine)が1個以上必須
 * - 全部地雷は禁止（最低1個は normal を残す）
 */
export function validateHostAssignments(itemCount, assignments) {
  if (!Array.isArray(assignments) || assignments.length !== itemCount) {
    return {
      valid: false,
      mineCount: 0,
      normalCount: 0,
      reason: '選択肢の数が一致しません。'
    };
  }

  let mineCount = 0;
  let normalCount = 0;

  for (const role of assignments) {
    if (role === WORD_ROLES.MINE) {
      mineCount++;
    } else {
      normalCount++;
    }
  }

  if (mineCount < 1) {
    return {
      valid: false,
      mineCount,
      normalCount,
      reason: '地雷ワード（💣）を最低1個設定してください。'
    };
  }

  if (mineCount >= itemCount) {
    return {
      valid: false,
      mineCount,
      normalCount,
      reason: 'すべてを地雷にすることはできません。最低1個はセーフ（⚪）を残してください。'
    };
  }

  return {
    valid: true,
    mineCount,
    normalCount,
    reason: ''
  };
}

/**
 * 予想側1人分の選択を採点する
 */
export function evaluateGuess(guess, hostAssignments, gameMode = GAME_MODES.SURVIVAL) {
  if (
    !guess ||
    typeof guess.itemIndex !== 'number' ||
    !Number.isInteger(guess.itemIndex) ||
    guess.itemIndex < 0 ||
    guess.itemIndex >= hostAssignments.length
  ) {
    return {
      outcome: 'none',
      score: 0,
      role: null,
      isMineHit: false,
      isDangerHit: false,
      isJackpotHit: false,
      badgeText: '未提出',
      shortText: '未選択 (0点)'
    };
  }

  const role = hostAssignments[guess.itemIndex] === WORD_ROLES.MINE ? WORD_ROLES.MINE : WORD_ROLES.NORMAL;
  const modeRules = SCORING_RULES_BY_MODE[gameMode] || SCORING_RULES_BY_MODE[GAME_MODES.SURVIVAL];
  const score = modeRules[role];
  const outcome = role;
  const isHunter = gameMode === GAME_MODES.HUNTER;

  let badgeText = '';
  let shortText = '';

  if (isHunter) {
    if (role === WORD_ROLES.MINE) {
      badgeText = '🎯 地雷的中！';
      shortText = `地雷 (+${score}点)`;
    } else {
      badgeText = '💨 ハズレ';
      shortText = 'セーフ (0点)';
    }
  } else {
    if (role === WORD_ROLES.MINE) {
      badgeText = '💣 地雷爆発 LOSE';
      shortText = `地雷 (${score}点)`;
    } else {
      badgeText = '✅ セーフ';
      shortText = `セーフ (+${score}点)`;
    }
  }

  return {
    outcome,
    score,
    role,
    isMineHit: role === WORD_ROLES.MINE,
    isDangerHit: !isHunter && role === WORD_ROLES.MINE,
    isJackpotHit: isHunter && role === WORD_ROLES.MINE,
    badgeText,
    shortText
  };
}

/**
 * ラウンド全体の結果と選択肢ごとの選択者内訳を算出する（後方互換用）
 */
export function calculateRoundResults(items, hostAssignments, guessersList, gameMode = GAME_MODES.SURVIVAL) {
  const playerResults = [];
  const itemBreakdown = items.map((text, itemIndex) => ({
    itemIndex,
    text,
    role: hostAssignments[itemIndex] === WORD_ROLES.MINE ? WORD_ROLES.MINE : WORD_ROLES.NORMAL,
    pickers: []
  }));

  for (const g of guessersList) {
    const evalRes = evaluateGuess(g.action, hostAssignments, gameMode);
    const chosenIndex =
      g.action && typeof g.action.itemIndex === 'number' && g.action.itemIndex >= 0 && g.action.itemIndex < items.length
        ? g.action.itemIndex
        : null;

    const record = {
      peerId: g.peerId,
      playerName: g.playerName,
      itemIndex: chosenIndex,
      chosenWord: chosenIndex !== null ? items[chosenIndex] : '（未選択）',
      role: evalRes.role,
      outcome: evalRes.outcome,
      score: evalRes.score,
      isMineHit: evalRes.isMineHit,
      badgeText: evalRes.badgeText,
      shortText: evalRes.shortText
    };

    playerResults.push(record);

    if (chosenIndex !== null && itemBreakdown[chosenIndex]) {
      itemBreakdown[chosenIndex].pickers.push({
        peerId: g.peerId,
        playerName: g.playerName,
        score: evalRes.score,
        outcome: evalRes.outcome,
        badgeText: evalRes.badgeText
      });
    }
  }

  playerResults.sort((a, b) => b.score - a.score);

  return {
    playerResults,
    itemBreakdown
  };
}

/**
 * マルチターン制：1ターン分の採点・オープン対象・継続/終了判定を行う
 */
export function evaluateTurn(
  items,
  hostAssignments,
  openedIndices = [],
  guessersList = [],
  gameMode = GAME_MODES.SURVIVAL,
  hostReasons = []
) {
  const openedSet = new Set(openedIndices);
  const pickedSet = new Set();
  const pickersByIndex = new Map();
  const turnPlayerResults = [];

  for (const g of guessersList) {
    const rawAction = g.action;
    const isAlreadyOpened =
      rawAction &&
      typeof rawAction.itemIndex === 'number' &&
      openedSet.has(rawAction.itemIndex);

    const effectiveAction = isAlreadyOpened ? null : rawAction;
    const evalRes = evaluateGuess(effectiveAction, hostAssignments, gameMode);
    const chosenIndex =
      effectiveAction &&
      typeof effectiveAction.itemIndex === 'number' &&
      Number.isInteger(effectiveAction.itemIndex) &&
      effectiveAction.itemIndex >= 0 &&
      effectiveAction.itemIndex < items.length
        ? effectiveAction.itemIndex
        : null;

    const comment =
      effectiveAction && typeof effectiveAction.comment === 'string'
        ? effectiveAction.comment.trim().slice(0, MAX_COMMENT_LENGTH)
        : '';

    const record = {
      peerId: g.peerId,
      playerName: g.playerName,
      itemIndex: chosenIndex,
      chosenWord: chosenIndex !== null ? items[chosenIndex] : '（未選択）',
      comment,
      role: evalRes.role,
      outcome: evalRes.outcome,
      score: evalRes.score,
      isMineHit: evalRes.isMineHit,
      isDangerHit: evalRes.isDangerHit,
      isJackpotHit: evalRes.isJackpotHit,
      badgeText: evalRes.badgeText,
      shortText: evalRes.shortText
    };
    turnPlayerResults.push(record);

    if (chosenIndex !== null) {
      pickedSet.add(chosenIndex);
      if (!pickersByIndex.has(chosenIndex)) {
        pickersByIndex.set(chosenIndex, []);
      }
      pickersByIndex.get(chosenIndex).push({
        peerId: g.peerId,
        playerName: g.playerName,
        comment,
        score: evalRes.score,
        outcome: evalRes.outcome,
        badgeText: evalRes.badgeText
      });
    }
  }

  const pickedIndicesThisTurn = Array.from(pickedSet).sort((a, b) => a - b);
  const nextOpenedSet = new Set([...openedSet, ...pickedSet]);
  const nextOpenedIndices = Array.from(nextOpenedSet).sort((a, b) => a - b);

  const isSingleTurnMode = gameMode === GAME_MODES.QUICK || gameMode === GAME_MODES.HUNTER;
  const hitMineThisTurn = pickedIndicesThisTurn.some((idx) => hostAssignments[idx] === WORD_ROLES.MINE);
  const remainingUnopenedIndices = items
    .map((_, idx) => idx)
    .filter((idx) => !nextOpenedSet.has(idx));

  const onlyMinesLeft =
    remainingUnopenedIndices.length > 0 &&
    remainingUnopenedIndices.every((idx) => hostAssignments[idx] === WORD_ROLES.MINE);

  let endReason = null;
  if (gameMode === GAME_MODES.HUNTER) {
    endReason = 'hunter_end';
  } else if (gameMode === GAME_MODES.QUICK) {
    endReason = 'quick_end';
  } else if (hitMineThisTurn) {
    endReason = 'mine_hit';
  } else if (onlyMinesLeft || remainingUnopenedIndices.length === 0) {
    endReason = 'only_mines_left';
  } else if (guessersList.length === 0) {
    endReason = 'solo_end';
  }

  const turnItems = items.map((text, itemIndex) => {
    const actualRole = hostAssignments[itemIndex] === WORD_ROLES.MINE ? WORD_ROLES.MINE : WORD_ROLES.NORMAL;
    const rawReason =
      Array.isArray(hostReasons) && typeof hostReasons[itemIndex] === 'string'
        ? hostReasons[itemIndex].trim().slice(0, MAX_REASON_LENGTH)
        : '';
    const itemReason = actualRole === WORD_ROLES.MINE ? rawReason : '';

    if (openedSet.has(itemIndex)) {
      return {
        itemIndex,
        text,
        status: 'already_opened',
        role: actualRole,
        reason: itemReason,
        pickers: []
      };
    }

    if (pickedSet.has(itemIndex)) {
      return {
        itemIndex,
        text,
        status: 'picked_this_turn',
        role: actualRole,
        reason: itemReason,
        pickers: pickersByIndex.get(itemIndex) || []
      };
    }

    if (isSingleTurnMode) {
      return {
        itemIndex,
        text,
        status: 'unpicked_reveal',
        role: actualRole,
        reason: itemReason,
        pickers: []
      };
    }

    return {
      itemIndex,
      text,
      status: 'unpicked_locked',
      role: null,
      reason: null,
      pickers: []
    };
  });

  const unpickedIndices = items
    .map((_, idx) => idx)
    .filter((idx) => !pickedSet.has(idx) && !openedSet.has(idx));

  const revealOrderIndices = isSingleTurnMode
    ? [...pickedIndicesThisTurn, ...unpickedIndices]
    : [...pickedIndicesThisTurn];

  turnPlayerResults.sort((a, b) => b.score - a.score);

  return {
    gameMode,
    turnPlayerResults,
    turnItems,
    pickedIndicesThisTurn,
    revealOrderIndices,
    nextOpenedIndices,
    remainingUnopenedCount: remainingUnopenedIndices.length,
    hitMineThisTurn,
    onlyMinesLeft,
    endReason,
    shouldEndRound: endReason !== null
  };
}

/**
 * セッション終了時の特別賞を算出する
 */
export function calculateSpecialAwards(playerStatsList) {
  if (!Array.isArray(playerStatsList) || playerStatsList.length === 0) {
    return [];
  }

  const awards = [];

  // 1. 地雷王 (回避モードで地雷を踏んだ回数最多)
  const maxMineHits = Math.max(...playerStatsList.map((p) => p.mineHits || 0));
  if (maxMineHits > 0) {
    const winners = playerStatsList
      .filter((p) => (p.mineHits || 0) === maxMineHits)
      .map((p) => p.playerName);
    awards.push({
      id: 'mine-king',
      icon: '💣',
      title: '地雷王',
      winners,
      detail: `通算 ${maxMineHits} 回の地雷を踏み抜いた！`,
      accent: 'danger'
    });
  }

  // 2. 無傷サバイバー (1回以上予想して回避モードで地雷ゼロ)
  const survivors = playerStatsList.filter((p) => (p.roundsGuessed || 0) > 0 && (p.mineHits || 0) === 0);
  if (survivors.length > 0) {
    awards.push({
      id: 'survivor',
      icon: '🛡️',
      title: '無傷サバイバー',
      winners: survivors.map((p) => p.playerName),
      detail: '一度も地雷を踏まずに生還！',
      accent: 'success'
    });
  }

  // 3. 生還マスター (回避モードでセーフを当てた総回数最多)
  const maxSafeHits = Math.max(...playerStatsList.map((p) => p.safeHits || 0));
  if (maxSafeHits > 0) {
    const winners = playerStatsList
      .filter((p) => (p.safeHits || 0) === maxSafeHits)
      .map((p) => p.playerName);
    awards.push({
      id: 'safe-master',
      icon: '✨',
      title: '生還マスター',
      winners,
      detail: `セーフを計 ${maxSafeHits} 回引き当てた！`,
      accent: 'gold'
    });
  }

  // 4. 地雷スナイパー賞 (地雷当てモードでの的中最多)
  const maxHunterHits = Math.max(...playerStatsList.map((p) => p.hunterHits || 0));
  if (maxHunterHits > 0) {
    const winners = playerStatsList
      .filter((p) => (p.hunterHits || 0) === maxHunterHits)
      .map((p) => p.playerName);
    awards.push({
      id: 'mine-sniper',
      icon: '🎯',
      title: '地雷スナイパー賞',
      winners,
      detail: `地雷当てモードで ${maxHunterHits} 回地雷を撃ち抜いた！`,
      accent: 'gold'
    });
  }

  return awards;
}
