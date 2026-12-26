/**
 * ドラマチック段階オープン演出マネージャー (mine)
 * - 誰がどのワードを選んだか（🔥倍率ONバッジ付き）を表示した状態で全カード伏せスタート
 * - 主役またはホストが1枚ずつ（または一括で）オープンし、💣地雷 / 💖好き / ⚪普通 を発表！
 */

import { WORD_ROLES } from './config.js';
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

    this.itemBreakdown = [];
    this.itemImages = {};
    this.imageMode = 'text';
    this.canControl = false;
    this.revealedIndices = new Set();
    this.isFinished = false;
    this.orderedSteps = [];
    this.cardElements = [];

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

  initStage(resultPayload, { canControl, isRoomHostButNotRoundHost, roundHostName }) {
    this.cleanup();

    this.itemBreakdown = Array.isArray(resultPayload.itemBreakdown) ? resultPayload.itemBreakdown : [];
    this.itemImages = resultPayload.itemImages || {};
    this.imageMode = resultPayload.imageMode || 'text';
    this.canControl = Boolean(canControl);
    this.revealedIndices = new Set();
    this.isFinished = false;

    // 誰かが選んだカードを優先してめくる順を計算
    const pickedIndices = [];
    const unpickedIndices = [];
    this.itemBreakdown.forEach((item, idx) => {
      if (item.pickers && item.pickers.length > 0) {
        pickedIndices.push(idx);
      } else {
        unpickedIndices.push(idx);
      }
    });
    this.orderedSteps = [...pickedIndices, ...unpickedIndices];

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
  }

  renderCards() {
    if (!this.gridEl) return;
    this.gridEl.innerHTML = '';
    this.cardElements = [];

    this.itemBreakdown.forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = 'reveal-word-card is-hidden';
      card.dataset.index = String(idx);

      if (this.canControl) {
        card.classList.add('is-clickable');
        card.setAttribute('role', 'button');
        card.setAttribute('title', `「${item.text}」をめくる`);
        card.addEventListener('click', () => this.executeRevealIndex(idx));
      }

      // カード上部：正体バッジエリア（未公開時は 🔒）
      const statusBadge = document.createElement('div');
      statusBadge.className = 'reveal-card-status status-locked';
      statusBadge.textContent = this.canControl ? '🔒 クリックでめくる' : '🔒 未公開';

      // 画像ありモード対応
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

      // ワード名
      const wordTitle = document.createElement('div');
      wordTitle.className = 'reveal-card-word';
      wordTitle.textContent = item.text;

      // 選んだ人リスト
      const pickersWrap = document.createElement('div');
      pickersWrap.className = 'reveal-card-pickers';

      if (item.pickers && item.pickers.length > 0) {
        item.pickers.forEach((p) => {
          const chip = document.createElement('span');
          chip.className = `picker-chip ${p.isBoost ? 'picker-chip-boost' : 'picker-chip-normal'}`;
          chip.dataset.peerId = p.peerId;
          chip.textContent = p.isBoost ? `🔥 ${p.playerName} (倍率ON)` : `👤 ${p.playerName}`;
          pickersWrap.appendChild(chip);
        });
      } else {
        const noneEl = document.createElement('span');
        noneEl.className = 'picker-none-label';
        noneEl.textContent = '選択者なし';
        pickersWrap.appendChild(noneEl);
      }

      card.appendChild(statusBadge);
      card.appendChild(wordTitle);
      card.appendChild(pickersWrap);

      this.gridEl.appendChild(card);
      this.cardElements[idx] = { card, statusBadge, pickersWrap };
    });
  }

  getNextUnrevealedIndex() {
    return this.orderedSteps.find((idx) => !this.revealedIndices.has(idx)) ?? null;
  }

  executeRevealIndex(idx) {
    if (!this.canControl || this.isFinished) return;
    if (this.revealedIndices.has(idx)) return;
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
    if (this.revealedIndices.has(idx)) return;
    const item = this.itemBreakdown[idx];
    const els = this.cardElements[idx];
    if (!item || !els) return;

    this.revealedIndices.add(idx);
    const { card, statusBadge, pickersWrap } = els;

    card.classList.remove('is-hidden', 'is-clickable');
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

    // 選んだ人の結果チップを更新
    if (item.pickers && item.pickers.length > 0) {
      pickersWrap.innerHTML = '';
      item.pickers.forEach((p) => {
        const chip = document.createElement('span');
        const sign = p.score > 0 ? `+${p.score}` : `${p.score}`;
        let cls = 'picker-result-chip ';
        let label = '';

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

        chip.className = cls;
        chip.textContent = label;
        pickersWrap.appendChild(chip);
      });
    }

    this.triggerCardEffects(item);
    this.updateAnnouncerForCard(item);
    this.updateControlsUI();
    this.checkAllRevealed();
  }

  triggerCardEffects(item) {
    const hasPickers = item.pickers && item.pickers.length > 0;
    if (item.role === WORD_ROLES.MINE && hasPickers) {
      // 地雷爆発！画面揺れ + 赤フラッシュ + 爆発パーティクル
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
    } else if (item.role === WORD_ROLES.FAVORITE && hasPickers) {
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
  }

  revealAll() {
    this.itemBreakdown.forEach((_, idx) => {
      if (!this.revealedIndices.has(idx)) {
        this.revealCardVisualQuiet(idx);
      }
    });
    this.finishReveal();
  }

  revealCardVisualQuiet(idx) {
    if (this.revealedIndices.has(idx)) return;
    const item = this.itemBreakdown[idx];
    const els = this.cardElements[idx];
    if (!item || !els) return;

    this.revealedIndices.add(idx);
    const { card, statusBadge, pickersWrap } = els;
    card.classList.remove('is-hidden', 'is-clickable');
    card.classList.add('is-revealed', `role-${item.role}`);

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
      item.pickers.forEach((p) => {
        const chip = document.createElement('span');
        const sign = p.score > 0 ? `+${p.score}` : `${p.score}`;
        let cls = 'picker-result-chip ';
        let label = '';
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
        chip.className = cls;
        chip.textContent = label;
        pickersWrap.appendChild(chip);
      });
    }
  }

  checkAllRevealed() {
    if (this.revealedIndices.size >= this.itemBreakdown.length) {
      this.finishReveal();
    }
  }

  finishReveal() {
    this.isFinished = true;
    if (this.announcerBanner && this.announcerIcon && this.announcerText) {
      this.announcerBanner.className = 'reveal-announcer-banner all-finished';
      this.announcerIcon.textContent = '🎉';
      this.announcerText.textContent = 'すべてのワードの正体が明らかになりました！ラウンド結果を確認しましょう！';
    }
    if (this.controlsEl) {
      this.controlsEl.style.display = 'none';
    }
    if (this.guestControlsEl) {
      this.guestControlsEl.style.display = 'none';
    }
    if (this.finishedCard) {
      this.finishedCard.style.display = 'block';
      this.finishedCard.classList.add('animate-fade-in-up');
    }
  }

  updateAnnouncerInitial() {
    if (!this.announcerBanner || !this.announcerIcon || !this.announcerText) return;
    this.announcerBanner.className = 'reveal-announcer-banner waiting-step';
    this.announcerIcon.textContent = '🥁';
    this.announcerText.textContent = '誰がどのワードを選んだかが出揃いました！カードをめくって正体を暴きましょう！';
  }

  updateControlsUI() {
    if (!this.btnNext) return;
    const nextIdx = this.getNextUnrevealedIndex();
    if (nextIdx !== null && !this.isFinished) {
      const nextItem = this.itemBreakdown[nextIdx];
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
