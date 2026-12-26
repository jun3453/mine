/**
 * mine スコアリング・バリデーション・特別賞算出ロジック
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
 * - 好き(favorite)は0個以上自由
 * - 全部地雷は禁止（最低1個は normal または favorite を残す）
 *
 * @param {number} itemCount
 * @param {string[]} assignments
 * @returns {{ valid: boolean, mineCount: number, favoriteCount: number, normalCount: number, reason: string }}
 */
export function validateHostAssignments(itemCount, assignments) {
  if (!Array.isArray(assignments) || assignments.length !== itemCount) {
    return {
      valid: false,
      mineCount: 0,
      favoriteCount: 0,
      normalCount: 0,
      reason: '選択肢の数が一致しません。'
    };
  }

  let mineCount = 0;
  let favoriteCount = 0;
  let normalCount = 0;

  for (const role of assignments) {
    if (role === WORD_ROLES.MINE) {
      mineCount++;
    } else if (role === WORD_ROLES.FAVORITE) {
      favoriteCount++;
    } else {
      normalCount++;
    }
  }

  if (mineCount < 1) {
    return {
      valid: false,
      mineCount,
      favoriteCount,
      normalCount,
      reason: '地雷ワード（💣）を最低1個設定してください。'
    };
  }

  if (mineCount >= itemCount) {
    return {
      valid: false,
      mineCount,
      favoriteCount,
      normalCount,
      reason: 'すべてを地雷にすることはできません。最低1個はセーフ（普通または好き）を残してください。'
    };
  }

  return {
    valid: true,
    mineCount,
    favoriteCount,
    normalCount,
    reason: ''
  };
}

/**
 * 予想側1人分の選択を採点する
 *
 * @param {{ itemIndex: number, isBoost: boolean } | null | undefined} guess
 * @param {string[]} hostAssignments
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
      isBoost: false,
      isMineHit: false,
      isFavoriteHit: false,
      isDangerHit: false,
      isJackpotHit: false,
      isMiss: false,
      badgeText: '未提出',
      shortText: '未選択 (0点)'
    };
  }

  const isBoost = Boolean(guess.isBoost);
  const rawRole = hostAssignments[guess.itemIndex];
  const role =
    rawRole === WORD_ROLES.MINE || rawRole === WORD_ROLES.FAVORITE
      ? rawRole
      : WORD_ROLES.NORMAL;

  const modeRules = SCORING_RULES_BY_MODE[gameMode] || SCORING_RULES_BY_MODE[GAME_MODES.SURVIVAL];
  const table = isBoost ? modeRules.boost : modeRules.normal;
  const score = table[role];
  const outcome = `${isBoost ? 'boost' : 'normal'}_${role}`;

  let badgeText = '';
  let shortText = '';

  if (gameMode === GAME_MODES.HUNTER) {
    if (outcome === 'boost_mine') {
      badgeText = '🔥 地雷大当たり！';
      shortText = `地雷×倍率 (+${score}点)`;
    } else if (outcome === 'normal_mine') {
      badgeText = '🎯 地雷的中！';
      shortText = `地雷 (+${score}点)`;
    } else if (outcome === 'boost_normal') {
      badgeText = '💨 倍率空振り';
      shortText = `普通×倍率 (${score}点)`;
    } else if (outcome === 'normal_normal') {
      badgeText = '💨 ハズレ';
      shortText = '普通 (0点)';
    } else if (outcome === 'normal_favorite') {
      badgeText = '💔 逆地雷 LOSE';
      shortText = `好き (${score}点)`;
    } else {
      badgeText = '☠️ 逆大爆発 LOSE';
      shortText = `好き×倍率 (${score}点)`;
    }
  } else {
    if (outcome === 'boost_favorite') {
      badgeText = '🔥 大当たり！';
      shortText = `好き×倍率 (+${score}点)`;
    } else if (outcome === 'boost_normal') {
      badgeText = '💨 空振り';
      shortText = '普通×倍率 (0点)';
    } else if (outcome === 'boost_mine') {
      badgeText = '☠️ 特大爆発 LOSE';
      shortText = `地雷×倍率 (${score}点)`;
    } else if (outcome === 'normal_favorite') {
      badgeText = '💖 好き的中！';
      shortText = `好き (+${score}点)`;
    } else if (outcome === 'normal_normal') {
      badgeText = '✅ セーフ';
      shortText = `普通 (+${score}点)`;
    } else {
      badgeText = '💣 地雷爆発 LOSE';
      shortText = `地雷 (${score}点)`;
    }
  }

  const isHunter = gameMode === GAME_MODES.HUNTER;
  return {
    outcome,
    score,
    role,
    isBoost,
    isMineHit: role === WORD_ROLES.MINE,
    isFavoriteHit: role === WORD_ROLES.FAVORITE,
    isDangerHit: isHunter ? role === WORD_ROLES.FAVORITE : role === WORD_ROLES.MINE,
    isJackpotHit: isHunter ? role === WORD_ROLES.MINE : role === WORD_ROLES.FAVORITE,
    isMiss: outcome === 'boost_normal',
    badgeText,
    shortText
  };
}

/**
 * ラウンド全体の結果と選択肢ごとの選択者内訳を算出する
 *
 * @param {string[]} items
 * @param {string[]} hostAssignments
 * @param {Array<{ peerId: string, playerName: string, action: { itemIndex: number, isBoost: boolean } | null }>} guessersList
 */
export function calculateRoundResults(items, hostAssignments, guessersList) {
  const playerResults = [];
  const itemBreakdown = items.map((text, itemIndex) => ({
    itemIndex,
    text,
    role:
      hostAssignments[itemIndex] === WORD_ROLES.MINE || hostAssignments[itemIndex] === WORD_ROLES.FAVORITE
        ? hostAssignments[itemIndex]
        : WORD_ROLES.NORMAL,
    pickers: []
  }));

  for (const g of guessersList) {
    const evalRes = evaluateGuess(g.action, hostAssignments);
    const chosenIndex =
      g.action && typeof g.action.itemIndex === 'number' && g.action.itemIndex >= 0 && g.action.itemIndex < items.length
        ? g.action.itemIndex
        : null;

    const record = {
      peerId: g.peerId,
      playerName: g.playerName,
      itemIndex: chosenIndex,
      chosenWord: chosenIndex !== null ? items[chosenIndex] : '（未選択）',
      isBoost: evalRes.isBoost,
      role: evalRes.role,
      outcome: evalRes.outcome,
      score: evalRes.score,
      isMineHit: evalRes.isMineHit,
      isFavoriteHit: evalRes.isFavoriteHit,
      isMiss: evalRes.isMiss,
      badgeText: evalRes.badgeText,
      shortText: evalRes.shortText
    };

    playerResults.push(record);

    if (chosenIndex !== null && itemBreakdown[chosenIndex]) {
      itemBreakdown[chosenIndex].pickers.push({
        peerId: g.peerId,
        playerName: g.playerName,
        isBoost: evalRes.isBoost,
        score: evalRes.score,
        outcome: evalRes.outcome,
        badgeText: evalRes.badgeText
      });
    }
  }

  // 高得点順にソート
  playerResults.sort((a, b) => b.score - a.score);

  return {
    playerResults,
    itemBreakdown
  };
}

/**
 * マルチターン制：1ターン分の採点・オープン対象・継続/終了判定を行う
 *
 * @param {string[]} items
 * @param {string[]} hostAssignments
 * @param {number[]} openedIndices 前ターンまでに既に開いているインデックス
 * @param {Array<{ peerId: string, playerName: string, action: { itemIndex: number, isBoost: boolean } | null }>} guessersList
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
      isBoost: evalRes.isBoost,
      comment,
      role: evalRes.role,
      outcome: evalRes.outcome,
      score: evalRes.score,
      isMineHit: evalRes.isMineHit,
      isFavoriteHit: evalRes.isFavoriteHit,
      isDangerHit: evalRes.isDangerHit,
      isJackpotHit: evalRes.isJackpotHit,
      isMiss: evalRes.isMiss,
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
        isBoost: evalRes.isBoost,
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
    const actualRole =
      hostAssignments[itemIndex] === WORD_ROLES.MINE || hostAssignments[itemIndex] === WORD_ROLES.FAVORITE
        ? hostAssignments[itemIndex]
        : WORD_ROLES.NORMAL;
    const rawReason =
      Array.isArray(hostReasons) && typeof hostReasons[itemIndex] === 'string'
        ? hostReasons[itemIndex].trim().slice(0, MAX_REASON_LENGTH)
        : '';
    const itemReason =
      actualRole === WORD_ROLES.MINE || actualRole === WORD_ROLES.FAVORITE ? rawReason : '';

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
 *
 * @param {Array<{
 *   peerId: string,
 *   playerName: string,
 *   totalScore: number,
 *   mineHits: number,
 *   boostMineHits: number,
 *   boostFavoriteHits: number,
 *   favoriteHits: number,
 *   boostNormalMisses: number,
 *   roundsGuessed: number
 * }>} playerStatsList
 */
export function calculateSpecialAwards(playerStatsList) {
  if (!Array.isArray(playerStatsList) || playerStatsList.length === 0) {
    return [];
  }

  const awards = [];

  // 1. 最強ギャンブラー (倍率ONで好きを当てた回数最多)
  const maxBoostFav = Math.max(...playerStatsList.map((p) => p.boostFavoriteHits || 0));
  if (maxBoostFav > 0) {
    const winners = playerStatsList
      .filter((p) => (p.boostFavoriteHits || 0) === maxBoostFav)
      .map((p) => p.playerName);
    awards.push({
      id: 'best-gambler',
      icon: '🔥',
      title: '最強ギャンブラー賞',
      winners,
      detail: `倍率ONで好きなワードを ${maxBoostFav} 回的中！`,
      accent: 'gold'
    });
  }

  // 2. 特大自爆王 (倍率ONで地雷を踏んだ回数最多)
  const maxBoostMine = Math.max(...playerStatsList.map((p) => p.boostMineHits || 0));
  if (maxBoostMine > 0) {
    const winners = playerStatsList
      .filter((p) => (p.boostMineHits || 0) === maxBoostMine)
      .map((p) => p.playerName);
    awards.push({
      id: 'mega-boom',
      icon: '💥',
      title: '特大自爆王',
      winners,
      detail: `倍率ONで地雷に ${maxBoostMine} 回ダイブ (-60点)！`,
      accent: 'danger'
    });
  }

  // 3. 地雷王 (地雷を踏んだ総回数最多)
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

  // 4. 心眼マスター (好きを当てた総回数最多)
  const maxFavHits = Math.max(...playerStatsList.map((p) => p.favoriteHits || 0));
  if (maxFavHits > 0) {
    const winners = playerStatsList
      .filter((p) => (p.favoriteHits || 0) === maxFavHits)
      .map((p) => p.playerName);
    awards.push({
      id: 'mind-reader',
      icon: '💖',
      title: '心眼マスター',
      winners,
      detail: `好きなワードを計 ${maxFavHits} 回見抜いた！`,
      accent: 'pink'
    });
  }

  // 5. 無傷サバイバー (1回以上予想して地雷ゼロ)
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

  // 6. 空振り王 (倍率ONで普通に当たった回数最多)
  const maxMisses = Math.max(...playerStatsList.map((p) => p.boostNormalMisses || 0));
  if (maxMisses > 0) {
    const winners = playerStatsList
      .filter((p) => (p.boostNormalMisses || 0) === maxMisses)
      .map((p) => p.playerName);
    awards.push({
      id: 'air-swing',
      icon: '💨',
      title: '空振り王',
      winners,
      detail: `倍率ONからの空振りを ${maxMisses} 回記録！`,
      accent: 'muted'
    });
  }

  // 7. 地雷スナイパー賞 (地雷当てモードでの的中最多)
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
