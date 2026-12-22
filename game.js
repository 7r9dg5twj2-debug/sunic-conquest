(() => {
  const STORAGE_KEY = "zone_conquest_save_v1";
  const PLAYER_COLORS = ["#00a8ff", "#ff4d6d", "#2ecc71", "#ff9f1c"];
  const CARD_TYPES = ["Ring", "Speed", "Roboter"];
  const TRADE_BONUSES = [4, 6, 8, 10, 12, 15, 20, 25, 30];

  const state = {
    players: [],
    currentPlayerIdx: 0,
    phase: "setup", // setup | reinforce | attack | fortify | ai_turn | gameover
    winMode: "mission",
    reinforcementsLeft: 0,
    conqueredThisTurn: false,
    tradeCount: 0,
    deck: [],
    territories: {}, // id -> { owner, troops }
    selectedId: null,
    pendingAttack: null, // { from, to, atkDice }
    aiQueue: [],
    aiAutoTimer: null,
    aiSkipToHuman: false,
    log: []
  };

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
      Object.assign(state, parsed, { aiAutoTimer: null, aiSkipToHuman: false });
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

  // Balancierte Geheimmissionen (keine unfairen Spieler-Eliminationen)
  function generateBalancedMissions(playerCount) {
    const contKeys = Object.keys(CONTINENTS);
    const pool = [
      { text: "Halte 2 Zonen-Blöcke komplett.", check: (pIdx) => countOwnedContinents(pIdx) >= 2 },
      { text: "Erobere mindestens 10 Zonen insgesamt.", check: (pIdx) => countOwnedTerritories(pIdx) >= 10 },
      { text: "Halte 8 Zonen mit jeweils mindestens 2 Einheiten.", check: (pIdx) => TERRITORIES.filter(t => state.territories[t.id].owner === pIdx && state.territories[t.id].troops >= 2).length >= 8 },
      { text: "Halte Green Hill Block und Ice Cap Block komplett.", check: (pIdx) => ownsContinent(pIdx, "greenhill") && ownsContinent(pIdx, "icecap") },
      { text: "Halte Chemical Block und Sky Sanctuary komplett.", check: (pIdx) => ownsContinent(pIdx, "chemical") && ownsContinent(pIdx, "sky") }
    ];
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    return Array.from({ length: playerCount }, (_, i) => shuffled[i % shuffled.length]);
  }

  function countOwnedTerritories(pIdx) {
    return TERRITORIES.filter(t => state.territories[t.id].owner === pIdx).length;
  }

  function ownsContinent(pIdx, cKey) {
    return TERRITORIES.filter(t => t.continent === cKey).every(t => state.territories[t.id].owner === pIdx);
  }

  function countOwnedContinents(pIdx) {
    return Object.keys(CONTINENTS).filter(c => ownsContinent(pIdx, c)).length;
  }

  function renderSetupRows() {
    const count = Number($("playerCount").value);
    const wrap = $("playerConfigs");
    wrap.innerHTML = "";
    for (let i = 0; i < count; i++) {
      const row = document.createElement("div");
      row.className = "player-row";
      row.innerHTML = `
        <input type="text" id="pName_${i}" value="Spieler ${i + 1}" />
        <select id="pType_${i}">
          <option value="human" ${i === 0 ? "selected" : ""}>Mensch</option>
          <option value="ai" ${i > 0 ? "selected" : ""}>KI</option>
        </select>
        <select id="pDiff_${i}">
          <option value="easy">Leicht</option>
          <option value="medium" selected>Mittel</option>
          <option value="hard">Schwer</option>
        </select>
      `;
      wrap.appendChild(row);
    }
  }

  function startNewGame() {
    stopAiAuto();
    const count = Number($("playerCount").value);
    state.winMode = $("winMode").value;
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
    state.aiQueue = [];
    state.aiSkipToHuman = false;

    const shuffledTerr = [...TERRITORIES].sort(() => Math.random() - 0.5);
    shuffledTerr.forEach((t, idx) => {
      state.territories[t.id] = { owner: idx % count, troops: 2 };
    });

    state.currentPlayerIdx = 0;
    $("setupModal").classList.remove("open");
    addLog("Partie gestartet.");
    beginTurn();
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
    let won = false;
    if (state.winMode === "percent") won = owned / TERRITORIES.length >= 0.6;
    if (state.winMode === "continents") won = countOwnedContinents(p.id) >= 2;
    if (state.winMode === "mission") won = getMissionCheck(p)();

    if (won) {
      stopAiAuto();
      state.phase = "gameover";
      addLog(`Sieg! ${p.name} hat das Spielziel erreicht.`);
      saveGame();
      renderAll();
      alert(`${p.name} hat gewonnen!`);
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
    const p = state.players[state.currentPlayerIdx];
    state.conqueredThisTurn = false;
    state.selectedId = null;
    state.pendingAttack = null;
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
      if (state.aiSkipToHuman) {
        runAiUntilHuman();
      }
    } else {
      state.aiSkipToHuman = false;
      $("handoffText").textContent = `${p.name} ist an der Reihe. Geheimmission bleibt verborgen, bis du sie öffnest.`;
      $("handoffModal").classList.add("open");
      renderAll();
    }
  }

  // KI-Aktions-Queue (kennt KEINE fremden Missionen)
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
        const target = enemies[0];
        queue.push({ type: "attack", from: t.id, to: target.id });
        attacks++;
      }
    }

    queue.push({ type: "end_turn" });
    state.aiQueue = queue;
  }

  function rollDice(n) {
    return Array.from({ length: n }, () => Math.floor(Math.random() * 6) + 1).sort((a, b) => b - a);
  }

  function resolveCombat(fromId, toId, atkCount, defCount) {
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
    const targetObj = TERRITORIES.find(t => t.id === toId);
    addLog(`Kampf: ${attackerName} (${atkDice.join(",")}) vs. ${targetObj.name} (${defDice.join(",")}).`);

    if (to.troops <= 0) {
      const prevOwner = to.owner;
      to.owner = from.owner;
      const move = Math.max(1, atkCount);
      to.troops = move;
      from.troops -= move;
      state.conqueredThisTurn = true;
      addLog(`${attackerName} erobert ${targetObj.name} von ${state.players[prevOwner].name}!`);
      checkVictory();
    }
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
      const from = state.territories[action.from];
      const to = state.territories[action.to];
      if (from && to && from.owner === p.id && to.owner !== p.id && from.troops >= 2) {
        const atkDice = Math.min(3, from.troops - 1);
        const defOwner = state.players[to.owner];
        if (defOwner.type === "human") {
          state.pendingAttack = { from: action.from, to: action.to, atkDice, isAiAttacker: true };
          stopAiAuto();
          openDefendModal();
          renderAll();
          return true; // Pause für menschliche Verteidigung
        }
        const defDice = Math.min(2, to.troops);
        resolveCombat(action.from, action.to, atkDice, defDice);
        const fName = TERRITORIES.find(x => x.id === action.from).name;
        const tName = TERRITORIES.find(x => x.id === action.to).name;
        $("aiStatus").textContent = `${p.name} greift ${tName} von ${fName} an.`;
      }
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
    state.currentPlayerIdx = (state.currentPlayerIdx + 1) % state.players.length;
    beginTurn();
  }

  function openDefendModal() {
    const { from, to } = state.pendingAttack;
    const toObj = TERRITORIES.find(t => t.id === to);
    const defTroops = state.territories[to].troops;
    $("defendText").textContent = `${toObj.name} wird angegriffen (${defTroops} Verteidiger). Wähle deine Würfel:`;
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
          const atkDice = Math.min(3, state.territories[state.selectedId].troops - 1);
          const defOwner = state.players[tState.owner];
          if (defOwner.type === "human") {
            state.pendingAttack = { from: state.selectedId, to: id, atkDice, isAiAttacker: false };
            openDefendModal();
          } else {
            resolveCombat(state.selectedId, id, atkDice, Math.min(2, tState.troops));
            state.selectedId = null;
            saveGame();
            renderAll();
          }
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
      } else {
        const fromObj = TERRITORIES.find(x => x.id === state.selectedId);
        if (fromObj.neighbors.includes(id) && tState.owner === p.id) {
          state.territories[state.selectedId].troops--;
          tState.troops++;
          addLog(`${p.name} verschiebt 1 Einheit von ${fromObj.name} nach ${TERRITORIES.find(x => x.id === id).name}.`);
          state.selectedId = null;
          state.phase = "done_fortify";
          saveGame();
          renderAll();
        }
      }
      renderMap();
    }
  }

  function renderMap() {
    const svg = $("gameMap");
    svg.innerHTML = "";
    const p = state.players[state.currentPlayerIdx];
    const selectedObj = state.selectedId ? TERRITORIES.find(t => t.id === state.selectedId) : null;

    // Verbindungslinien
    TERRITORIES.forEach(t => {
      t.neighbors.forEach(nId => {
        if (t.id < nId) {
          const n = TERRITORIES.find(x => x.id === nId);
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

    // Zonen
    TERRITORIES.forEach(t => {
      const tState = state.territories[t.id] || { owner: 0, troops: 1 };
      const ownerColor = state.players[tState.owner]?.color || CONTINENTS[t.continent].color;
      const isTarget = selectedObj && selectedObj.neighbors.includes(t.id) && (
        (state.phase === "attack" && tState.owner !== p?.id) ||
        (state.phase === "fortify" && tState.owner === p?.id)
      );

      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("cx", t.x);
      circle.setAttribute("cy", t.y);
      circle.setAttribute("r", t.r);
      circle.setAttribute("fill", ownerColor);
      circle.setAttribute("class", `zone-shape ${state.selectedId === t.id ? "selected" : ""} ${isTarget ? "target" : ""}`);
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
  }

  function renderPlayers() {
    const strip = $("playersStrip");
    strip.innerHTML = "";
    state.players.forEach(p => {
      const chip = document.createElement("div");
      chip.className = `player-chip ${p.id === state.currentPlayerIdx ? "active" : ""}`;
      chip.style.borderLeft = `6px solid ${p.color}`;
      chip.innerHTML = `<strong>${p.name}</strong> (${p.type === "ai" ? `KI · ${p.difficulty}` : "Mensch"})<br><span class="muted">${countOwnedTerritories(p.id)} Zonen · ${p.cards.length} Karten</span>`;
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
    $("phaseBadge").textContent = state.phase.toUpperCase();
    $("turnInfo").textContent = `Am Zug: ${p.name}`;

    if (state.phase === "reinforce" && p.type === "human") {
      $("hintBar").textContent = `Verstärken: Tippe auf eigene Zonen (${state.reinforcementsLeft} übrig).`;
    } else if (state.phase === "attack" && p.type === "human") {
      $("hintBar").textContent = "Angreifen: Wähle eine eigene Zone (≥ 2 Einheiten) und dann ein Nachbarziel.";
      const btnNext = document.createElement("button");
      btnNext.className = "btn secondary";
      btnNext.textContent = "Weiter zum Verschieben";
      btnNext.onclick = () => { state.phase = "fortify"; state.selectedId = null; renderAll(); };
      controls.appendChild(btnNext);
    } else if ((state.phase === "fortify" || state.phase === "done_fortify") && p.type === "human") {
      $("hintBar").textContent = state.phase === "fortify"
        ? "Verschieben: Optional 1 Einheit zu einer eigenen Nachbarzone ziehen."
        : "Verschiebung erledigt – Zug beenden.";
    } else if (isAi) {
      $("hintBar").textContent = `KI-Zug (${p.name}): Nutze Schritt weiter, Auto (3 s) oder Bis zu mir.`;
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
  $("btnStartGame").addEventListener("click", startNewGame);
  $("btnNewGame").addEventListener("click", () => {
    stopAiAuto();
    renderSetupRows();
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
  $("btnAiStep").addEventListener("click", () => executeAiStep());
  $("btnAiAuto").addEventListener("click", toggleAiAuto);
  $("btnAiSkip").addEventListener("click", runAiUntilHuman);

  // Init
  renderSetupRows();
  if (loadGame()) {
    $("setupModal").classList.remove("open");
    renderAll();
  } else {
    renderMap();
  }
})();
