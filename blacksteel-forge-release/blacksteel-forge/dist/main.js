(function () {
  "use strict";

  const MAX_LEVEL = 25;
  const INITIAL_GOLD = 1500;
  const INITIAL_PROTECTION_TICKETS = 1;
  const STORAGE_KEY = "blacksteel-forge-save-v1";
  const RANKING_STORAGE_KEY = "blacksteel-forge-ranking-v1";

  const ACHIEVEMENTS = [
    {
      id: "first-forge",
      title: "첫 담금질",
      description: "강화를 1회 시도",
      isUnlocked: (state) => state.stats.totalAttempts >= 1,
    },
    {
      id: "level-5",
      title: "견습 대장장이",
      description: "+5 달성",
      isUnlocked: (state) => state.highestLevel >= 5,
    },
    {
      id: "level-10",
      title: "숙련된 장인",
      description: "+10 달성",
      isUnlocked: (state) => state.highestLevel >= 10,
    },
    {
      id: "level-15",
      title: "위험 구간 진입",
      description: "+15 달성",
      isUnlocked: (state) => state.highestLevel >= 15,
    },
    {
      id: "critical-master",
      title: "번뜩인 칼날",
      description: "크리티컬 강화 1회",
      isUnlocked: (state) => state.stats.criticalCount >= 1,
    },
    {
      id: "break-memory",
      title: "재련의 기억",
      description: "파괴 후 재도전",
      isUnlocked: (state) => state.stats.destroyedCount >= 1,
    },
    {
      id: "gold-maker",
      title: "든든한 금고",
      description: "누적 5000 골드 획득",
      isUnlocked: (state) => state.stats.totalGoldEarned >= 5000,
    },
    {
      id: "shield-collector",
      title: "준비된 장인",
      description: "보호권 3장 보유",
      isUnlocked: (state) => state.protectionTickets >= 3,
    },
  ];

  function getEnhancementRates(currentLevel) {
    const targetLevel = Math.min(currentLevel + 1, MAX_LEVEL);
    const successChance = getSuccessChance(targetLevel);
    const criticalChance = targetLevel >= MAX_LEVEL ? 0 : targetLevel <= 10 ? 0.08 : 0.045;
    const downgradeChance = targetLevel <= 5 ? 0 : targetLevel <= 10 ? 0.35 : targetLevel < 15 ? 0.55 : 0.68;
    const destroyChance = currentLevel >= 15 ? Math.min(0.32, 0.04 + (currentLevel - 15) * 0.035) : 0;

    return {
      targetLevel,
      successChance,
      criticalChance,
      downgradeChance,
      destroyChance,
      cost: getEnhancementCost(currentLevel),
      difficultyLabel: targetLevel <= 5 ? "쉬움" : targetLevel <= 10 ? "보통" : "매우 어려움",
    };
  }

  function getEnhancementCost(currentLevel) {
    const targetLevel = Math.min(currentLevel + 1, MAX_LEVEL);

    if (targetLevel <= 5) {
      return 120 + currentLevel * 45;
    }

    if (targetLevel <= 10) {
      return 360 + currentLevel * 95;
    }

    return Math.round(840 + currentLevel * currentLevel * 52 + Math.max(0, currentLevel - 14) * 430);
  }

  function getProtectionTicketCost(ticketCount) {
    return 1100 + ticketCount * 250;
  }

  function formatPercent(value) {
    return `${Math.round(value * 100)}%`;
  }

  function getSuccessChance(targetLevel) {
    if (targetLevel <= 5) {
      return [0, 0.92, 0.88, 0.84, 0.8, 0.76][targetLevel] ?? 0.76;
    }

    if (targetLevel <= 10) {
      return [0, 0, 0, 0, 0, 0, 0.65, 0.58, 0.51, 0.44, 0.37][targetLevel] ?? 0.37;
    }

    return Math.max(0.06, 0.28 - (targetLevel - 11) * 0.025);
  }

  function collectUnlockedAchievements(state) {
    return ACHIEVEMENTS.filter((achievement) => achievement.isUnlocked(state)).map((achievement) => achievement.id);
  }

  function getNewAchievementIds(previousIds, nextIds) {
    return nextIds.filter((id) => !previousIds.includes(id));
  }

  function createDefaultState() {
    const now = Date.now();

    return {
      schemaVersion: 1,
      swordName: "월광의 검",
      level: 0,
      highestLevel: 0,
      gold: INITIAL_GOLD,
      protectionTickets: INITIAL_PROTECTION_TICKETS,
      achievements: [],
      logs: [
        {
          id: createId("log"),
          message: "대장간의 불이 켜졌습니다.",
          tone: "info",
          createdAt: now,
        },
      ],
      stats: {
        totalAttempts: 0,
        successCount: 0,
        failCount: 0,
        criticalCount: 0,
        destroyedCount: 0,
        workCount: 0,
        totalGoldEarned: INITIAL_GOLD,
      },
      createdAt: now,
      updatedAt: now,
    };
  }

  function loadGameState() {
    const savedText = window.localStorage.getItem(STORAGE_KEY);

    if (!savedText) {
      return createDefaultState();
    }

    try {
      return normalizeState(JSON.parse(savedText));
    } catch {
      return createDefaultState();
    }
  }

  function saveGameState(state) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, updatedAt: Date.now() }));
  }

  function createId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function normalizeState(value) {
    const fallback = createDefaultState();
    const stats = { ...fallback.stats, ...(value.stats ?? {}) };

    return {
      ...fallback,
      ...value,
      schemaVersion: 1,
      swordName: typeof value.swordName === "string" && value.swordName.trim() ? value.swordName.trim() : fallback.swordName,
      level: clampNumber(value.level, 0, 25, fallback.level),
      highestLevel: clampNumber(value.highestLevel, 0, 25, fallback.highestLevel),
      gold: clampNumber(value.gold, 0, 999999999, fallback.gold),
      protectionTickets: clampNumber(value.protectionTickets, 0, 999, fallback.protectionTickets),
      achievements: Array.isArray(value.achievements) ? value.achievements.filter((id) => typeof id === "string") : [],
      logs: Array.isArray(value.logs) ? value.logs.slice(0, 16) : fallback.logs,
      stats,
      createdAt: typeof value.createdAt === "number" ? value.createdAt : fallback.createdAt,
      updatedAt: typeof value.updatedAt === "number" ? value.updatedAt : fallback.updatedAt,
    };
  }

  function clampNumber(value, min, max, fallback) {
    return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
  }

  class LocalRankingService {
    getLeaderboard() {
      return this.readEntries();
    }

    submit(state) {
      const nextEntry = {
        id: createId("rank"),
        playerName: "Local Player",
        swordName: state.swordName,
        level: state.level,
        highestLevel: state.highestLevel,
        score: calculateScore(state),
        recordedAt: Date.now(),
      };
      const entries = [nextEntry, ...this.readEntries()]
        .sort((a, b) => b.score - a.score || b.recordedAt - a.recordedAt)
        .slice(0, 8);

      window.localStorage.setItem(RANKING_STORAGE_KEY, JSON.stringify(entries));
      return entries;
    }

    readEntries() {
      try {
        const value = JSON.parse(window.localStorage.getItem(RANKING_STORAGE_KEY) ?? "[]");
        return Array.isArray(value) ? value.filter(isRankingEntry) : [];
      } catch {
        return [];
      }
    }
  }

  function calculateScore(state) {
    return (
      state.level * 10000 +
      state.highestLevel * 850 +
      state.stats.successCount * 120 +
      state.stats.criticalCount * 700 +
      Math.floor(state.gold / 10)
    );
  }

  function isRankingEntry(value) {
    return (
      typeof value.id === "string" &&
      typeof value.swordName === "string" &&
      typeof value.level === "number" &&
      typeof value.highestLevel === "number" &&
      typeof value.score === "number" &&
      typeof value.recordedAt === "number"
    );
  }

  class GameEngine {
    constructor() {
      this.state = loadGameState();
      this.listeners = [];
      this.unlockAchievements();
      saveGameState(this.state);
    }

    getState() {
      return cloneState(this.state);
    }

    subscribe(listener) {
      this.listeners.push(listener);
      listener(this.getState());
    }

    attemptEnhancement(wantsProtection) {
      const levelBefore = this.state.level;
      const rates = getEnhancementRates(levelBefore);
      const usedProtection = wantsProtection && this.state.protectionTickets > 0;

      if (levelBefore >= MAX_LEVEL) {
        return this.block("이미 최고 강화 단계입니다.");
      }

      if (this.state.gold < rates.cost) {
        return this.block("골드가 부족합니다.");
      }

      this.state.gold -= rates.cost;
      this.state.stats.totalAttempts += 1;

      if (usedProtection) {
        this.state.protectionTickets -= 1;
      }

      let outcome = "fail";
      let message = "강화에 실패했습니다.";

      if (Math.random() < rates.successChance) {
        const isCritical = Math.random() < rates.criticalChance && levelBefore + 1 < MAX_LEVEL;
        const levelGain = isCritical ? 2 : 1;
        this.state.level = Math.min(MAX_LEVEL, levelBefore + levelGain);
        this.state.stats.successCount += 1;

        if (isCritical) {
          this.state.stats.criticalCount += 1;
          outcome = "critical";
          message = `크리티컬 강화! +${this.state.level} 달성`;
        } else {
          outcome = "success";
          message = `강화 성공! +${this.state.level} 달성`;
        }
      } else {
        this.state.stats.failCount += 1;
        const wouldDestroy = rates.destroyChance > 0 && Math.random() < rates.destroyChance;
        const wouldDowngrade = Math.random() < rates.downgradeChance;

        if (wouldDestroy && !usedProtection) {
          this.state.level = 0;
          this.state.stats.destroyedCount += 1;
          outcome = "destroyed";
          message = "검이 파괴되어 +0으로 돌아갔습니다.";
        } else if (wouldDowngrade && !usedProtection) {
          this.state.level = Math.max(0, levelBefore - 1);
          outcome = "downgrade";
          message = `강화 실패로 +${this.state.level} 단계가 되었습니다.`;
        } else if (usedProtection && (wouldDestroy || wouldDowngrade)) {
          outcome = "fail";
          message = "보호권이 하락 또는 파괴를 막았습니다.";
        }
      }

      this.state.highestLevel = Math.max(this.state.highestLevel, this.state.level);
      const unlockedAchievements = this.unlockAchievements();
      this.addLog(message, getToneByOutcome(outcome));
      this.addAchievementLogs(unlockedAchievements);
      this.commit();

      return {
        outcome,
        message,
        levelBefore,
        levelAfter: this.state.level,
        usedProtection,
        unlockedAchievements,
      };
    }

    earnGold() {
      const amount = 320 + Math.min(680, this.state.level * 34) + this.state.stats.workCount * 8;
      this.state.gold += amount;
      this.state.stats.workCount += 1;
      this.state.stats.totalGoldEarned += amount;
      const newAchievements = this.unlockAchievements();
      this.addLog(`${amount.toLocaleString("ko-KR")} 골드를 획득했습니다.`, "success");
      this.addAchievementLogs(newAchievements);
      this.commit();
    }

    buyProtectionTicket() {
      const cost = getProtectionTicketCost(this.state.protectionTickets);

      if (this.state.gold < cost) {
        this.addLog("보호권 구매에 필요한 골드가 부족합니다.", "warning");
        this.commit();
        return;
      }

      this.state.gold -= cost;
      this.state.protectionTickets += 1;
      const newAchievements = this.unlockAchievements();
      this.addLog(`보호권을 구매했습니다. (-${cost.toLocaleString("ko-KR")} 골드)`, "success");
      this.addAchievementLogs(newAchievements);
      this.commit();
    }

    renameSword(name) {
      const nextName = name.trim().slice(0, 18) || "이름 없는 검";

      if (this.state.swordName === nextName) {
        return;
      }

      this.state.swordName = nextName;
      this.addLog(`검 이름을 '${nextName}'으로 바꿨습니다.`, "info");
      this.commit();
    }

    reset() {
      this.state = createDefaultState();
      this.commit();
    }

    block(message) {
      this.addLog(message, "warning");
      this.commit();

      return {
        outcome: "blocked",
        message,
        levelBefore: this.state.level,
        levelAfter: this.state.level,
        usedProtection: false,
        unlockedAchievements: [],
      };
    }

    unlockAchievements() {
      const previousIds = this.state.achievements;
      const nextIds = collectUnlockedAchievements(this.state);
      const newIds = getNewAchievementIds(previousIds, nextIds);
      this.state.achievements = nextIds;

      return newIds;
    }

    addLog(message, tone) {
      const log = {
        id: createId("log"),
        message,
        tone,
        createdAt: Date.now(),
      };

      this.state.logs = [log, ...this.state.logs].slice(0, 16);
    }

    addAchievementLogs(achievementIds) {
      achievementIds.forEach((id) => {
        const achievement = ACHIEVEMENTS.find((item) => item.id === id);
        this.addLog(`업적 달성: ${achievement?.title ?? id}`, "warning");
      });
    }

    commit() {
      this.state.updatedAt = Date.now();
      saveGameState(this.state);
      this.listeners.forEach((listener) => listener(this.getState()));
    }
  }

  function cloneState(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function getToneByOutcome(outcome) {
    if (outcome === "success" || outcome === "critical") {
      return "success";
    }

    if (outcome === "destroyed") {
      return "danger";
    }

    if (outcome === "downgrade" || outcome === "blocked") {
      return "warning";
    }

    return "info";
  }

  class GameUI {
    constructor(engine) {
      this.engine = engine;
      this.rankingService = new LocalRankingService();
      this.rankingEntries = this.rankingService.getLeaderboard();
      this.bindEvents();
      this.engine.subscribe((state) => this.render(state));
    }

    bindEvents() {
      const enhanceButton = getElement("enhanceButton");
      const earnGoldButton = getElement("earnGoldButton");
      const buyProtectionButton = getElement("buyProtectionButton");
      const resetButton = getElement("resetButton");
      const swordNameInput = getElement("swordNameInput");

      enhanceButton.addEventListener("click", () => {
        const stateBefore = this.engine.getState();
        const result = this.engine.attemptEnhancement(getElement("protectionToggle").checked);

        if (result.outcome !== "blocked") {
          this.rankingEntries = this.rankingService.submit(this.engine.getState());
        }

        this.playOutcomeAnimation(result, stateBefore.level);
      });

      earnGoldButton.addEventListener("click", () => this.engine.earnGold());
      buyProtectionButton.addEventListener("click", () => this.engine.buyProtectionTicket());
      resetButton.addEventListener("click", () => {
        if (window.confirm("현재 저장 데이터를 지우고 새 검으로 시작할까요?")) {
          this.engine.reset();
          this.rankingEntries = this.rankingService.getLeaderboard();
        }
      });

      swordNameInput.addEventListener("change", () => this.engine.renameSword(swordNameInput.value));
      document.addEventListener("pointerdown", (event) => createClickRipple(event));
    }

    render(state) {
      const rates = getEnhancementRates(state.level);
      const canEnhance = state.level < MAX_LEVEL && state.gold >= rates.cost;
      const protectionToggle = getElement("protectionToggle");
      const protectable = state.protectionTickets > 0 && state.level < MAX_LEVEL;

      setText("goldAmount", state.gold.toLocaleString("ko-KR"));
      setText("ticketAmount", `${state.protectionTickets}`);
      setText("bestLevel", `+${state.highestLevel}`);
      setText("forgeTitle", state.swordName);
      setText("swordLevel", `+${state.level}`);
      setText("successChance", formatPercent(rates.successChance));
      setText("criticalChance", formatPercent(rates.criticalChance));
      setText("downgradeChance", formatPercent(rates.downgradeChance));
      setText("destroyChance", formatPercent(rates.destroyChance));
      setText("difficultyLabel", rates.difficultyLabel);
      setText("enhanceCost", state.level >= MAX_LEVEL ? "MAX" : rates.cost.toLocaleString("ko-KR"));
      setText(
        "saveState",
        `자동 저장됨 ${new Date(state.updatedAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}`,
      );

      getElement("swordNameInput").value = state.swordName;
      getElement("enhanceButton").disabled = !canEnhance;
      setText("buyProtectionText", `보호권 구매 (${getProtectionTicketCost(state.protectionTickets).toLocaleString("ko-KR")})`);

      protectionToggle.disabled = !protectable;
      if (!protectable) {
        protectionToggle.checked = false;
      }

      this.renderAchievements(state);
      this.renderLogs(state);
      this.renderRanking();
    }

    renderAchievements(state) {
      const list = getElement("achievementList");
      list.replaceChildren(
        ...ACHIEVEMENTS.map((achievement) => {
          const item = document.createElement("article");
          const unlocked = state.achievements.includes(achievement.id);
          item.className = `achievement ${unlocked ? "is-unlocked" : "is-locked"}`;
          item.innerHTML = `<strong>${achievement.title}</strong><span>${achievement.description}</span>`;
          return item;
        }),
      );
    }

    renderLogs(state) {
      const list = getElement("logList");
      list.replaceChildren(
        ...state.logs.map((log) => {
          const item = document.createElement("li");
          item.className = log.tone;
          item.textContent = log.message;
          return item;
        }),
      );
    }

    renderRanking() {
      const list = getElement("rankingList");
      const entries = this.rankingEntries.length > 0 ? this.rankingEntries : this.rankingService.getLeaderboard();

      if (entries.length === 0) {
        const empty = document.createElement("li");
        empty.textContent = "첫 강화 기록을 기다리는 중";
        list.replaceChildren(empty);
        return;
      }

      list.replaceChildren(
        ...entries.map((entry, index) => {
          const item = document.createElement("li");
          const rankNumber = document.createElement("span");
          const rankName = document.createElement("span");
          const rankScore = document.createElement("span");
          rankNumber.className = "rank-number";
          rankName.className = "rank-name";
          rankScore.className = "rank-score";
          rankNumber.textContent = `#${index + 1}`;
          rankName.textContent = `${entry.swordName} +${entry.level}`;
          rankScore.textContent = entry.score.toLocaleString("ko-KR");
          item.append(rankNumber, rankName, rankScore);
          return item;
        }),
      );
    }

    playOutcomeAnimation(result, previousLevel) {
      const scene = getElement("forgeScene");
      const toast = getElement("outcomeToast");
      const outcomeClass = result.outcome === "fail" && result.levelAfter < previousLevel ? "downgrade" : result.outcome;

      scene.classList.remove("is-success", "is-critical", "is-fail", "is-downgrade", "is-destroyed");
      void scene.offsetWidth;
      scene.classList.add(`is-${outcomeClass}`);

      toast.textContent = result.message;
      toast.classList.add("is-visible");

      window.setTimeout(() => {
        scene.classList.remove(`is-${outcomeClass}`);
        toast.classList.remove("is-visible");
      }, 900);
    }
  }

  function getElement(id) {
    const element = document.getElementById(id);

    if (!element) {
      throw new Error(`Element not found: ${id}`);
    }

    return element;
  }

  function setText(id, value) {
    getElement(id).textContent = value;
  }

  function createClickRipple(event) {
    const target = event.target instanceof Element ? event.target.closest(".interactive") : null;

    if (!(target instanceof HTMLElement) || target.hasAttribute("disabled")) {
      return;
    }

    const rect = target.getBoundingClientRect();
    const ripple = document.createElement("span");
    ripple.className = "click-ripple";
    ripple.style.left = `${event.clientX - rect.left}px`;
    ripple.style.top = `${event.clientY - rect.top}px`;
    target.appendChild(ripple);
    window.setTimeout(() => ripple.remove(), 560);
  }

  window.addEventListener("DOMContentLoaded", () => {
    new GameUI(new GameEngine());
  });
})();
