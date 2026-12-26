/**
 * 最終総合順位 & 特別賞 ドラマチック発表演出マネージャー (mine)
 */

import { ConfettiManager } from './confetti.js';

export class FinalRevealManager {
  constructor({
    confettiCanvas,
    onFinished,
    onBroadcastStep
  }) {
    this.confetti = confettiCanvas ? new ConfettiManager(confettiCanvas) : null;
    this.onFinished = onFinished;
    this.onBroadcastStep = onBroadcastStep;

    this.standings = [];
    this.specialAwards = [];
    this.steps = [];
    this.uniqueRanksAsc = [];
    this.revealedRanks = new Set();
    this.isFinished = false;
    this.isHost = false;

    this.listEl = null;
    this.announcerBanner = null;
    this.announcerIcon = null;
    this.announcerText = null;
    this.hostControlsEl = null;
    this.guestControlsEl = null;
    this.rankPickersEl = null;
    this.btnNext = null;
    this.btnSkip = null;
    this.finishedCard = null;
    this.btnBackLobby = null;
    this.totalRoundsEl = null;
    this.winnerMsgEl = null;
    this.awardsSectionEl = null;
    this.awardsGridEl = null;
    this.rowElements = {};
  }

  bindElements({
    listEl,
    announcerBanner,
    announcerIcon,
    announcerText,
    hostControlsEl,
    guestControlsEl,
    rankPickersEl,
    btnNext,
    btnSkip,
    finishedCard,
    btnBackLobby,
    totalRoundsEl,
    winnerMsgEl,
    awardsSectionEl,
    awardsGridEl
  }) {
    this.listEl = listEl;
    this.announcerBanner = announcerBanner;
    this.announcerIcon = announcerIcon;
    this.announcerText = announcerText;
    this.hostControlsEl = hostControlsEl;
    this.guestControlsEl = guestControlsEl;
    this.rankPickersEl = rankPickersEl;
    this.btnNext = btnNext;
    this.btnSkip = btnSkip;
    this.finishedCard = finishedCard;
    this.btnBackLobby = btnBackLobby;
    this.totalRoundsEl = totalRoundsEl;
    this.winnerMsgEl = winnerMsgEl;
    this.awardsSectionEl = awardsSectionEl;
    this.awardsGridEl = awardsGridEl;

    if (this.btnNext) {
      this.btnNext.addEventListener('click', () => this.executeStep());
    }
    if (this.btnSkip) {
      this.btnSkip.addEventListener('click', () => this.skipToAll());
    }
    if (this.btnBackLobby) {
      this.btnBackLobby.addEventListener('click', () => {
        if (this.onFinished) this.onFinished();
      });
    }
  }

  initStage(cumulativeScores, specialAwards = [], totalRounds = 1, isHost = false) {
    this.cleanup();
    this.isHost = Boolean(isHost);
    this.specialAwards = Array.isArray(specialAwards) ? specialAwards : [];
    this.revealedRanks = new Set();
    this.isFinished = false;

    if (this.totalRoundsEl) {
      this.totalRoundsEl.textContent = `全${totalRounds}ラウンド終了`;
    }

    const sorted = [...(cumulativeScores || [])].sort((a, b) => (b.totalScore || 0) - (a.totalScore || 0));
    let currentRank = 1;
    this.standings = sorted.map((p, idx) => {
      if (idx > 0 && p.totalScore < sorted[idx - 1].totalScore) {
        currentRank = idx + 1;
      }
      return {
        ...p,
        rank: currentRank
      };
    });

    const uniqueRanks = Array.from(new Set(this.standings.map((s) => s.rank)));
    this.steps = [...uniqueRanks].sort((a, b) => b - a);
    this.uniqueRanksAsc = [...uniqueRanks].sort((a, b) => a - b);

    if (this.btnNext) {
      this.btnNext.style.display = '';
      this.btnNext.disabled = false;
    }
    if (this.finishedCard) {
      this.finishedCard.style.display = 'none';
      this.finishedCard.classList.remove('animate-fade-in-up');
    }
    if (this.awardsSectionEl) {
      this.awardsSectionEl.style.display = 'none';
    }
    if (this.hostControlsEl) {
      this.hostControlsEl.style.display = this.isHost ? 'flex' : 'none';
    }
    if (this.guestControlsEl) {
      this.guestControlsEl.style.display = this.isHost ? 'none' : 'flex';
    }

    this.renderStandings();
    this.renderRankPickers();
    this.renderSpecialAwards();
    this.updateAnnouncerInitial();
    this.updateControlsUI();

    const lowestRank = this.getNextUnrevealedRank();
    if (lowestRank !== null) {
      this.highlightActiveRank(lowestRank);
    }
  }

  renderStandings() {
    if (!this.listEl) return;
    this.listEl.innerHTML = '';
    this.rowElements = {};

    this.standings.forEach((player) => {
      const rank = player.rank;
      const row = document.createElement('div');
      row.className = `final-rank-row rank-level-${rank}`;
      row.dataset.rank = String(rank);

      const badge = document.createElement('div');
      badge.className = `final-rank-badge rank-badge-${rank}`;
      if (rank === 1) {
        badge.textContent = '👑 1位';
      } else if (rank === 2) {
        badge.textContent = '🥈 2位';
      } else if (rank === 3) {
        badge.textContent = '🥉 3位';
      } else {
        badge.textContent = `${rank}位`;
      }

      const slot = document.createElement('div');
      slot.className = 'final-rank-slot';

      const shroud = document.createElement('div');
      shroud.className = 'reveal-shroud';

      if (this.isHost) {
        shroud.classList.add('is-clickable');
        shroud.setAttribute('role', 'button');
        shroud.setAttribute('title', `クリックして【第${rank}位】を発表`);
        shroud.innerHTML = `
          <div class="reveal-shroud-content single-mystery-panel">
            <div class="mystery-lock-badge">
              <span class="mystery-lock-icon">🔒</span>
              <span class="mystery-lock-text">未発表 (クリックで発表)</span>
            </div>
          </div>
        `;
        shroud.addEventListener('click', (e) => {
          e.stopPropagation();
          this.executeStep(rank);
        });
      } else {
        shroud.innerHTML = `
          <div class="reveal-shroud-content single-mystery-panel">
            <div class="mystery-lock-badge">
              <span class="mystery-lock-icon">🔒</span>
              <span class="mystery-lock-text">未発表</span>
            </div>
          </div>
        `;
      }

      const infoContainer = document.createElement('div');
      infoContainer.className = 'final-player-info';
      infoContainer.style.display = 'none';

      const nameEl = document.createElement('div');
      nameEl.className = 'final-player-name';
      nameEl.textContent = player.playerName || 'プレイヤー';

      const scoreEl = document.createElement('div');
      scoreEl.className = 'final-player-score';
      const scoreNum = document.createElement('span');
      scoreNum.className = 'score-num';
      scoreNum.textContent = String(player.totalScore || 0);
      const scoreUnit = document.createElement('span');
      scoreUnit.className = 'score-unit';
      scoreUnit.textContent = '点';
      scoreEl.appendChild(scoreNum);
      scoreEl.appendChild(scoreUnit);

      infoContainer.appendChild(nameEl);
      infoContainer.appendChild(scoreEl);

      slot.appendChild(shroud);
      slot.appendChild(infoContainer);

      row.appendChild(badge);
      row.appendChild(slot);
      this.listEl.appendChild(row);

      if (!this.rowElements[rank]) {
        this.rowElements[rank] = [];
      }
      this.rowElements[rank].push({ row, shroud, infoContainer });
    });
  }

  renderSpecialAwards() {
    if (!this.awardsGridEl) return;
    this.awardsGridEl.innerHTML = '';

    if (!this.specialAwards || this.specialAwards.length === 0) {
      return;
    }

    this.specialAwards.forEach((award) => {
      const card = document.createElement('div');
      card.className = `special-award-card award-accent-${award.accent || 'gold'}`;

      const iconEl = document.createElement('div');
      iconEl.className = 'special-award-icon';
      iconEl.textContent = award.icon || '🏅';

      const bodyEl = document.createElement('div');
      bodyEl.className = 'special-award-body';

      const titleEl = document.createElement('div');
      titleEl.className = 'special-award-title';
      titleEl.textContent = award.title;

      const winnersEl = document.createElement('div');
      winnersEl.className = 'special-award-winners';
      winnersEl.textContent = award.winners.join(' / ');

      const detailEl = document.createElement('div');
      detailEl.className = 'special-award-detail';
      detailEl.textContent = award.detail;

      bodyEl.appendChild(titleEl);
      bodyEl.appendChild(winnersEl);
      bodyEl.appendChild(detailEl);

      card.appendChild(iconEl);
      card.appendChild(bodyEl);
      this.awardsGridEl.appendChild(card);
    });
  }

  renderRankPickers() {
    if (!this.rankPickersEl) return;
    this.rankPickersEl.innerHTML = '';

    this.uniqueRanksAsc.forEach((rank) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      let pickClass = 'btn-pick-final-other';
      let label = `${rank}位`;
      if (rank === 1) {
        pickClass = 'btn-pick-final-1';
        label = '👑 1位 (優勝)';
      } else if (rank === 2) {
        pickClass = 'btn-pick-final-2';
        label = '🥈 2位';
      } else if (rank === 3) {
        pickClass = 'btn-pick-final-3';
        label = '🥉 3位';
      }

      btn.className = `btn btn-rank-pick ${pickClass}`;
      btn.dataset.rank = String(rank);
      btn.textContent = label;

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.executeStep(rank);
      });

      this.rankPickersEl.appendChild(btn);
    });
  }

  highlightActiveRank(targetRank) {
    Object.keys(this.rowElements).forEach((rStr) => {
      const r = Number(rStr);
      const rows = this.rowElements[r] || [];
      rows.forEach(({ row }) => {
        if (r === targetRank && !this.revealedRanks.has(r)) {
          row.classList.add('is-active-target');
          if (r === 1) {
            row.classList.add('is-first-place-climax');
          }
        } else {
          row.classList.remove('is-active-target');
          if (r !== 1) {
            row.classList.remove('is-first-place-climax');
          }
        }
      });
    });
  }

  getNextUnrevealedRank() {
    return this.steps.find((r) => !this.revealedRanks.has(r)) ?? null;
  }

  executeStep(targetRank = null) {
    if (!this.isHost || this.isFinished) return;
    const rankToOpen = targetRank !== null ? targetRank : this.getNextUnrevealedRank();
    if (rankToOpen === null || this.revealedRanks.has(rankToOpen)) return;

    this.revealRank(rankToOpen);
    if (this.onBroadcastStep) {
      this.onBroadcastStep({ rank: rankToOpen });
    }
  }

  revealRank(rank) {
    if (this.revealedRanks.has(rank)) return;
    this.revealedRanks.add(rank);
    const rows = this.rowElements[rank] || [];

    if (rank === 1) {
      if (this.announcerBanner) {
        this.announcerBanner.className = 'reveal-announcer-banner climax-drumroll';
        this.announcerIcon.textContent = '🌟';
        this.announcerText.textContent = 'そして栄えある【総合優勝・第1位】は……！？';
      }
      rows.forEach(({ row }) => row.classList.add('is-first-place-climax'));

      setTimeout(() => {
        this.openRankSlotVisual(rank);
        if (this.confetti) {
          this.confetti.start(160, 5000);
        }

        const winners = this.standings.filter((s) => s.rank === 1);
        const winnerNames = winners.map((w) => w.playerName).join('・');
        const winnerScore = winners[0] ? winners[0].totalScore : 0;

        if (this.announcerBanner) {
          this.announcerBanner.className = 'reveal-announcer-banner climax-opened';
          this.announcerIcon.textContent = '🏆';
          this.announcerText.textContent = `🎉 総合優勝は 【${winnerNames}】 さん (${winnerScore}点) です！！`;
        }
        if (this.winnerMsgEl) {
          this.winnerMsgEl.textContent = `👑 総合優勝: ${winnerNames} さん (${winnerScore}点)！おめでとうございます！`;
        }

        this.updateControlsUI();
        this.checkAllRevealed();
      }, 1100);
    } else {
      this.openRankSlotVisual(rank);
      const players = this.standings.filter((s) => s.rank === rank);
      const names = players.map((p) => `${p.playerName} (${p.totalScore}点)`).join('、');

      if (this.announcerBanner) {
        this.announcerBanner.className = 'reveal-announcer-banner step-opened';
        this.announcerIcon.textContent = rank <= 3 ? '🥉' : '✨';
        this.announcerText.textContent = `【第${rank}位】発表！ ➔ ${names}`;
      }
      this.updateControlsUI();
      this.checkAllRevealed();
    }
  }

  checkAllRevealed() {
    const isAllDone = this.steps.every((r) => this.revealedRanks.has(r));
    if (isAllDone) {
      this.finishReveal();
    } else {
      const nextCandidate = this.getNextUnrevealedRank();
      if (nextCandidate !== null) {
        this.highlightActiveRank(nextCandidate);
      }
    }
  }

  openRankSlotVisual(rank) {
    const rows = this.rowElements[rank] || [];
    rows.forEach(({ row, shroud, infoContainer }) => {
      row.classList.remove('is-active-target');
      row.classList.add('is-revealed');
      shroud.classList.add('shroud-vanish');
      setTimeout(() => {
        shroud.style.display = 'none';
      }, 280);
      infoContainer.style.display = 'flex';
    });
  }

  finishReveal() {
    this.isFinished = true;
    this.steps.forEach((r) => {
      if (!this.revealedRanks.has(r)) {
        this.openRankSlotVisual(r);
      }
    });

    if (this.announcerBanner) {
      this.announcerBanner.className = 'reveal-announcer-banner all-finished';
      this.announcerIcon.textContent = '🎉';
      this.announcerText.textContent = '全順位と特別賞の発表が完了しました！';
    }
    if (this.btnNext) {
      this.btnNext.style.display = 'none';
    }
    if (this.hostControlsEl) {
      this.hostControlsEl.style.display = 'none';
    }
    if (this.guestControlsEl) {
      this.guestControlsEl.style.display = 'none';
    }
    if (this.awardsSectionEl && this.specialAwards.length > 0) {
      this.awardsSectionEl.style.display = 'block';
      this.awardsSectionEl.classList.add('animate-fade-in-up');
    }
    if (this.finishedCard) {
      this.finishedCard.style.display = 'block';
      this.finishedCard.classList.add('animate-fade-in-up');
    }

    this.updateControlsUI();
  }

  skipToAll() {
    if (this.isHost && this.onBroadcastStep) {
      this.onBroadcastStep({ skipAll: true });
    }
    this.steps.forEach((r) => {
      this.revealedRanks.add(r);
      this.openRankSlotVisual(r);
    });
    const winners = this.standings.filter((s) => s.rank === 1);
    const winnerNames = winners.map((w) => w.playerName).join('・');
    const winnerScore = winners[0] ? winners[0].totalScore : 0;
    if (this.winnerMsgEl && winnerNames) {
      this.winnerMsgEl.textContent = `👑 総合優勝: ${winnerNames} さん (${winnerScore}点)！おめでとうございます！`;
    }
    if (this.confetti) {
      this.confetti.start(140, 4000);
    }
    this.finishReveal();
  }

  updateAnnouncerInitial() {
    if (!this.announcerBanner || !this.announcerText || !this.announcerIcon) return;
    this.announcerIcon.textContent = '🥁';
    this.announcerText.textContent = '好きな順位を選んで発表できます！最下位から順に発表することも可能です。';
    this.announcerBanner.className = 'reveal-announcer-banner waiting-step';
  }

  updateControlsUI() {
    if (this.rankPickersEl) {
      const buttons = this.rankPickersEl.querySelectorAll('.btn-rank-pick');
      buttons.forEach((btn) => {
        const rank = Number(btn.dataset.rank);
        if (this.revealedRanks.has(rank)) {
          btn.disabled = true;
          btn.classList.add('is-opened');
          btn.textContent = `✅ ${rank}位 発表済`;
        } else {
          btn.disabled = false;
          btn.classList.remove('is-opened');
          if (rank === 1) {
            btn.textContent = '👑 1位 (優勝)';
          } else if (rank === 2) {
            btn.textContent = '🥈 2位';
          } else if (rank === 3) {
            btn.textContent = '🥉 3位';
          } else {
            btn.textContent = `${rank}位`;
          }
        }
      });
    }

    if (this.btnNext) {
      const nextRank = this.getNextUnrevealedRank();
      if (nextRank !== null && !this.isFinished) {
        this.btnNext.style.display = '';
        this.btnNext.disabled = false;
        if (nextRank === 1) {
          this.btnNext.textContent = '👑 【第1位（優勝）】を発表！';
          this.btnNext.className = 'btn btn-warning btn-reveal-action btn-pulse';
        } else {
          this.btnNext.textContent = `▶ 【第${nextRank}位】を発表`;
          this.btnNext.className = 'btn btn-primary btn-reveal-action';
        }
      } else {
        this.btnNext.style.display = 'none';
        this.btnNext.disabled = true;
      }
    }
  }

  syncStepFromHost(payload) {
    if (!payload) return;
    if (payload.skipAll) {
      this.steps.forEach((r) => {
        this.revealedRanks.add(r);
        this.openRankSlotVisual(r);
      });
      const winners = this.standings.filter((s) => s.rank === 1);
      const winnerNames = winners.map((w) => w.playerName).join('・');
      const winnerScore = winners[0] ? winners[0].totalScore : 0;
      if (this.winnerMsgEl && winnerNames) {
        this.winnerMsgEl.textContent = `👑 総合優勝: ${winnerNames} さん (${winnerScore}点)！おめでとうございます！`;
      }
      if (this.confetti) {
        this.confetti.start(140, 4000);
      }
      this.finishReveal();
      return;
    }
    if (typeof payload.rank === 'number' && !this.revealedRanks.has(payload.rank)) {
      this.revealRank(payload.rank);
    }
  }

  cleanup() {
    if (this.confetti) {
      this.confetti.stop();
    }
  }
}
