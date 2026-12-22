(() => {
  const STORAGE_KEY = "zone_conquest_save_v3";
  const PLAYER_COLORS = ["#00a8ff", "#ff4d6d", "#2ecc71", "#ff9f1c"];
  const CARD_TYPES = ["Ring", "Speed", "Roboter"];
  const TRADE_BONUSES = [4, 6, 8, 10, 12, 15, 20, 25, 30];

  const PHASE_LABELS = {
    setup: "Setup",
    reinforce: "Verstärken",
    attack: "Angriff",
    fortify: "Verschieben",
    done_fortify: "Bereit zum Beenden",
    ai_turn: "KI-Zug",
    gameover: "Spielende"
  };

  const state = {
    players: [],
    currentPlayerIdx: 0,
    phase: "setup",
    winMode: "mission",
    winPercent: 60,
    reinforcementsLeft: 0,
    conqueredThisTurn: false,
    tradeCount: 0,
    deck: [],
    territories: {},
    selectedId: null,
    pendingAttack: null,
    pendingFortify: null,
    aiQueue: [],
    aiAutoTimer: null,
    aiSkipToHuman: false,
    log: []
  };

  const conqueringZones = new Set();
  const $ = (id) => document.getElementById(id);

  function saveGame() {
    if (state.phase === "setup") return;
    const copy = { ...state, aiAutoTimer: null };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(copy));
  }

  function loadGame() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed.players || !parsed.players.length) return false;
      Object.assign(state, parsed, {
        aiAutoTimer: null,
        aiSkipToHuman: false,
        pendingFortify: null
      });
      return true;
    } catch {
      return false;
    }
  }

  function addLog(msg) {
    state.log.unshift(msg);
    if (state.log.length > 40) state.log.pop();
    renderLog();
  }

  function buildDeck() {
    const deck = [];
    TERRITORIES.forEach((t, i) => {
      deck.push({ id: `c_${i}_${Math.random().toString(36).slice(2, 6)}`, type: CARD_TYPES[i % 3], territoryId: t.id });
    });
    deck.push({ id: "joker_1", type: "Joker", territoryId: null });
    deck.push({ id: "joker_2", type: "Joker", territoryId: null });
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function generateBalancedMissions(playerCount) {
    const pool = [
      { text: "Halte 2 Kontinente komplett." },
      { text: "Erobere mindestens 10 Zonen insgesamt." },
      { text: "Halte 8 Zonen mit jeweils mindestens 2 Einheiten." },
      { text: "Halte Green Hill Block und Ice Cap Block komplett." },
      { text: "Halte Chemical Block und Sky Sanctuary komplett." }
    ];
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    return Array.from({ length: playerCount }, (_, i) => shuffled[i % shuffled.length]);
  }

  function countOwnedTerritories(pIdx) {
    return TERRITORIES.filter(t => state.territories[t.id]?.owner === pIdx).length;
  }

  function isPlayerEliminated(pIdx) {
    return countOwnedTerritories(pIdx) === 0;
  }

  function ownsContinent(pIdx, cKey) {
    return TERRITORIES.filter(t => t.continent === cKey).every(t => state.territories[t.id]?.owner === pIdx);
  }

  function countOwnedContinents(pIdx) {
    return Object.keys(CONTINENTS).filter(c => ownsContinent(pIdx, c)).length;
  }

  function hasOwnedPath(startId, targetId, ownerIdx) {
    if (startId === targetId) return false;
    const visited = new Set([startId]);
    const queue = [startId];

    while (queue.length) {
      const curId = queue.shift();
      const curObj = TERRITORIES.find(t => t.id === curId);
      if (!curObj) continue;

      for (const nId of curObj.neighbors) {
        if (visited.has(nId)) continue;
        if (state.territories[nId]?.owner !== ownerIdx) continue;
        if (nId === targetId) return true;
        visited.add(nId);
        queue.push(nId);
      }
    }
    return false;
  }

  function toggleWinPercentField() {
    $("winPercentField").classList.toggle("hidden", $("winMode").value !== "percent");
  }

  function renderSetupRows() {
    const count = Number($("playerCount").value);
    const wrap = $("playerConfigs");
    wrap.innerHTML = "";
    for (let i = 0; i < count; i++) {
      const row = document.createElement("div");
      row.className = "player-row";
      const isAiDefault = i > 0;
      row.innerHTML = `
        <input type="text" id="pName_${i}" value="Spieler ${i + 1}" />
        <select id="pType_${i}">
          <option value="human" ${!isAiDefault ? "selected" : ""}>Mensch</option>
          <option value="ai" ${isAiDefault ? "selected" : ""}>KI</option>
        </select>
        <select id="pDiff_${i}" class="${isAiDefault ? "" : "hidden"}">
          <option value="easy">Leicht</option>
          <option value="medium" selected>Mittel</option>
          <option value="hard">Schwer</option>
        </select>
      `;
      wrap.appendChild(row);
      const typeSel = $(`pType_${i}`);
      const diffSel = $(`pDiff_${i}`);
      typeSel.addEventListener("change", () => {
        diffSel.classList.toggle("hidden", typeSel.value !== "ai");
      });
    }
  }

  function startNewGame() {
    stopAiAuto();
    const count = Number($("playerCount").value);
    state.winMode = $("winMode").value;
    state.winPercent = Number($("winPercent").value);
    const missions = generateBalancedMissions(count);

    state.players = Array.from({ length: count }, (_, i) => ({
      id: i,
      name: $(`pName_${i}`).value.trim() || `Spieler ${i + 1}`,
      type: $(`pType_${i}`).value,
      difficulty: $(`pDiff_${i}`).value,
      color: PLAYER_COLORS[i],
      cards: [],
      missionText: missions[i].text,
      missionType: i % 5
    }));

    state.deck = buildDeck();
    state.tradeCount = 0;
    state.log = [];
    state.selectedId = null;
    state.pendingAttack = null;
    state.pendingFortify = null;
    state.aiQueue = [];
    state.aiSkipToHuman = false;
    conqueringZones.clear();

    const shuffledTerr = [...TERRITORIES].sort(() => Math.random() - 0.5);
    shuffledTerr.forEach((t, idx) => {
      state.territories[t.id] = { owner: idx % count, troops: 2 };
    });

    state.currentPlayerIdx = 0;
    $("setupModal").classList.remove("open");
    addLog(`Partie gestartet (Ziel: ${formatWinGoal()}).`);
    beginTurn();
  }

  function formatWinGoal() {
    if (state.winMode === "percent") return `${state.winPercent} % der Zonen`;
    if (state.winMode === "continents") return "2 Kontinente komplett";
    return "Geheimmission";
  }

  function getMissionCheck(player) {
    switch (player.missionType) {
      case 0: return () => countOwnedContinents(player.id) >= 2;
      case 1: return () => countOwnedTerritories(player.id) >= 10;
      case 2: return () => TERRITORIES.filter(t => state.territories[t.id].owner === player.id && state.territories[t.id].troops >= 2).length >= 8;
      case 3: return () => ownsContinent(player.id, "greenhill") && ownsContinent(player.id, "icecap");
      default: return () => ownsContinent(player.id, "chemical") && ownsContinent(player.id, "sky");
    }
  }

  function checkVictory() {
    const p = state.players[state.currentPlayerIdx];
    const owned = countOwnedTerritories(p.id);
    const activePlayers = state.players.filter((_, idx) => !isPlayerEliminated(idx));
    let won = false;

    if (activePlayers.length === 1 && activePlayers[0].id === p.id) won = true;
    if (state.winMode === "percent") won = won || (owned / TERRITORIES.length) * 100 >= state.winPercent;
    if (state.winMode === "continents") won = won || countOwnedContinents(p.id) >= 2;
    if (state.winMode === "mission") won = won || getMissionCheck(p)();

    if (won) {
      stopAiAuto();
      state.phase = "gameover";
      addLog(`Sieg! ${p.name} hat das Spielziel erreicht.`);
      saveGame();
      renderAll();
      setTimeout(() => alert(`${p.name} hat gewonnen!`), 150);
      return true;
    }
    return false;
  }

  function calculateReinforcements(pIdx) {
    const base = Math.max(3, Math.floor(countOwnedTerritories(pIdx) / 3));
    const contBonus = Object.entries(CONTINENTS)
      .filter(([key]) => ownsContinent(pIdx, key))
      .reduce((sum, [, c]) => sum + c.bonus, 0);
    return base + contBonus;
  }

  function hasValidCardSet(cards) {
    return findCardSet(cards) !== null;
  }

  function findCardSet(cards) {
    const jokers = cards.filter(c => c.type === "Joker");
    for (const type of CARD_TYPES) {
      const same = cards.filter(c => c.type === type);
      if (same.length >= 3) return same.slice(0, 3);
      if (same.length >= 2 && jokers.length >= 1) return [...same.slice(0, 2), jokers[0]];
    }
    const distinct = [];
    for (const type of CARD_TYPES) {
      const found = cards.find(c => c.type === type);
      if (found) distinct.push(found);
    }
    if (distinct.length === 3) return distinct;
    return null;
  }

  function tradeCards(pIdx) {
    const player = state.players[pIdx];
    const set = findCardSet(player.cards);
    if (!set) return false;
    const ids = new Set(set.map(c => c.id));
    player.cards = player.cards.filter(c => !ids.has(c.id));
    state.deck.push(...set);

    const bonus = TRADE_BONUSES[Math.min(state.tradeCount, TRADE_BONUSES.length - 1)];
    state.tradeCount++;
    let territoryBonus = 0;
    set.forEach(c => {
      if (c.territoryId && state.territories[c.territoryId].owner === pIdx) {
        state.territories[c.territoryId].troops += 2;
        territoryBonus += 2;
      }
    });
    state.reinforcementsLeft += bonus;
    addLog(`${player.name} tauscht ein Set (+${bonus} Truppen${territoryBonus ? `, +${territoryBonus} Gebietsbonus` : ""}).`);
    saveGame();
    renderAll();
    return true;
  }

  function beginTurn() {
    stopAiAuto();
    if (isPlayerEliminated(state.currentPlayerIdx)) {
      let nextIdx = state.currentPlayerIdx;
      for (let i = 0; i < state.players.length; i++) {
        nextIdx = (nextIdx + 1) % state.players.length;
        if (!isPlayerEliminated(nextIdx)) break;
      }
      state.currentPlayerIdx = nextIdx;
    }

    const p = state.players[state.currentPlayerIdx];
    state.conqueredThisTurn = false;
    state.selectedId = null;
    state.pendingAttack = null;
    state.pendingFortify = null;
    state.reinforcementsLeft = calculateReinforcements(p.id);
    state.phase = "reinforce";

    if (p.cards.length >= 5 && hasValidCardSet(p.cards)) {
      tradeCards(p.id);
    }

    addLog(`${p.name} ist am Zug (+${state.reinforcementsLeft} Verstärkungen).`);
    saveGame();

    if (p.type === "ai") {
      buildAiQueue(p);
      state.phase = "ai_turn";
      renderAll();
      if (state.aiSkipToHuman) runAiUntilHuman();
    } else {
      state.aiSkipToHuman = false;
      $("handoffText").textContent = `${p.name} ist an der Reihe. Geheimmission bleibt verborgen, bis du sie öffnest.`;
      $("handoffModal").classList.add("open");
      renderAll();
    }
  }

  function buildAiQueue(player) {
    const queue = [];
    const owned = TERRITORIES.filter(t => state.territories[t.id].owner === player.id);
    if (!owned.length) {
      queue.push({ type: "end_turn" });
      state.aiQueue = queue;
      return;
    }

    const borderZones = owned.filter(t => t.neighbors.some(n => state.territories[n].owner !== player.id));
    const targets = borderZones.length ? borderZones : owned;

    for (let i = 0; i < state.reinforcementsLeft; i++) {
      const pick = player.difficulty === "easy"
        ? targets[Math.floor(Math.random() * targets.length)]
        : targets.reduce((best, cur) => state.territories[cur.id].troops > state.territories[best.id].troops ? cur : best);
      queue.push({ type: "reinforce", territoryId: pick.id });
    }

    const maxAttacks = player.difficulty === "easy" ? 2 : player.difficulty === "medium" ? 5 : 10;
    let attacks = 0;
    for (const t of owned) {
      if (attacks >= maxAttacks) break;
      const fromTroops = state.territories[t.id].troops;
      if (fromTroops < 2) continue;
      const enemies = t.neighbors
        .map(n => TERRITORIES.find(x => x.id === n))
        .filter(n => state.territories[n.id].owner !== player.id)
        .filter(n => player.difficulty === "easy" || fromTroops > state.territories[n.id].troops);
      if (enemies.length) {
        queue.push({ type: "attack", from: t.id, to: enemies[0].id });
        attacks++;
      }
    }

    queue.push({ type: "end_turn" });
    state.aiQueue = queue;
  }

  function rollDice(n) {
    return Array.from({ length: n }, () => Math.floor(Math.random() * 6) + 1).sort((a, b) => b - a);
  }

  function animateAttackArrow(fromId, toId) {
    const svg = $("gameMap");
    const fromObj = TERRITORIES.find(t => t.id === fromId);
    const toObj = TERRITORIES.find(t => t.id === toId);
    if (!fromObj || !toObj) return;

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", fromObj.x);
    line.setAttribute("y1", fromObj.y);
    line.setAttribute("x2", toObj.x);
    line.setAttribute("y2", toObj.y);
    line.setAttribute("class", "attack-arrow");
    svg.appendChild(line);

    setTimeout(() => line.remove(), 1250);
  }

  function resolveCombat(fromId, toId, atkCount, defCount) {
    animateAttackArrow(fromId, toId);

    const from = state.territories[fromId];
    const to = state.territories[toId];
    const atkDice = rollDice(atkCount);
    const defDice = rollDice(defCount);
    const pairs = Math.min(atkDice.length, defDice.length);

    for (let i = 0; i < pairs; i++) {
      if (atkDice[i] > defDice[i]) to.troops--;
      else from.troops--;
    }

    const attackerName = state.players[from.owner].name;
    const defenderIdx = to.owner;
    const defenderName = state.players[defenderIdx].name;
    const targetObj = TERRITORIES.find(t => t.id === toId);
    addLog(`Kampf: ${attackerName} (${atkDice.join(",")}) vs. ${defenderName} auf ${targetObj.name} (${defDice.join(",")}).`);

    if (to.troops <= 0) {
      to.owner = from.owner;
      const move = Math.max(1, Math.min(atkCount, from.troops - 1));
      to.troops = move;
      from.troops -= move;
      state.conqueredThisTurn = true;
      conqueringZones.add(toId);
      setTimeout(() => {
        conqueringZones.delete(toId);
        renderMap();
      }, 2050);
      addLog(`${attackerName} erobert ${targetObj.name} von ${defenderName}!`);
      if (isPlayerEliminated(defenderIdx)) {
        addLog(`${defenderName} ist ausgeschieden.`);
      }
      checkVictory();
    }
  }

  function triggerAttack(fromId, toId, isAiAttacker) {
    const from = state.territories[fromId];
    const to = state.territories[toId];
    if (!from || !to || from.owner === to.owner || from.troops < 2) return false;

    const atkDice = Math.min(3, from.troops - 1);
    const defOwner = state.players[to.owner];

    if (to.troops === 1) {
      resolveCombat(fromId, toId, atkDice, 1);
      saveGame();
      renderAll();
      return false;
    }

    if (defOwner.type === "human") {
      state.pendingAttack = { from: fromId, to: toId, atkDice, isAiAttacker };
      stopAiAuto();
      openDefendModal();
      renderAll();
      return true;
    }

    resolveCombat(fromId, toId, atkDice, 2);
    saveGame();
    renderAll();
    return false;
  }

  function executeAiStep() {
    if (!state.aiQueue.length) {
      advanceTurn();
      return false;
    }
    const action = state.aiQueue.shift();
    const p = state.players[state.currentPlayerIdx];

    if (action.type === "reinforce") {
      state.territories[action.territoryId].troops++;
      state.reinforcementsLeft = Math.max(0, state.reinforcementsLeft - 1);
      const t = TERRITORIES.find(x => x.id === action.territoryId);
      $("aiStatus").textContent = `${p.name} verstärkt ${t.name}.`;
      addLog(`${p.name} verstärkt ${t.name} (+1).`);
    } else if (action.type === "attack") {
      const fName = TERRITORIES.find(x => x.id === action.from)?.name || "";
      const tName = TERRITORIES.find(x => x.id === action.to)?.name || "";
      $("aiStatus").textContent = `${p.name} greift ${tName} von ${fName} an.`;
      const pausedForHuman = triggerAttack(action.from, action.to, true);
      if (pausedForHuman) return true;
    } else if (action.type === "end_turn") {
      advanceTurn();
      return false;
    }

    saveGame();
    renderAll();
    return state.phase === "ai_turn";
  }

  function stopAiAuto() {
    if (state.aiAutoTimer) {
      clearInterval(state.aiAutoTimer);
      state.aiAutoTimer = null;
    }
    $("btnAiAuto").textContent = "Auto (3 s)";
  }

  function toggleAiAuto() {
    if (state.aiAutoTimer) {
      stopAiAuto();
      return;
    }
    $("btnAiAuto").textContent = "Pause";
    state.aiAutoTimer = setInterval(() => {
      const stillAi = executeAiStep();
      if (!stillAi) stopAiAuto();
    }, 3000);
  }

  function runAiUntilHuman() {
    stopAiAuto();
    state.aiSkipToHuman = true;
    let guard = 0;
    while (state.phase === "ai_turn" && guard < 200) {
      const pausedForHuman = executeAiStep();
      if (pausedForHuman) break;
      guard++;
    }
    if (state.phase !== "ai_turn") state.aiSkipToHuman = false;
    renderAll();
  }

  function advanceTurn() {
    stopAiAuto();
    const p = state.players[state.currentPlayerIdx];
    if (state.conqueredThisTurn && state.deck.length) {
      const card = state.deck.pop();
      p.cards.push(card);
      addLog(`${p.name} zieht eine Sammelkarte (${card.type}).`);
    }
    let nextIdx = state.currentPlayerIdx;
    for (let i = 0; i < state.players.length; i++) {
      nextIdx = (nextIdx + 1) % state.players.length;
      if (!isPlayerEliminated(nextIdx)) break;
    }
    state.currentPlayerIdx = nextIdx;
    beginTurn();
  }

  function openDefendModal() {
    const { to } = state.pendingAttack;
    const toObj = TERRITORIES.find(t => t.id === to);
    const defTroops = state.territories[to].troops;
    const defenderName = state.players[state.territories[to].owner].name;
    $("defendText").textContent = `${toObj.name} (Verteidiger: ${defenderName}, ${defTroops} Einheiten) wird angegriffen. Wähle deine Würfel:`;
    $("btnDefend2").classList.toggle("hidden", defTroops < 2);
    $("defendModal").classList.add("open");
  }

  function handleDefendChoice(defDice) {
    $("defendModal").classList.remove("open");
    if (!state.pendingAttack) return;
    const { from, to, atkDice, isAiAttacker } = state.pendingAttack;
    state.pendingAttack = null;
    resolveCombat(from, to, atkDice, Math.min(defDice, state.territories[to].troops));
    saveGame();
    renderAll();
    if (isAiAttacker && state.aiSkipToHuman) {
      runAiUntilHuman();
    }
  }

  function openFortifyModal(fromId, toId) {
    const maxMove = state.territories[fromId].troops - 1;
    if (maxMove < 1) return;

    const fromName = TERRITORIES.find(t => t.id === fromId).name;
    const toName = TERRITORIES.find(t => t.id === toId).name;

    state.pendingFortify = { from: fromId, to: toId, maxMove };
    $("fortifyText").textContent = `Von ${fromName} nach ${toName} (mind. 1 Einheit bleibt zurück):`;
    $("fortifySlider").min = "1";
    $("fortifySlider").max = String(maxMove);
    $("fortifySlider").value = "1";
    $("fortifyValue").textContent = "1";
    $("fortifyModal").classList.add("open");
  }

  function confirmFortify() {
    if (!state.pendingFortify) return;
    const { from, to, maxMove } = state.pendingFortify;
    const count = Math.max(1, Math.min(maxMove, Number($("fortifySlider").value)));

    state.territories[from].troops -= count;
    state.territories[to].troops += count;

    const p = state.players[state.currentPlayerIdx];
    const fromName = TERRITORIES.find(t => t.id === from).name;
    const toName = TERRITORIES.find(t => t.id === to).name;
    addLog(`${p.name} verschiebt ${count} ${count === 1 ? "Einheit" : "Einheiten"} von ${fromName} nach ${toName}.`);

    state.pendingFortify = null;
    state.selectedId = null;
    state.phase = "done_fortify";
    $("fortifyModal").classList.remove("open");
    saveGame();
    renderAll();
  }

  function cancelFortify() {
    state.pendingFortify = null;
    $("fortifyModal").classList.remove("open");
  }

  function onTerritoryClick(id) {
    if (state.phase === "ai_turn" || state.phase === "gameover") return;
    const p = state.players[state.currentPlayerIdx];
    if (p.type !== "human") return;
    const tState = state.territories[id];

    if (state.phase === "reinforce") {
      if (tState.owner === p.id && state.reinforcementsLeft > 0) {
        tState.troops++;
        state.reinforcementsLeft--;
        addLog(`${p.name} verstärkt ${TERRITORIES.find(x => x.id === id).name}.`);
        if (state.reinforcementsLeft === 0) {
          state.phase = "attack";
          addLog("Angriffsphase gestartet.");
        }
        saveGame();
        renderAll();
      }
      return;
    }

    if (state.phase === "attack") {
      if (!state.selectedId) {
        if (tState.owner === p.id && tState.troops >= 2) state.selectedId = id;
      } else if (state.selectedId === id) {
        state.selectedId = null;
      } else {
        const fromObj = TERRITORIES.find(x => x.id === state.selectedId);
        if (fromObj.neighbors.includes(id) && tState.owner !== p.id) {
          const paused = triggerAttack(state.selectedId, id, false);
          if (!paused) state.selectedId = null;
        } else if (tState.owner === p.id && tState.troops >= 2) {
          state.selectedId = id;
        }
      }
      renderMap();
      return;
    }

    if (state.phase === "fortify") {
      if (!state.selectedId) {
        if (tState.owner === p.id && tState.troops >= 2) state.selectedId = id;
      } else if (state.selectedId === id) {
        state.selectedId = null;
      } else if (tState.owner === p.id && hasOwnedPath(state.selectedId, id, p.id)) {
        openFortifyModal(state.selectedId, id);
      } else if (tState.owner === p.id && tState.troops >= 2) {
        state.selectedId = id;
      }
      renderMap();
    }
  }

  function renderMap() {
    const svg = $("gameMap");
    const existingArrows = Array.from(svg.querySelectorAll(".attack-arrow"));
    svg.innerHTML = "";
    const p = state.players[state.currentPlayerIdx];
    const selectedObj = state.selectedId ? TERRITORIES.find(t => t.id === state.selectedId) : null;

    Object.values(CONTINENTS).forEach(c => {
      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("x", c.box.x);
      rect.setAttribute("y", c.box.y);
      rect.setAttribute("width", c.box.w);
      rect.setAttribute("height", c.box.h);
      rect.setAttribute("rx", 24);
      rect.setAttribute("fill", c.color);
      rect.setAttribute("stroke", c.color);
      rect.setAttribute("class", "continent-cluster");
      svg.appendChild(rect);

      const title = document.createElementNS("http://www.w3.org/2000/svg", "text");
      title.setAttribute("x", c.box.labelX);
      title.setAttribute("y", c.box.labelY);
      title.setAttribute("fill", c.color);
      title.setAttribute("text-anchor", "middle");
      title.setAttribute("class", "continent-title");
      title.textContent = `${c.name} (+${c.bonus})`;
      svg.appendChild(title);
    });

    TERRITORIES.forEach(t => {
      t.neighbors.forEach(nId => {
        if (t.id < nId) {
          const n = TERRITORIES.find(x => x.id === nId);
          if (!n) return;
          const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
          line.setAttribute("x1", t.x);
          line.setAttribute("y1", t.y);
          line.setAttribute("x2", n.x);
          line.setAttribute("y2", n.y);
          line.setAttribute("class", "route-line");
          svg.appendChild(line);
        }
      });
    });

    TERRITORIES.forEach(t => {
      const tState = state.territories[t.id] || { owner: 0, troops: 1 };
      const ownerColor = state.players[tState.owner]?.color || "#64748b";
      const contColor = CONTINENTS[t.continent].color;
      const isTarget = selectedObj && (
        (state.phase === "attack" && selectedObj.neighbors.includes(t.id) && tState.owner !== p?.id) ||
        (state.phase === "fortify" && tState.owner === p?.id && hasOwnedPath(selectedObj.id, t.id, p?.id))
      );

      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("cx", t.x);
      circle.setAttribute("cy", t.y);
      circle.setAttribute("r", t.r);
      circle.setAttribute("fill", ownerColor);
      circle.setAttribute("stroke", contColor);
      circle.setAttribute("class", `zone-shape ${state.selectedId === t.id ? "selected" : ""} ${isTarget ? "target" : ""} ${conqueringZones.has(t.id) ? "conquering" : ""}`);
      circle.addEventListener("click", () => onTerritoryClick(t.id));
      svg.appendChild(circle);

      const badge = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      badge.setAttribute("cx", t.x);
      badge.setAttribute("cy", t.y);
      badge.setAttribute("r", 15);
      badge.setAttribute("fill", "#ffffff");
      badge.setAttribute("pointer-events", "none");
      svg.appendChild(badge);

      const troopsTxt = document.createElementNS("http://www.w3.org/2000/svg", "text");
      troopsTxt.setAttribute("x", t.x);
      troopsTxt.setAttribute("y", t.y);
      troopsTxt.setAttribute("class", "zone-troops");
      troopsTxt.textContent = tState.troops;
      svg.appendChild(troopsTxt);

      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("x", t.x);
      label.setAttribute("y", t.y + t.r + 14);
      label.setAttribute("class", "zone-label");
      label.textContent = t.name;
      svg.appendChild(label);
    });

    existingArrows.forEach(arrow => svg.appendChild(arrow));
  }

  function renderPlayers() {
    const strip = $("playersStrip");
    strip.innerHTML = "";
    state.players.forEach(p => {
      const owned = countOwnedTerritories(p.id);
      const elim = owned === 0;
      const chip = document.createElement("div");
      chip.className = `player-chip ${p.id === state.currentPlayerIdx ? "active" : ""} ${elim ? "eliminated" : ""}`;
      chip.style.borderLeft = `6px solid ${p.color}`;
      const roleLabel = elim
        ? "ausgeschieden"
        : p.type === "ai"
          ? `KI · ${p.difficulty === "easy" ? "Leicht" : p.difficulty === "medium" ? "Mittel" : "Schwer"}`
          : "Mensch";
      chip.innerHTML = `<strong>${p.name}</strong> (${roleLabel})<br><span class="muted">${owned} Zonen · ${p.cards.length} Karten</span>`;
      strip.appendChild(chip);
    });
  }

  function renderCards() {
    const panel = $("cardsPanel");
    panel.innerHTML = "";
    const p = state.players[state.currentPlayerIdx];
    if (!p) return;
    if (!p.cards.length) {
      panel.innerHTML = `<span class="muted">Keine Karten auf der Hand.</span>`;
    } else {
      p.cards.forEach(c => {
        const pill = document.createElement("span");
        pill.className = "card-pill";
        pill.textContent = c.type;
        panel.appendChild(pill);
      });
    }
    const canTrade = p.type === "human" && state.phase === "reinforce" && hasValidCardSet(p.cards);
    $("btnTradeCards").classList.toggle("hidden", !canTrade);
  }

  function renderControls() {
    const p = state.players[state.currentPlayerIdx];
    const controls = $("phaseControls");
    controls.innerHTML = "";
    if (!p) return;

    const isAi = p.type === "ai" || state.phase === "ai_turn";
    $("aiCard").classList.toggle("hidden", !isAi);
    $("btnMission").disabled = p.type !== "human";
    $("phaseBadge").textContent = PHASE_LABELS[state.phase] || state.phase;
    $("turnInfo").textContent = `Am Zug: ${p.name} · Ziel: ${formatWinGoal()}`;

    if (state.phase === "reinforce" && p.type === "human") {
      $("hintBar").textContent = `Verstärken: Tippe auf eigene Zonen (${state.reinforcementsLeft} übrig).`;
    } else if (state.phase === "attack" && p.type === "human") {
      $("hintBar").textContent = "Angreifen: Wähle eine eigene Zone (mind. 2 Einheiten) und dann ein Nachbarziel.";
      const btnNext = document.createElement("button");
      btnNext.className = "btn secondary";
      btnNext.textContent = "Weiter zum Verschieben";
      btnNext.onclick = () => { state.phase = "fortify"; state.selectedId = null; renderAll(); };
      controls.appendChild(btnNext);
    } else if ((state.phase === "fortify" || state.phase === "done_fortify") && p.type === "human") {
      $("hintBar").textContent = state.phase === "fortify"
        ? "Verschieben: Wähle ein eigenes Startgebiet und ein verbundenes eigenes Zielgebiet (einmal pro Zug)."
        : "Verschiebung erledigt – Zug beenden.";
    } else if (isAi) {
      $("hintBar").textContent = `KI-Zug (${p.name}): Nutze Schritt weiter, Auto (3 s) oder Bis zum nächsten Mensch.`;
    }

    if (p.type === "human" && state.phase !== "gameover") {
      const btnEnd = document.createElement("button");
      btnEnd.className = "btn primary";
      btnEnd.textContent = "Zug beenden";
      btnEnd.onclick = advanceTurn;
      controls.appendChild(btnEnd);
    }
  }

  function renderLog() {
    const list = $("logList");
    list.innerHTML = state.log.map(entry => `<li>${entry}</li>`).join("");
  }

  function renderAll() {
    renderMap();
    renderPlayers();
    renderCards();
    renderControls();
    renderLog();
  }

  // Events
  $("playerCount").addEventListener("change", renderSetupRows);
  $("winMode").addEventListener("change", toggleWinPercentField);
  $("btnStartGame").addEventListener("click", startNewGame);
  $("btnNewGame").addEventListener("click", () => {
    stopAiAuto();
    renderSetupRows();
    toggleWinPercentField();
    $("setupModal").classList.add("open");
  });
  $("btnHandoffOk").addEventListener("click", () => $("handoffModal").classList.remove("open"));
  $("btnMission").addEventListener("click", () => {
    const p = state.players[state.currentPlayerIdx];
    if (p && p.type === "human") {
      $("missionText").textContent = p.missionText;
      $("missionModal").classList.add("open");
    }
  });
  $("btnCloseMission").addEventListener("click", () => $("missionModal").classList.remove("open"));
  $("btnTradeCards").addEventListener("click", () => tradeCards(state.currentPlayerIdx));
  $("btnDefend1").addEventListener("click", () => handleDefendChoice(1));
  $("btnDefend2").addEventListener("click", () => handleDefendChoice(2));
  $("fortifySlider").addEventListener("input", () => {
    $("fortifyValue").textContent = $("fortifySlider").value;
  });
  $("btnFortifyConfirm").addEventListener("click", confirmFortify);
  $("btnFortifyCancel").addEventListener("click", cancelFortify);
  $("btnAiStep").addEventListener("click", () => executeAiStep());
  $("btnAiAuto").addEventListener("click", toggleAiAuto);
  $("btnAiSkip").addEventListener("click", runAiUntilHuman);

  // Init
  renderSetupRows();
  toggleWinPercentField();
  if (loadGame()) {
    $("setupModal").classList.remove("open");
    renderAll();
  } else {
    renderMap();
  }
})();
