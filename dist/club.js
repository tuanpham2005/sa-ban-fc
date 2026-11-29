const clubKey = 'sa-ban-fc.club.v1';
const roster = byId('roster');
const matchForm = byId('match-form');
const matchDialog = byId('match-dialog');
const reorderDialog = byId('reorder-dialog');
const removeDialog = byId('remove-dialog');
const experimentFilter = byId('experiment-filter');
const matchFilter = byId('match-filter');
const phaseNames = { before: 'Trước khi chỉnh', after: 'Sau khi chỉnh' };
const defaultFormation = formationIds[0];
const matchPageSize = 6;
const startingOrder = Array.from({ length: 11 }, (_, index) => index);
const todayInVietnam = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' });
const dateForDisplay = new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', dateStyle: 'short' });
const decimalForDisplay = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

let club = readClub();
let currentRosterMode = 'sim';
let reorderFrom = null;
let editingMatch = null;
let removingMatch = null;
let visibleMatches = matchPageSize;

function textValue(value, limit) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

function validInteger(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function normalized(value) {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
}

function cleanMatch(value) {
  if (!value || !Object.hasOwn(modes, value.mode) || !formationIds.includes(value.formation) || !Object.hasOwn(phaseNames, value.phase)) return null;
  const id = textValue(value.id, 80);
  const experiment = textValue(value.experiment, 64);
  const date = textValue(value.date, 10);
  if (!id || !experiment || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsedDate.valueOf()) || parsedDate.toISOString().slice(0, 10) !== date) return null;
  if (!validInteger(value.goalsFor, 0, 99) || !validInteger(value.goalsAgainst, 0, 99)) return null;
  return { id, experiment, date, mode: value.mode, formation: value.formation, phase: value.phase,
    goalsFor: value.goalsFor, goalsAgainst: value.goalsAgainst, rank: textValue(value.rank, 40), note: textValue(value.note, 500) };
}

function readClub() {
  let stored;
  try { stored = JSON.parse(localStorage.getItem(clubKey)); } catch { stored = null; }
  return {
    teamColor: textValue(stored?.teamColor, 48),
    cap: validInteger(stored?.cap, 1, 999) ? stored.cap : 310,
    presets: Object.fromEntries(Object.keys(modes).map((mode) => [mode, formationIds.includes(stored?.presets?.[mode]) ? stored.presets[mode] : defaultFormation])),
    orders: Object.fromEntries(Object.keys(modes).map((mode) => {
      const order = stored?.orders?.[mode];
      const valid = Array.isArray(order) && order.length === 11 && new Set(order).size === 11 && order.every((slot) => validInteger(slot, 0, 10));
      return [mode, valid ? order : [...startingOrder]];
    })),
    players: startingOrder.map((index) => {
      const data = stored?.players?.[index];
      const name = textValue(data?.name, 65);
      return { name, salary: validInteger(data?.salary, 1, 99) ? data.salary : null,
        eligibleFor: textValue(data?.eligibleFor, 48), eligibleName: textValue(data?.eligibleName ?? name, 65) };
    }),
    matches: Array.isArray(stored?.matches) ? stored.matches.map(cleanMatch).filter(Boolean) : [],
  };
}

function saveClub() {
  let saved = true;
  try { localStorage.setItem(clubKey, JSON.stringify(club)); } catch { saved = false; }
  byId('squad-save-status').textContent = saved ? 'Tự lưu trên trình duyệt này.' : 'Trình duyệt không lưu được. Dữ liệu chỉ có trong phiên này.';
  return saved;
}

function goToSection(section) {
  byId(`${section}-title`).focus({ preventScroll: true });
  byId(section).scrollIntoView();
}

function currentRosterPositions() {
  return [...rosterSlots[club.presets[currentRosterMode]], ...defense.map(([position]) => position)];
}

function playerInSlot(slot) {
  return club.players[club.orders[currentRosterMode][slot]];
}

function renderSquadSettings() {
  byId('team-color').value = club.teamColor;
  byId('salary-cap').value = club.cap;
  byId('squad-mode').value = currentRosterMode;
  for (const mode of Object.keys(modes)) byId(`squad-${mode}`).value = club.presets[mode];
}

function renderRoster() {
  const positions = currentRosterPositions();
  const formation = club.presets[currentRosterMode];
  const lineup = formations[formation].players.map(([position]) => position);
  byId('squad-formation').textContent = `${formation} / ${formations[formation][currentRosterMode].title}`;
  roster.innerHTML = lineup.map((position) => {
    const index = positions.indexOf(position);
    return `<div class="roster-row" data-slot="${index}">
      <span class="roster-position" title="${pitchRoles[position]}">${position}</span>
      <input data-player-name maxlength="65" aria-label="Cầu thủ ${position}" placeholder="Tên và mùa thẻ">
      <input data-player-salary type="number" inputmode="numeric" min="1" max="99" step="1" aria-label="Lương ${position}" placeholder="—">
      <label class="roster-check"><input type="checkbox" data-player-color aria-label="${position} đạt Team Color"><span>Đạt</span></label>
      <button type="button" class="text-button swap-button" data-swap aria-label="Đổi vị trí ${position}">Đổi</button>
    </div>`;
  }).join('');
  for (const row of roster.children) {
    const player = playerInSlot(row.dataset.slot);
    row.querySelector('[data-player-name]').value = player.name;
    row.querySelector('[data-player-salary]').value = player.salary ?? '';
  }
  renderColorStatus();
  renderSalary();
}

function renderColorStatus() {
  const teamColor = normalized(club.teamColor);
  let eligible = 0;
  for (const row of roster.children) {
    const checkbox = row.querySelector('[data-player-color]');
    const player = playerInSlot(row.dataset.slot);
    checkbox.disabled = !teamColor || !player.name;
    checkbox.checked = !checkbox.disabled && normalized(player.eligibleFor) === teamColor && normalized(player.eligibleName) === normalized(player.name);
    if (checkbox.checked) eligible += 1;
  }
  byId('color-status').textContent = teamColor
    ? `${eligible}/11 cầu thủ được đánh dấu đủ điều kiện ${club.teamColor}. Đối chiếu điều kiện kích hoạt trong game.`
    : 'Điền Team Color, rồi đánh dấu cầu thủ đủ điều kiện theo game.';
}

function renderSalary() {
  const salaryUsed = club.players.reduce((sum, player) => sum + (player.salary ?? 0), 0);
  const named = club.players.filter((player) => player.name).length;
  const missing = club.players.filter((player) => player.name && player.salary === null).length;
  const invalid = !byId('salary-cap').validity.valid || Boolean(roster.querySelector('input:invalid'));
  const remaining = club.cap - salaryUsed;
  const meter = byId('salary-meter');
  meter.max = club.cap;
  meter.value = Math.min(salaryUsed, club.cap);
  meter.classList.toggle('over-budget', remaining < 0);
  byId('salary-used').textContent = `${salaryUsed} / ${club.cap}`;
  byId('salary-feedback').textContent = invalid ? 'Kiểm tra các ô lương đang nhập.'
    : `${remaining < 0 ? `Vượt ${-remaining} lương` : `Còn ${remaining} lương`} · ${named}/11 cầu thủ${missing ? ` · ${missing} cầu thủ chưa có lương` : ''}`;
  byId('salary-feedback').classList.toggle('form-error', invalid || remaining < 0);
}

function openReorder(slot) {
  reorderFrom = slot;
  const positions = currentRosterPositions();
  const target = byId('reorder-target');
  target.replaceChildren(new Option('Chọn vị trí', ''));
  positions.forEach((position, index) => {
    const name = playerInSlot(index).name;
    if (index !== slot) target.add(new Option(name ? `${position} · ${name}` : position, index));
  });
  const name = playerInSlot(slot).name;
  byId('reorder-info').textContent = `Vị trí hiện tại ${positions[slot]}${name ? ` · ${name}` : ''}`;
  reorderDialog.showModal();
}

function matchField(name) {
  return matchForm.elements.namedItem(name);
}

function experimentKey(match) {
  return JSON.stringify([match.mode, match.formation, normalized(match.experiment)]);
}

function recentMatches() {
  return [...club.matches].reverse().sort((left, right) => right.date.localeCompare(left.date));
}

function experimentOptions() {
  const mode = matchField('mode').value;
  const formation = matchField('formation').value;
  const unique = new Map();
  for (const match of recentMatches()) {
    const key = normalized(match.experiment);
    if (match.mode === mode && match.formation === formation && !unique.has(key)) unique.set(key, match.experiment);
  }
  byId('known-experiments').replaceChildren(...[...unique.values()].map((label) => new Option(label)));
}

function openMatch({ entry, mode = state.mode, formation = state.formation } = {}) {
  editingMatch = entry?.id ?? null;
  matchForm.reset();
  byId('match-title').textContent = entry ? 'Sửa trận đã ghi' : 'Ghi trận đấu';
  byId('match-error').hidden = true;
  matchField('experiment').setCustomValidity('');
  const values = entry ?? { mode, formation, date: todayInVietnam.format(new Date()) };
  for (const [name, value] of Object.entries(values)) {
    const field = matchField(name);
    if (field) field.value = value;
  }
  experimentOptions();
  matchDialog.showModal();
}

function renderComparison() {
  const matches = recentMatches();
  const previous = experimentFilter.value;
  const groups = new Map();
  for (const match of matches) {
    const key = experimentKey(match);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(match);
  }
  experimentFilter.replaceChildren(...[...groups].map(([key, [match]]) => new Option(`${match.experiment} · ${match.formation} · ${modes[match.mode]}`, key)));
  if (groups.has(previous)) experimentFilter.value = previous;
  byId('experiment-field').hidden = !groups.size;
  renderComparisonResults(groups.get(experimentFilter.value) ?? []);
}

function renderComparisonResults(matches) {
  const comparison = byId('comparison');
  if (!matches.length) {
    comparison.innerHTML = '<p class="empty-state">Ghi một trận trước và một trận sau khi chỉnh để bắt đầu so sánh.</p>';
    return;
  }
  const phases = Object.keys(phaseNames).map((phase) => {
    const rows = matches.filter((match) => match.phase === phase);
    const wins = rows.filter((match) => match.goalsFor > match.goalsAgainst).length;
    const goals = rows.reduce((sum, match) => sum + match.goalsFor, 0);
    const conceded = rows.reduce((sum, match) => sum + match.goalsAgainst, 0);
    return { phase, count: rows.length, wins, goals, conceded };
  });
  const columns = phases.map(({ phase, count, wins, goals, conceded }) => `<div class="compare-column">
    <h4>${phaseNames[phase]}</h4><p>${count} trận</p>
    <dl><div><dt>Tỷ lệ thắng</dt><dd>${count ? `${decimalForDisplay.format(wins / count * 100)}%` : '—'}</dd></div>
    <div><dt>Bàn ghi/trận</dt><dd>${count ? decimalForDisplay.format(goals / count) : '—'}</dd></div>
    <div><dt>Bàn thua/trận</dt><dd>${count ? decimalForDisplay.format(conceded / count) : '—'}</dd></div></dl>
  </div>`).join('');
  const { formation, mode } = matches[0];
  comparison.innerHTML = `<p class="field-help">${formation} / ${modes[mode]}</p><div class="compare-grid">${columns}</div><p class="field-help">${phases.every(({ count }) => count) ? 'Các số liệu tính từ trận bạn đã ghi. Nên thử thêm nếu mẫu còn ít.' : 'Ghi thêm trận ở giai đoạn còn thiếu để so sánh.'}</p>`;
}

function renderMatches() {
  const list = byId('matches');
  const mode = matchFilter.value;
  const matches = recentMatches().filter((match) => mode === 'all' || match.mode === mode);
  byId('match-total').textContent = `${matches.length} trận`;
  byId('more-matches').hidden = matches.length <= visibleMatches;
  list.replaceChildren();
  if (!matches.length) {
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.textContent = club.matches.length ? 'Chưa có trận ở chế độ đã chọn.' : 'Chưa có trận. Ghi tỉ số và một nhận xét sau trận đầu tiên.';
    list.append(empty);
    return;
  }
  for (const match of matches.slice(0, visibleMatches)) {
    const item = document.createElement('li');
    const outcome = match.goalsFor === match.goalsAgainst ? 'Hòa' : match.goalsFor > match.goalsAgainst ? 'Thắng' : 'Thua';
    item.className = 'match-row';
    item.dataset.match = match.id;
    item.innerHTML = `<div class="match-score" data-result="${outcome}"><strong>${match.goalsFor}–${match.goalsAgainst}</strong><span>${outcome}</span></div>
      <div class="match-copy"><strong></strong><p class="match-meta"></p><p class="match-note-text"></p></div>
      <div class="match-actions"><button type="button" class="text-button" data-match-action="edit">Sửa</button><button type="button" class="text-button" data-match-action="remove">Xóa</button></div>`;
    item.querySelector('.match-copy strong').textContent = match.experiment;
    item.querySelector('.match-meta').textContent = [dateForDisplay.format(new Date(`${match.date}T00:00:00Z`)), modes[match.mode], match.formation, phaseNames[match.phase], match.rank].filter(Boolean).join(' / ');
    const note = item.querySelector('.match-note-text');
    note.textContent = match.note;
    note.hidden = !match.note;
    for (const button of item.querySelectorAll('[data-match-action]')) button.setAttribute('aria-label', `${button.textContent} trận ${match.goalsFor}–${match.goalsAgainst}, ${match.experiment}`);
    list.append(item);
  }
}

for (const mode of Object.keys(modes)) {
  const control = byId(`squad-${mode}`);
  for (const formation of formationIds) control.add(new Option(`${formation} · ${formations[formation][mode].title}`, formation));
  control.addEventListener('change', () => {
    club.presets[mode] = control.value;
    saveClub();
    if (currentRosterMode === mode) renderRoster();
  });
}
for (const formation of formationIds) matchField('formation').add(new Option(formation, formation));

byId('team-color').addEventListener('input', (event) => {
  club.teamColor = textValue(event.target.value, 48);
  renderColorStatus();
  saveClub();
});
byId('salary-cap').addEventListener('input', (event) => {
  if (event.target.validity.valid) {
    club.cap = event.target.valueAsNumber;
    saveClub();
  }
  renderSalary();
});
byId('squad-mode').addEventListener('change', (event) => {
  currentRosterMode = event.target.value;
  renderRoster();
});
roster.addEventListener('input', (event) => {
  const row = event.target.closest('[data-slot]');
  if (!row) return;
  const player = playerInSlot(row.dataset.slot);
  if (event.target.matches('[data-player-name]')) {
    player.name = textValue(event.target.value, 65);
    renderColorStatus();
  }
  if (event.target.matches('[data-player-salary]')) {
    if (!event.target.validity.valid) {
      renderSalary();
      return;
    }
    player.salary = event.target.value === '' ? null : event.target.valueAsNumber;
  }
  if (event.target.matches('[data-player-color]')) {
    player.eligibleFor = event.target.checked ? club.teamColor : '';
    player.eligibleName = event.target.checked ? player.name : '';
    renderColorStatus();
  }
  renderSalary();
  saveClub();
});
roster.addEventListener('click', (event) => {
  const swap = event.target.closest('[data-swap]');
  if (swap) openReorder(Number(swap.closest('[data-slot]').dataset.slot));
});
byId('reorder-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const target = Number(byId('reorder-target').value);
  if (reorderFrom === null || !validInteger(target, 0, 10) || target === reorderFrom) return;
  const order = club.orders[currentRosterMode];
  [order[reorderFrom], order[target]] = [order[target], order[reorderFrom]];
  const saved = saveClub();
  reorderDialog.close();
  renderRoster();
  roster.querySelector(`[data-slot="${target}"] [data-swap]`)?.focus({ preventScroll: true });
  notice(saved ? 'Đã đổi vị trí cầu thủ.' : 'Đã đổi vị trí trong phiên này.');
});
byId('use-tactic').addEventListener('click', () => {
  currentRosterMode = state.mode;
  club.presets[state.mode] = state.formation;
  const saved = saveClub();
  renderSquadSettings();
  renderRoster();
  goToSection('squad');
  notice(saved ? `Đã chọn mẫu ${modes[state.mode]}.` : 'Đã chọn mẫu trong phiên này.');
});

byId('new-match').addEventListener('click', () => openMatch({ mode: matchFilter.value === 'all' ? state.mode : matchFilter.value }));
byId('log-tactic').addEventListener('click', () => openMatch());
matchField('mode').addEventListener('change', experimentOptions);
matchField('formation').addEventListener('change', experimentOptions);
matchField('experiment').addEventListener('input', (event) => { event.target.setCustomValidity(''); });
matchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(matchForm));
  if (!textValue(data.experiment, 64)) {
    matchField('experiment').setCustomValidity('Nhập tên bài thử.');
    matchField('experiment').reportValidity();
    return;
  }
  const entry = cleanMatch({ ...data, id: editingMatch ?? (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`),
    goalsFor: Number(data.goalsFor), goalsAgainst: Number(data.goalsAgainst) });
  if (!entry) {
    byId('match-error').textContent = 'Kiểm tra lại ngày đấu, sơ đồ và tỉ số trước khi lưu.';
    byId('match-error').hidden = false;
    return;
  }
  const existing = club.matches.findIndex((match) => match.id === entry.id);
  if (existing < 0) club.matches.push(entry);
  else club.matches[existing] = entry;
  const saved = saveClub();
  matchDialog.close();
  if (matchFilter.value !== 'all') matchFilter.value = entry.mode;
  renderComparison();
  experimentFilter.value = experimentKey(entry);
  renderComparisonResults(club.matches.filter((match) => experimentKey(match) === experimentFilter.value));
  renderMatches();
  goToSection('journal');
  notice(saved ? 'Đã lưu kết quả trận.' : 'Đã ghi kết quả cho phiên này.');
});
experimentFilter.addEventListener('change', () => {
  renderComparisonResults(club.matches.filter((match) => experimentKey(match) === experimentFilter.value));
});
matchFilter.addEventListener('change', () => {
  visibleMatches = matchPageSize;
  renderMatches();
});
byId('more-matches').addEventListener('click', () => {
  visibleMatches += matchPageSize;
  renderMatches();
});
byId('matches').addEventListener('click', (event) => {
  const button = event.target.closest('[data-match-action]');
  if (!button) return;
  const match = club.matches.find(({ id }) => id === button.closest('[data-match]').dataset.match);
  if (!match) return;
  if (button.dataset.matchAction === 'edit') openMatch({ entry: match });
  else {
    removingMatch = match.id;
    byId('remove-description').textContent = `${match.experiment} · ${match.goalsFor}–${match.goalsAgainst} · ${phaseNames[match.phase]}`;
    removeDialog.showModal();
  }
});
byId('confirm-remove').addEventListener('click', () => {
  if (!removingMatch) return;
  club.matches = club.matches.filter(({ id }) => id !== removingMatch);
  removingMatch = null;
  const saved = saveClub();
  removeDialog.close();
  renderComparison();
  renderMatches();
  byId('new-match').focus({ preventScroll: true });
  notice(saved ? 'Đã xóa trận đã ghi.' : 'Đã xóa trận trong phiên này.');
});

renderSquadSettings();
renderRoster();
renderComparison();
renderMatches();
