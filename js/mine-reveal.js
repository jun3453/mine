/**
 * ドラマチック段階オープン演出マネージャー (mine - マルチターン対応)
 * - 1ターンで「誰かが選んだカードだけ」をめくり対象にする
 * - 選ばれなかったカードは正体非公開のままロック維持
 * - 地雷が出たら即終了、地雷がなければ次ターンへ継続、地雷だけ残ったら完全クリア終了
 */

import { WORD_ROLES, GAME_MODES } from './config.js';
import { ConfettiManager } from './confetti.js';

function isSafeImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return /^(https?:\/\/|data:image\/)/i.test(url.trim());
}

export class MineRevealManager {
  constructor({
    confettiCanvas,
    onBroadcastStep,
    onGoResult
  }) {
    this.confetti = confettiCanvas ? new ConfettiManager(confettiCanvas) : null;
    this.onBroadcastStep = onBroadcastStep;
    this.onGoResult = onGoResult;

    this.turnItems = [];
    this.itemImages = {};
    this.imageMode = 'text';
    this.canControl = false;
    this.revealedTargetIndices = new Set();
    this.isFinished = false;
    this.orderedSteps = [];
    this.cardElements = [];

    this.turnNumber = 1;
    this.gameMode = GAME_MODES.SURVIVAL;
    this.remainingUnopenedCount = 0;
    this.endReason = null; // 'mine_hit' | 'only_mines_left' | 'solo_end' | 'quick_end' | 'hunter_end' | null

    // DOM要素
    this.stageEl = null;
    this.gridEl = null;
    this.announcerBanner = null;
    this.announcerIcon = null;
    this.announcerText = null;
    this.controlsEl = null;
    this.guestControlsEl = null;
    this.hostNoticeEl = null;
    this.hostNoticeNameEl = null;
    this.btnNext = null;
    this.btnSkip = null;
    this.finishedCard = null;
    this.finishedIconEl = null;
    this.finishedTextEl = null;
    this.finishedGuestWaitEl = null;
    this.btnGoResult = null;
    this.flashOverlay = null;
  }

  bindElements({
    stageEl,
    gridEl,
    announcerBanner,
    announcerIcon,
    announcerText,
    controlsEl,
    guestControlsEl,
    hostNoticeEl,
    hostNoticeNameEl,
    btnNext,
    btnSkip,
    finishedCard,
    finishedIconEl,
    finishedTextEl,
    finishedGuestWaitEl,
    btnGoResult,
    flashOverlay
  }) {
    this.stageEl = stageEl;
    this.gridEl = gridEl;
    this.announcerBanner = announcerBanner;
    this.announcerIcon = announcerIcon;
    this.announcerText = announcerText;
    this.controlsEl = controlsEl;
    this.guestControlsEl = guestControlsEl;
    this.hostNoticeEl = hostNoticeEl;
    this.hostNoticeNameEl = hostNoticeNameEl;
    this.btnNext = btnNext;
    this.btnSkip = btnSkip;
    this.finishedCard = finishedCard;
    this.finishedIconEl = finishedIconEl;
    this.finishedTextEl = finishedTextEl;
    this.finishedGuestWaitEl = finishedGuestWaitEl;
    this.btnGoResult = btnGoResult;
    this.flashOverlay = flashOverlay;

    if (this.btnNext) {
      this.btnNext.addEventListener('click', () => this.executeNextStep());
    }
    if (this.btnSkip) {
      this.btnSkip.addEventListener('click', () => this.executeSkipAll());
    }
    if (this.btnGoResult) {
      this.btnGoResult.addEventListener('click', () => {
        if (this.onGoResult) this.onGoResult();
      });
    }
  }

  initStage(turnRevealPayload, { canControl, isRoomHostButNotRoundHost, roundHostName }) {
    this.cleanup();

    this.turnItems = Array.isArray(turnRevealPayload.turnItems) ? turnRevealPayload.turnItems : [];
    this.itemImages = turnRevealPayload.itemImages || {};
    this.imageMode = turnRevealPayload.imageMode || 'text';
    this.canControl = Boolean(canControl);
    this.gameMode = turnRevealPayload.gameMode || GAME_MODES.SURVIVAL;
    this.orderedSteps = Array.isArray(turnRevealPayload.revealOrderIndices)
      ? [...turnRevealPayload.revealOrderIndices]
      : (Array.isArray(turnRevealPayload.pickedIndicesThisTurn)
        ? [...turnRevealPayload.pickedIndicesThisTurn]
        : []);
    this.turnNumber = turnRevealPayload.turnNumber || 1;
    this.remainingUnopenedCount = turnRevealPayload.remainingUnopenedCount ?? 0;
    this.endReason = turnRevealPayload.endReason ?? null;

    this.revealedTargetIndices = new Set();
    this.isFinished = false;

    if (this.controlsEl) {
      this.controlsEl.style.display = this.canControl ? 'flex' : 'none';
    }
    if (this.guestControlsEl) {
      this.guestControlsEl.style.display = this.canControl ? 'none' : 'flex';
    }
    if (this.hostNoticeEl) {
      this.hostNoticeEl.style.display = isRoomHostButNotRoundHost ? 'flex' : 'none';
      if (this.hostNoticeNameEl) {
        this.hostNoticeNameEl.textContent = roundHostName || '主役';
      }
    }
    if (this.finishedCard) {
      this.finishedCard.style.display = 'none';
      this.finishedCard.classList.remove('animate-fade-in-up');
    }

    this.renderCards();
    this.updateAnnouncerInitial();
    this.updateControlsUI();

    if (this.orderedSteps.length === 0) {
      this.finishReveal();
    }
  }

  renderCards() {
    if (!this.gridEl) return;
    this.gridEl.innerHTML = '';
    this.cardElements = [];

    this.turnItems.forEach((item, idx) => {
      const card = document.createElement('div');
      card.dataset.index = String(idx);

      const statusBadge = document.createElement('div');

      if (item.status === 'already_opened') {
        card.className = `reveal-word-card is-revealed is-already-opened role-${item.role}`;
        statusBadge.className = `reveal-card-status status-${item.role}`;
        statusBadge.textContent =
          item.role === WORD_ROLES.FAVORITE ? '💖 公開済 (好き)' :
          item.role === WORD_ROLES.MINE ? '💣 公開済 (地雷)' : '✅ 公開済 (普通)';
      } else if (item.status === 'picked_this_turn') {
        card.className = 'reveal-word-card is-hidden is-picked-target';
        statusBadge.className = 'reveal-card-status status-picked-target';
        statusBadge.textContent = this.canControl ? '🎯 クリックでめくる！' : '🎯 このターン選択！';
        if (this.canControl) {
          card.classList.add('is-clickable');
          card.setAttribute('role', 'button');
          card.setAttribute('title', `「${item.text}」をめくる`);
          card.addEventListener('click', () => this.executeRevealIndex(idx));
        }
      } else if (item.status === 'unpicked_reveal') {
        card.className = 'reveal-word-card is-hidden';
        statusBadge.className = 'reveal-card-status status-locked';
        statusBadge.textContent = this.canControl ? '🔒 クリックでめくる' : '🔒 未公開';
        if (this.canControl) {
          card.classList.add('is-clickable');
          card.setAttribute('role', 'button');
          card.setAttribute('title', `「${item.text}」をめくる`);
          card.addEventListener('click', () => this.executeRevealIndex(idx));
        }
      } else {
        card.className = 'reveal-word-card is-unpicked-locked';
        statusBadge.className = 'reveal-card-status status-unpicked';
        statusBadge.textContent = '🔒 未選択（このまま残る）';
      }

      if (this.imageMode === 'image') {
        const imgWrap = document.createElement('div');
        imgWrap.className = 'word-card-thumb-wrap';
        const url = this.itemImages[item.text];
        if (isSafeImageUrl(url)) {
          const img = document.createElement('img');
          img.src = url;
          img.alt = item.text;
          img.className = 'word-card-thumb';
          img.loading = 'lazy';
          imgWrap.appendChild(img);
        } else {
          const placeholder = document.createElement('div');
          placeholder.className = 'word-card-thumb-placeholder';
          placeholder.textContent = '🖼️';
          imgWrap.appendChild(placeholder);
        }
        card.appendChild(imgWrap);
      }

      const wordTitle = document.createElement('div');
      wordTitle.className = 'reveal-card-word';
      wordTitle.textContent = item.text;

      const pickersWrap = document.createElement('div');
      pickersWrap.className = 'reveal-card-pickers';

      if (item.status === 'picked_this_turn' && item.pickers && item.pickers.length > 0) {
        item.pickers.forEach((p) => {
          const entry = document.createElement('div');
          entry.className = 'picker-entry';

          const chip = document.createElement('span');
          chip.className = `picker-chip ${p.isBoost ? 'picker-chip-boost' : 'picker-chip-normal'}`;
          chip.dataset.peerId = p.peerId;
          chip.textContent = p.isBoost ? `🔥 ${p.playerName} (倍率ON)` : `👤 ${p.playerName}`;
          entry.appendChild(chip);

          if (p.comment) {
            const commentBubble = document.createElement('span');
            commentBubble.className = 'picker-comment-bubble';
            commentBubble.textContent = `「${p.comment}」`;
            entry.appendChild(commentBubble);
          }
          pickersWrap.appendChild(entry);
        });
      } else if (item.status === 'already_opened') {
        const lbl = document.createElement('span');
        lbl.className = 'picker-none-label';
        lbl.textContent = '前ターンまでに開放済';
        pickersWrap.appendChild(lbl);
      } else {
        const noneEl = document.createElement('span');
        noneEl.className = 'picker-none-label';
        noneEl.textContent = '誰も選んでいません';
        pickersWrap.appendChild(noneEl);
      }

      card.appendChild(statusBadge);
      card.appendChild(wordTitle);
      card.appendChild(pickersWrap);

      if (item.status === 'already_opened' && item.reason) {
        const reasonBox = document.createElement('div');
        reasonBox.className = 'reveal-host-reason';
        reasonBox.textContent = `👑 理由: 「${item.reason}」`;
        card.appendChild(reasonBox);
      }

      this.gridEl.appendChild(card);
      this.cardElements[idx] = { card, statusBadge, pickersWrap };
    });
  }

  getNextUnrevealedIndex() {
    return this.orderedSteps.find((idx) => !this.revealedTargetIndices.has(idx)) ?? null;
  }

  executeRevealIndex(idx) {
    if (!this.canControl || this.isFinished) return;
    if (!this.orderedSteps.includes(idx) || this.revealedTargetIndices.has(idx)) return;
    this.revealCard(idx);
    if (this.onBroadcastStep) {
      this.onBroadcastStep({ itemIndex: idx });
    }
  }

  executeNextStep() {
    if (!this.canControl || this.isFinished) return;
    const nextIdx = this.getNextUnrevealedIndex();
    if (nextIdx === null) return;
    this.executeRevealIndex(nextIdx);
  }

  executeSkipAll() {
    if (!this.canControl || this.isFinished) return;
    this.revealAll();
    if (this.onBroadcastStep) {
      this.onBroadcastStep({ skipAll: true });
    }
  }

  syncStepFromRemote(payload) {
    if (!payload) return;
    if (payload.skipAll) {
      this.revealAll();
    } else if (typeof payload.itemIndex === 'number') {
      this.revealCard(payload.itemIndex);
    }
  }

  revealCard(idx) {
    if (!this.orderedSteps.includes(idx) || this.revealedTargetIndices.has(idx)) return;
    const item = this.turnItems[idx];
    const els = this.cardElements[idx];
    if (!item || !els) return;

    this.revealedTargetIndices.add(idx);
    this.applyRevealedCardVisual(item, els);
    this.triggerCardEffects(item);
    this.updateAnnouncerForCard(item);
    this.updateControlsUI();
    this.checkAllRevealed();
  }

  applyRevealedCardVisual(item, els) {
    const { card, statusBadge, pickersWrap } = els;
    card.classList.remove('is-hidden', 'is-clickable', 'is-picked-target');
    card.classList.add('is-revealed', `role-${item.role}`, 'card-flip-pop');

    if (item.role === WORD_ROLES.MINE) {
      statusBadge.className = 'reveal-card-status status-mine';
      statusBadge.textContent = '💣 地雷ワード！';
    } else if (item.role === WORD_ROLES.FAVORITE) {
      statusBadge.className = 'reveal-card-status status-favorite';
      statusBadge.textContent = '💖 好きなワード！';
    } else {
      statusBadge.className = 'reveal-card-status status-normal';
      statusBadge.textContent = '⚪ 普通 (セーフ)';
    }

    if (item.pickers && item.pickers.length > 0) {
      pickersWrap.innerHTML = '';
      const isHunter = this.gameMode === GAME_MODES.HUNTER;
      item.pickers.forEach((p) => {
        const entry = document.createElement('div');
        entry.className = 'picker-entry';

        const chip = document.createElement('span');
        const sign = p.score > 0 ? `+${p.score}` : `${p.score}`;
        let cls = 'picker-result-chip ';
        let label = '';

        if (isHunter) {
          if (p.outcome === 'boost_mine') {
            cls += 'result-boost-fav';
            label = `🔥 ${p.playerName} ${sign}点！`;
          } else if (p.outcome === 'normal_mine') {
            cls += 'result-normal-safe';
            label = `🎯 ${p.playerName} ${sign}点`;
          } else if (p.outcome === 'boost_favorite') {
            cls += 'result-boost-mine';
            label = `☠️ ${p.playerName} ${sign}点`;
          } else if (p.outcome === 'normal_favorite') {
            cls += 'result-normal-mine';
            label = `💔 ${p.playerName} ${sign}点`;
          } else if (p.outcome === 'boost_normal') {
            cls += 'result-boost-miss';
            label = `💨 ${p.playerName} ${sign}点`;
          } else {
            cls += 'result-boost-miss';
            label = `💨 ${p.playerName} 0点`;
          }
        } else {
          if (p.outcome === 'boost_mine') {
            cls += 'result-boost-mine';
            label = `☠️ ${p.playerName} ${sign}点`;
          } else if (p.outcome === 'normal_mine') {
            cls += 'result-normal-mine';
            label = `💥 ${p.playerName} ${sign}点`;
          } else if (p.outcome === 'boost_favorite') {
            cls += 'result-boost-fav';
            label = `🔥 ${p.playerName} ${sign}点！`;
          } else if (p.outcome === 'normal_favorite') {
            cls += 'result-normal-fav';
            label = `💖 ${p.playerName} ${sign}点`;
          } else if (p.outcome === 'boost_normal') {
            cls += 'result-boost-miss';
            label = `💨 ${p.playerName} 0点(空振り)`;
          } else {
            cls += 'result-normal-safe';
            label = `✅ ${p.playerName} ${sign}点`;
          }
        }

        chip.className = cls;
        chip.textContent = label;
        entry.appendChild(chip);

        if (p.comment) {
          const commentBubble = document.createElement('span');
          commentBubble.className = 'picker-comment-bubble';
          commentBubble.textContent = `「${p.comment}」`;
          entry.appendChild(commentBubble);
        }

        pickersWrap.appendChild(entry);
      });
    }

    if (item.reason && !card.querySelector('.reveal-host-reason')) {
      const reasonBox = document.createElement('div');
      reasonBox.className = 'reveal-host-reason';
      reasonBox.textContent = `👑 主役の理由: 「${item.reason}」`;
      card.appendChild(reasonBox);
    }
  }

  triggerCardEffects(item) {
    const hasPickers = item.pickers && item.pickers.length > 0;
    if (!hasPickers) return;
    const isHunter = this.gameMode === GAME_MODES.HUNTER;
    const isDanger = isHunter ? item.role === WORD_ROLES.FAVORITE : item.role === WORD_ROLES.MINE;
    const isJackpot = isHunter ? item.role === WORD_ROLES.MINE : item.role === WORD_ROLES.FAVORITE;

    if (isDanger) {
      if (this.stageEl) {
        this.stageEl.classList.remove('shake-explosion');
        void this.stageEl.offsetWidth;
        this.stageEl.classList.add('shake-explosion');
      }
      if (this.flashOverlay) {
        this.flashOverlay.classList.remove('is-flashing');
        void this.flashOverlay.offsetWidth;
        this.flashOverlay.classList.add('is-flashing');
      }
      if (this.confetti) {
        this.confetti.burstExplosion(80, 1300);
      }
    } else if (isJackpot) {
      if (this.confetti) {
        this.confetti.start(90, 2600);
      }
    }
  }

  updateAnnouncerForCard(item) {
    if (!this.announcerBanner || !this.announcerText || !this.announcerIcon) return;

    const pickers = item.pickers || [];
    const boostPickers = pickers.filter((p) => p.isBoost).map((p) => p.playerName);
    const allNames = pickers.map((p) => p.playerName).join('・');
    const isHunter = this.gameMode === GAME_MODES.HUNTER;

    if (isHunter) {
      if (item.role === WORD_ROLES.MINE) {
        if (pickers.length > 0) {
          this.announcerBanner.className = 'reveal-announcer-banner all-finished';
          this.announcerIcon.textContent = '🎯';
          this.announcerText.textContent = boostPickers.length > 0
            ? `神スナイパー！！「${item.text}」は地雷！ 倍率ONの ${boostPickers.join('・')} が +60点獲得！！`
            : `見事的中！！「${item.text}」は地雷！ ${allNames} が +30点獲得！`;
        } else {
          this.announcerBanner.className = 'reveal-announcer-banner waiting-step';
          this.announcerIcon.textContent = '💣';
          this.announcerText.textContent = `「${item.text}」は地雷でした！（誰も当てられず…）`;
        }
      } else if (item.role === WORD_ROLES.FAVORITE) {
        if (pickers.length > 0) {
          this.announcerBanner.className = 'reveal-announcer-banner banner-mine-hit';
          this.announcerIcon.textContent = '💔';
          this.announcerText.textContent = boostPickers.length > 0
            ? `逆大惨事！！「${item.text}」は好きなワード！ 倍率ONの ${boostPickers.join('・')} が -60点！！`
            : `痛恨の逆地雷！！「${item.text}」は好きなワード！ ${allNames} が -20点！`;
        } else {
          this.announcerBanner.className = 'reveal-announcer-banner step-opened';
          this.announcerIcon.textContent = '💖';
          this.announcerText.textContent = `「${item.text}」は好きなワードでした！（全員回避！）`;
        }
      } else {
        this.announcerBanner.className = 'reveal-announcer-banner banner-normal-miss';
        this.announcerIcon.textContent = '💨';
        this.announcerText.textContent = pickers.length > 0
          ? `「${item.text}」は普通！ ${allNames} はハズレ！`
          : `「${item.text}」は普通ワードでした。`;
      }
      if (item.reason) {
        this.announcerText.textContent += `（主役の理由:「${item.reason}」）`;
      }
      return;
    }

    if (item.role === WORD_ROLES.MINE) {
      if (pickers.length > 0) {
        this.announcerBanner.className = 'reveal-announcer-banner banner-mine-hit';
        this.announcerIcon.textContent = '💥';
        if (boostPickers.length > 0) {
          this.announcerText.textContent = `大惨事！！「${item.text}」は地雷！ 倍率ONの ${boostPickers.join('・')} が -60点の大爆発！！`;
        } else {
          this.announcerText.textContent = `ドカーン！！「${item.text}」は地雷！ ${allNames} が爆発 (-20点)！！`;
        }
      } else {
        this.announcerBanner.className = 'reveal-announcer-banner banner-mine-safe';
        this.announcerIcon.textContent = '💣';
        this.announcerText.textContent = `「${item.text}」は地雷でした！ 全員見事に回避！`;
      }
    } else if (item.role === WORD_ROLES.FAVORITE) {
      if (pickers.length > 0) {
        this.announcerBanner.className = 'reveal-announcer-banner banner-fav-hit';
        this.announcerIcon.textContent = '💖';
        if (boostPickers.length > 0) {
          this.announcerText.textContent = `神読み炸裂！！「${item.text}」は好きなワード！ ${boostPickers.join('・')} が倍率ONで +50点！！`;
        } else {
          this.announcerText.textContent = `ナイス！「${item.text}」は好きなワード！ ${allNames} が +20点獲得！`;
        }
      } else {
        this.announcerBanner.className = 'reveal-announcer-banner waiting-step';
        this.announcerIcon.textContent = '💖';
        this.announcerText.textContent = `「${item.text}」は好きなワードでした！（誰も選ばず…）`;
      }
    } else {
      if (boostPickers.length > 0) {
        this.announcerBanner.className = 'reveal-announcer-banner banner-normal-miss';
        this.announcerIcon.textContent = '💨';
        this.announcerText.textContent = `「${item.text}」は普通！ 倍率ONの ${boostPickers.join('・')} は痛恨の空振り 0点！`;
      } else if (pickers.length > 0) {
        this.announcerBanner.className = 'reveal-announcer-banner step-opened';
        this.announcerIcon.textContent = '✅';
        this.announcerText.textContent = `「${item.text}」は普通（セーフ）！ ${allNames} が +10点獲得！`;
      } else {
        this.announcerBanner.className = 'reveal-announcer-banner step-opened';
        this.announcerIcon.textContent = '⚪';
        this.announcerText.textContent = `「${item.text}」は普通ワードでした。`;
      }
    }
    if (item.reason) {
      this.announcerText.textContent += `（主役の理由:「${item.reason}」）`;
    }
  }

  revealAll() {
    let anyMine = false;
    this.orderedSteps.forEach((idx) => {
      if (!this.revealedTargetIndices.has(idx)) {
        this.revealedTargetIndices.add(idx);
        const item = this.turnItems[idx];
        const els = this.cardElements[idx];
        if (item && els) {
          this.applyRevealedCardVisual(item, els);
          if (item.role === WORD_ROLES.MINE) anyMine = true;
        }
      }
    });
    if (anyMine) {
      this.triggerCardEffects({ role: WORD_ROLES.MINE });
    }
    this.finishReveal();
  }

  checkAllRevealed() {
    if (this.revealedTargetIndices.size >= this.orderedSteps.length) {
      this.finishReveal();
    }
  }

  finishReveal() {
    this.isFinished = true;

    if (this.controlsEl) {
      this.controlsEl.style.display = 'none';
    }
    if (this.guestControlsEl) {
      this.guestControlsEl.style.display = 'none';
    }

    if (this.announcerBanner && this.announcerIcon && this.announcerText) {
      if (this.endReason === 'mine_hit') {
        this.announcerBanner.className = 'reveal-announcer-banner banner-mine-hit';
        this.announcerIcon.textContent = '💥';
        this.announcerText.textContent = '地雷が踏まれました！このラウンド即終了！！';
      } else if (this.endReason === 'only_mines_left') {
        this.announcerBanner.className = 'reveal-announcer-banner all-finished';
        this.announcerIcon.textContent = '🛡️';
        this.announcerText.textContent = '完全クリア！！残りの未公開カードはすべて地雷でした！';
        if (this.confetti) {
          this.confetti.start(140, 3500);
        }
      } else if (this.endReason === 'quick_end' || this.endReason === 'hunter_end' || this.endReason === 'solo_end') {
        this.announcerBanner.className = 'reveal-announcer-banner all-finished';
        this.announcerIcon.textContent = '🎉';
        this.announcerText.textContent = 'すべてのワードがオープンしました！ラウンド結果を確認しましょう！';
      } else {
        this.announcerBanner.className = 'reveal-announcer-banner all-finished';
        this.announcerIcon.textContent = '✅';
        this.announcerText.textContent = `地雷なし！全員生還！！ 残り未公開 ${this.remainingUnopenedCount} 枚でターン ${this.turnNumber + 1} へ続行します！`;
      }
    }

    if (this.finishedCard) {
      this.finishedCard.style.display = 'block';
      this.finishedCard.classList.add('animate-fade-in-up');

      if (this.finishedIconEl && this.finishedTextEl) {
        if (this.endReason === 'mine_hit') {
          this.finishedIconEl.textContent = '💥';
          this.finishedTextEl.textContent = '地雷爆発によりラウンド終了！全ワードの正体を確認しよう';
        } else if (this.endReason === 'only_mines_left') {
          this.finishedIconEl.textContent = '🛡️';
          this.finishedTextEl.textContent = '地雷のみ残して完全クリア！お見事！';
        } else if (this.endReason === 'quick_end' || this.endReason === 'hunter_end' || this.endReason === 'solo_end') {
          this.finishedIconEl.textContent = '🎉';
          this.finishedTextEl.textContent = 'すべてのワードがオープンしました！';
        } else {
          this.finishedIconEl.textContent = '🔥';
          this.finishedTextEl.textContent = `生存成功！次はターン ${this.turnNumber + 1}（残り ${this.remainingUnopenedCount} 枚）`;
        }
      }

      if (this.btnGoResult) {
        this.btnGoResult.style.display = this.canControl ? 'flex' : 'none';
        if (this.endReason === null) {
          this.btnGoResult.textContent = `▶ ターン ${this.turnNumber + 1} へ進む ➔`;
          this.btnGoResult.className = 'btn btn-primary btn-block btn-lg btn-pulse';
        } else {
          this.btnGoResult.textContent = '📊 ラウンド結果を見る（全ワード公開） ➔';
          this.btnGoResult.className = 'btn btn-success btn-block btn-lg btn-pulse';
        }
      }

      if (this.finishedGuestWaitEl) {
        this.finishedGuestWaitEl.style.display = this.canControl ? 'none' : 'block';
      }
    }
  }

  updateAnnouncerInitial() {
    if (!this.announcerBanner || !this.announcerIcon || !this.announcerText) return;
    this.announcerBanner.className = 'reveal-announcer-banner waiting-step';
    this.announcerIcon.textContent = '🥁';
    if (this.gameMode === GAME_MODES.SURVIVAL) {
      this.announcerText.textContent = `ターン ${this.turnNumber} で選ばれた ${this.orderedSteps.length} 枚を開きます！地雷がなければ続行！`;
    } else if (this.gameMode === GAME_MODES.HUNTER) {
      this.announcerText.textContent = '地雷当てモード！カードをめくって主役の「💣 地雷」を当てたのは誰だ！？';
    } else {
      this.announcerText.textContent = '高速モード！カードをめくって一発勝負の結果を発表しましょう！';
    }
  }

  updateControlsUI() {
    if (!this.btnNext) return;
    const nextIdx = this.getNextUnrevealedIndex();
    if (nextIdx !== null && !this.isFinished) {
      const nextItem = this.turnItems[nextIdx];
      this.btnNext.style.display = '';
      this.btnNext.disabled = false;
      this.btnNext.textContent = `▶ 「${nextItem.text}」をめくる`;
    } else {
      this.btnNext.style.display = 'none';
      this.btnNext.disabled = true;
    }
  }

  cleanup() {
    if (this.confetti) {
      this.confetti.stop();
    }
    if (this.stageEl) {
      this.stageEl.classList.remove('shake-explosion');
    }
    if (this.flashOverlay) {
      this.flashOverlay.classList.remove('is-flashing');
    }
  }
}
