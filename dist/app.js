const byId = (id) => document.getElementById(id);
const formationList = byId('formations');
const styleFilter = byId('style-filter');
const playerGroup = byId('players');
const savedDialog = byId('saved-dialog');
const storageKey = 'sa-ban-fc.saved.v1';
const formationIds = Object.keys(formations);
const validKeys = new Set(formationIds.flatMap((formation) => Object.keys(modes).map((mode) => `${mode}:${formation}`)));
const state = { mode: 'sim', formation: formationIds[0], position: 'CAM', tab: 'team', saved: readSaved() };
const tabButtons = [...byId('detail-tabs').querySelectorAll('[role="tab"]')];
const modeButtons = [...byId('mode-switch').querySelectorAll('[data-mode]')];
let noticeTimer;

function readSaved() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey));
    return new Set(Array.isArray(value) ? value.filter((key) => validKeys.has(key)) : []);
  } catch {
    return new Set();
  }
}

function notice(message) {
  const node = byId('notice');
  node.hidden = false;
  node.textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { node.hidden = true; }, 2800);
}

function selected() {
  return formations[state.formation][state.mode];
}

function activeKey() {
  return `${state.mode}:${state.formation}`;
}

function roleInstruction(player, tactic) {
  const role = tactic.changes?.[player[0]] ?? player[3];
  return [...instructions[role], gameCodes[role]];
}

function renderStyleOptions() {
  const previous = styleFilter.value;
  styleFilter.replaceChildren(new Option('Tất cả lối chơi', 'all'));
  const available = new Set(formationIds.map((id) => formations[id][state.mode].style));
  for (const style of available) styleFilter.add(new Option(playStyles[style], style));
  styleFilter.value = available.has(previous) ? previous : 'all';
}

function visibleFormations() {
  return formationIds.filter((id) => styleFilter.value === 'all' || formations[id][state.mode].style === styleFilter.value);
}

function renderFormations() {
  formationList.innerHTML = visibleFormations().map((id) => {
    const { label, players } = formations[id];
    const dots = players.map(([, x, y]) => `<i style="--x:${x}%;--y:${y}%"></i>`).join('');
    return `<button type="button" class="formation-option" data-formation="${id}" aria-pressed="false">
      <span class="mini-pitch" aria-hidden="true">${dots}</span>
      <span class="formation-label"><strong>${id}</strong><span>${label}</span></span>
    </button>`;
  }).join('');
}

function renderPlayers() {
  playerGroup.innerHTML = formations[state.formation].players.map(([position, x, y]) => {
    return `<button type="button" class="player" style="--x:${x}%;--y:${y}%" data-position="${position}"
      aria-label="${position}, ${pitchRoles[position]}" aria-pressed="false"><span>${position}</span></button>`;
  }).join('');
}

function renderPlayerDetails() {
  const player = formations[state.formation].players.find(([position]) => position === state.position);
  const [instruction, explanation, attributes, gameCode] = roleInstruction(player, selected());
  byId('panel-player').innerHTML = `<div class="role-heading"><span>${player[0]}</span><h4>${pitchRoles[player[0]]}</h4></div>
    <p><strong>${instruction}.</strong> ${explanation}</p>
    <p class="attribute-line">Ưu tiên ${attributes.toLocaleLowerCase('vi')}.</p>${gameCode ? `<p class="game-code">${gameCode}</p>` : ''}`;
  for (const button of playerGroup.querySelectorAll('[data-position]')) {
    button.setAttribute('aria-pressed', button.dataset.position === state.position);
  }
}

function setTab(tab) {
  state.tab = tab;
  for (const button of tabButtons) {
    const active = button.dataset.tab === tab;
    button.setAttribute('aria-selected', active);
    button.tabIndex = active ? 0 : -1;
    byId(button.getAttribute('aria-controls')).hidden = !active;
  }
}

function updateSavedControls() {
  const active = state.saved.has(activeKey());
  const save = byId('save');
  const label = active ? 'Bỏ lưu chiến thuật' : 'Lưu chiến thuật';
  save.setAttribute('aria-pressed', active);
  save.setAttribute('aria-label', label);
  save.title = label;
  const count = byId('saved-count');
  count.textContent = state.saved.size;
  count.hidden = !state.saved.size;
}

function renderTactic() {
  const tactic = selected();
  byId('pitch-formation').textContent = state.formation;
  byId('tactic-mode').textContent = modes[state.mode];
  byId('tactic-title').textContent = tactic.title;
  byId('tactic-summary').textContent = tactic.summary;
  byId('team-settings').innerHTML = tactic.settings.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  byId('tactic-fit').textContent = tactic.fit;
  byId('watch-for').textContent = tactic.watch;
  byId('adjustment').textContent = tactic.adjust;
  for (const button of modeButtons) button.setAttribute('aria-pressed', button.dataset.mode === state.mode);
  for (const button of formationList.children) button.setAttribute('aria-pressed', button.dataset.formation === state.formation);
  renderPlayerDetails();
  updateSavedControls();
}

function selectTactic(mode, formation) {
  const modeChanged = state.mode !== mode;
  state.mode = mode;
  if (modeChanged) renderStyleOptions();
  if (!visibleFormations().includes(formation)) styleFilter.value = 'all';
  renderFormations();
  if (state.formation !== formation) {
    state.formation = formation;
    state.position = formations[formation].players[0][0];
    renderPlayers();
  }
  renderTactic();
}

function renderSavedList() {
  byId('saved-list').innerHTML = [...state.saved].map((key) => {
    const [mode, formation] = key.split(':');
    const tactic = formations[formation][mode];
    return `<li><button class="saved-option" data-tactic="${key}" type="button">
      <strong>${tactic.title}</strong><span>${formation} / ${modes[mode]}</span></button></li>`;
  }).join('') || '<li class="saved-empty">Các chiến thuật bạn lưu sẽ xuất hiện ở đây.</li>';
}

function toggleSave() {
  const key = activeKey();
  const adding = !state.saved.has(key);
  if (adding) state.saved.add(key);
  else state.saved.delete(key);
  updateSavedControls();
  try {
    localStorage.setItem(storageKey, JSON.stringify([...state.saved]));
    notice(adding ? 'Đã lưu chiến thuật.' : 'Đã bỏ lưu chiến thuật.');
  } catch {
    notice('Đã cập nhật danh sách cho phiên này.');
  }
}

async function copySetup() {
  const tactic = selected();
  const teamLines = tactic.settings.map(([label, value]) => `${label}: ${value}`);
  const playerLines = formations[state.formation].players.map((player) => {
    const [instruction, , , gameCode] = roleInstruction(player, tactic);
    return `${player[0]}: ${instruction}${gameCode ? ` (${gameCode})` : ''}`;
  });
  const text = [`Sa Bàn FC | ${state.formation} | ${modes[state.mode]}`, tactic.title,
    '', 'Chiến thuật đội', ...teamLines, '', 'Chiến thuật đơn', ...playerLines, '', 'Điều cần quan sát', tactic.watch, tactic.adjust].join('\n');
  try {
    await navigator.clipboard.writeText(text);
    notice('Đã sao chép thiết lập.');
  } catch {
    const field = byId('copy-text');
    field.value = text;
    byId('copy-dialog').showModal();
    field.focus();
    field.select();
  }
}

byId('mode-switch').addEventListener('click', (event) => {
  const button = event.target.closest('[data-mode]');
  if (button) selectTactic(button.dataset.mode, state.formation);
});
formationList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-formation]');
  if (!button) return;
  selectTactic(state.mode, button.dataset.formation);
  formationList.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
});
styleFilter.addEventListener('change', () => {
  const available = visibleFormations();
  selectTactic(state.mode, available.includes(state.formation) ? state.formation : available[0]);
});
playerGroup.addEventListener('click', (event) => {
  const button = event.target.closest('[data-position]');
  if (!button) return;
  state.position = button.dataset.position;
  renderPlayerDetails();
  setTab('player');
  if (matchMedia('(max-width: 790px)').matches) byId('detail').scrollIntoView({ block: 'nearest' });
});
byId('detail-tabs').addEventListener('click', (event) => {
  const button = event.target.closest('[data-tab]');
  if (button) setTab(button.dataset.tab);
});
byId('detail-tabs').addEventListener('keydown', (event) => {
  const destination = { ArrowLeft: state.tab === 'team' ? 1 : 0, ArrowRight: state.tab === 'team' ? 1 : 0, Home: 0, End: 1 }[event.key];
  if (destination === undefined) return;
  event.preventDefault();
  const button = tabButtons[destination];
  setTab(button.dataset.tab);
  button.focus();
});
byId('save').addEventListener('click', toggleSave);
byId('copy').addEventListener('click', copySetup);
byId('open-saved').addEventListener('click', () => {
  renderSavedList();
  savedDialog.showModal();
});
byId('saved-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-tactic]');
  if (!button) return;
  const [mode, formation] = button.dataset.tactic.split(':');
  selectTactic(mode, formation);
  setTab('team');
  savedDialog.close();
  byId('board-title').focus({ preventScroll: true });
  byId('board').scrollIntoView();
});
window.addEventListener('storage', (event) => {
  if (event.key !== null && event.key !== storageKey) return;
  state.saved = readSaved();
  updateSavedControls();
  if (savedDialog.open) renderSavedList();
});

renderStyleOptions();
renderFormations();
renderPlayers();
renderTactic();
