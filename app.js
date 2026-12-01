const CHALLENGES_URL = "challenges.json";
const challengeList = document.querySelector("#challenge-list");
const scoreboardList = document.querySelector("#scoreboard-list");
const filters = document.querySelector("#category-filters");
const authDialog = document.querySelector("#auth-dialog");
const authPanel = document.querySelector("#auth-panel");
const challengeDialog = document.querySelector("#challenge-dialog");
const challengeDetail = document.querySelector("#challenge-detail");
const toast = document.querySelector("#toast");
let challenges = [];
let selectedCategory = "全部";
let activeChallenge = null;
let currentUser = null;
let apiAvailable = false;
let toastTimer;

async function api(path, body) {
  const response = await fetch(`api/${path}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    credentials: "same-origin",
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "連線失敗，請稍後再試。 ");
  return result;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3000);
}

function updateAccount() {
  const area = document.querySelector("#account-area");
  area.replaceChildren();
  if (!currentUser) {
    const login = document.createElement("button"); login.className = "nav-login"; login.type = "button"; login.textContent = "登入"; login.id = "open-login";
    const register = document.createElement("button"); register.className = "nav-register"; register.type = "button"; register.textContent = "建立帳號"; register.id = "open-register";
    login.addEventListener("click", () => openAuth("login"));
    register.addEventListener("click", () => openAuth("register"));
    area.append(login, register);
    return;
  }
  const profile = document.createElement("button"); profile.className = "user-chip"; profile.type = "button";
  const avatar = document.createElement("span"); avatar.className = "user-avatar"; avatar.textContent = currentUser.name.slice(0, 1).toUpperCase();
  const details = document.createElement("span"); details.className = "user-details";
  const name = document.createElement("strong"); name.textContent = currentUser.name;
  const score = document.createElement("small"); score.textContent = `${currentUser.score || 0} 分`;
  details.append(name, score); profile.append(avatar, details);
  const logout = document.createElement("button"); logout.className = "nav-login"; logout.type = "button"; logout.textContent = "登出";
  logout.addEventListener("click", async () => {
    try { await api("logout", {}); } catch { /* The local session may already have expired. */ }
    currentUser = null; updateAccount(); renderChallenges(); showToast("已登出帳號。");
  });
  area.append(profile, logout);
}

function renderFilters() {
  const categories = ["全部", ...new Set(challenges.map((item) => item.category))];
  filters.replaceChildren();
  categories.forEach((category) => {
    const button = document.createElement("button");
    button.className = `category-filter${selectedCategory === category ? " is-selected" : ""}`;
    button.type = "button"; button.textContent = category;
    button.setAttribute("aria-pressed", String(selectedCategory === category));
    button.addEventListener("click", () => { selectedCategory = category; renderFilters(); renderChallenges(); });
    filters.append(button);
  });
}

function renderChallenges() {
  challengeList.replaceChildren();
  const query = document.querySelector("#challenge-search").value.trim().toLocaleLowerCase();
  const visible = challenges.filter((challenge) => {
    const matchesCategory = selectedCategory === "全部" || challenge.category === selectedCategory;
    const matchesQuery = `${challenge.title} ${challenge.category} ${challenge.description}`.toLocaleLowerCase().includes(query);
    return matchesCategory && matchesQuery;
  });
  document.querySelector("#empty-state").hidden = visible.length > 0;
  visible.forEach((challenge) => {
    const row = document.createElement("tr");
    const nameCell = document.createElement("td"); nameCell.dataset.label = "挑戰名稱";
    const open = document.createElement("button"); open.className = "challenge-name-button"; open.type = "button";
    const icon = document.createElement("span"); icon.className = `challenge-icon icon-${challenge.color}`; icon.textContent = challenge.icon;
    const titleWrap = document.createElement("span"); titleWrap.className = "challenge-title-wrap";
    const title = document.createElement("strong"); title.textContent = challenge.title;
    const desc = document.createElement("small"); desc.textContent = challenge.description;
    titleWrap.append(title, desc); open.append(icon, titleWrap); open.addEventListener("click", () => openChallenge(challenge)); nameCell.append(open);
    const category = document.createElement("td"); category.dataset.label = "類別"; const categoryTag = document.createElement("span"); categoryTag.className = "category-tag"; categoryTag.textContent = challenge.category; category.append(categoryTag);
    const difficulty = document.createElement("td"); difficulty.dataset.label = "難度"; difficulty.textContent = challenge.difficulty;
    const points = document.createElement("td"); points.dataset.label = "分數"; points.className = "point-value"; points.textContent = `${challenge.points} 分`;
    const status = document.createElement("td"); status.dataset.label = "狀態";
    const isSolved = currentUser?.solved?.includes(challenge.id);
    const statusPill = document.createElement("span"); statusPill.className = `status-pill${isSolved ? " is-solved" : ""}`; statusPill.textContent = isSolved ? "已通過" : "未通過"; status.append(statusPill);
    row.append(nameCell, category, difficulty, points, status); challengeList.append(row);
  });
}

function renderScoreboard(entries = []) {
  scoreboardList.replaceChildren();
  if (!apiAvailable) {
    const row = document.createElement("tr"); const cell = document.createElement("td"); cell.colSpan = 4; cell.className = "table-loading"; cell.textContent = "登入與排行榜需要連接 Python 後端。"; row.append(cell); scoreboardList.append(row); return;
  }
  if (!entries.length) {
    const row = document.createElement("tr"); const cell = document.createElement("td"); cell.colSpan = 4; cell.className = "table-loading"; cell.textContent = "目前還沒有解題紀錄，成為第一位上榜的玩家吧。"; row.append(cell); scoreboardList.append(row); return;
  }
  entries.forEach((entry, index) => {
    const row = document.createElement("tr");
    const rank = document.createElement("td"); rank.dataset.label = "排名"; const rankMark = document.createElement("span"); rankMark.className = `rank-mark${index < 3 ? ` rank-${index + 1}` : ""}`; rankMark.textContent = String(index + 1).padStart(2, "0"); rank.append(rankMark);
    const player = document.createElement("td"); player.dataset.label = "解題者"; const playerWrap = document.createElement("span"); playerWrap.className = "player-cell"; const avatar = document.createElement("span"); avatar.className = "player-avatar"; avatar.textContent = entry.name.slice(0, 1).toUpperCase(); const name = document.createElement("strong"); name.textContent = entry.name; playerWrap.append(avatar, name); player.append(playerWrap);
    const solves = document.createElement("td"); solves.dataset.label = "通過題數"; solves.textContent = `${entry.solves} 題`;
    const points = document.createElement("td"); points.dataset.label = "積分"; points.className = "point-value"; points.textContent = `${entry.score} 分`;
    row.append(rank, player, solves, points); scoreboardList.append(row);
  });
}

function openAuth(mode = "login", error = "") {
  authPanel.replaceChildren();
  const kicker = document.createElement("p"); kicker.className = "dialog-kicker"; kicker.textContent = "CYBER CITY ACCOUNT";
  const title = document.createElement("h2"); title.id = "auth-title"; title.textContent = mode === "login" ? "登入安全星城" : "建立玩家帳號";
  const copy = document.createElement("p"); copy.className = "dialog-copy"; copy.textContent = mode === "login" ? "登入後提交 flag，保存你的解題進度。" : "建立帳號後就能參與挑戰並登上排行榜。";
  const form = document.createElement("form"); form.className = "auth-form"; form.noValidate = true;
  if (mode === "register") {
    form.append(makeField("玩家名稱", "name", "text", "3 到 20 個英數字或底線", { minLength: 3, maxLength: 20, autocomplete: "username" }));
    form.append(makeField("電子郵件", "email", "email", "name@example.com", { autocomplete: "email" }));
  } else {
    form.append(makeField("電子郵件", "email", "email", "name@example.com", { autocomplete: "email" }));
  }
  form.append(makeField("密碼", "password", "password", "至少 10 個字元", { minLength: 10, autocomplete: mode === "login" ? "current-password" : "new-password" }));
  const notice = document.createElement("p"); notice.className = "api-notice";
  notice.textContent = apiAvailable ? "帳號資料只會送到這個 Python 伺服器。" : "目前是 GitHub Pages 展示版。啟動 Python 伺服器後才能登入或建立帳號。";
  const feedback = document.createElement("p"); feedback.className = "form-feedback"; feedback.setAttribute("role", "status"); feedback.textContent = error;
  const submit = document.createElement("button"); submit.className = "button button-primary auth-submit"; submit.type = "submit"; submit.textContent = mode === "login" ? "登入並繼續" : "建立帳號";
  const switchLine = document.createElement("p"); switchLine.className = "auth-switch";
  switchLine.append(document.createTextNode(mode === "login" ? "還沒有帳號？ " : "已經有帳號？ "));
  const switchButton = document.createElement("button"); switchButton.type = "button"; switchButton.textContent = mode === "login" ? "立即建立" : "登入"; switchButton.addEventListener("click", () => openAuth(mode === "login" ? "register" : "login")); switchLine.append(switchButton);
  form.append(notice, feedback, submit);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const emailField = form.elements.email;
    if (!emailField.value.trim() || !emailField.validity.valid) { feedback.textContent = "請輸入有效的電子郵件地址。"; emailField.focus(); return; }
    if (String(data.password).length < 10) { feedback.textContent = "密碼至少需要 10 個字元。"; form.elements.password.focus(); return; }
    if (!apiAvailable) { feedback.textContent = "GitHub Pages 無法執行 Python。請在本機啟動 app.py，或部署 Python 後端。"; return; }
    submit.disabled = true; submit.textContent = "連線中…";
    try {
      const result = await api(mode === "login" ? "login" : "register", data);
      currentUser = result.user; updateAccount(); renderChallenges(); await refreshScoreboard(); authDialog.close(); showToast(mode === "login" ? `歡迎回來，${currentUser.name}。` : "帳號已建立，歡迎加入挑戰。");
    } catch (err) { feedback.textContent = err.message; submit.disabled = false; submit.textContent = mode === "login" ? "登入並繼續" : "建立帳號"; }
  });
  authPanel.append(kicker, title, copy, form, switchLine);
  authDialog.showModal();
  form.querySelector("input")?.focus();
}

function makeField(labelText, name, type, placeholder, options = {}) {
  const wrapper = document.createElement("label"); wrapper.className = "form-field"; wrapper.append(document.createTextNode(labelText));
  const input = document.createElement("input"); input.name = name; input.type = type; input.placeholder = placeholder; input.required = true; input.autocomplete = options.autocomplete || "off";
  if (options.minLength) input.minLength = options.minLength;
  if (options.maxLength) input.maxLength = options.maxLength;
  wrapper.append(input); return wrapper;
}

function openChallenge(challenge) {
  activeChallenge = challenge;
  challengeDetail.replaceChildren();
  const kicker = document.createElement("p"); kicker.className = "dialog-kicker"; kicker.textContent = `${challenge.category.toUpperCase()} // ${challenge.difficulty.toUpperCase()}`;
  const title = document.createElement("h2"); title.id = "challenge-title"; title.textContent = challenge.title;
  const score = document.createElement("span"); score.className = "challenge-score"; score.textContent = `${challenge.points} 分`;
  const description = document.createElement("p"); description.className = "challenge-prompt"; description.textContent = challenge.prompt;
  const materials = document.createElement("div"); materials.className = "challenge-materials";
  challenge.materials.forEach((line) => { const p = document.createElement("p"); p.textContent = line; materials.append(p); });
  const hint = document.createElement("details"); hint.className = "hint-details"; const hintTitle = document.createElement("summary"); hintTitle.textContent = "查看提示"; const hintCopy = document.createElement("p"); hintCopy.textContent = challenge.hint; hint.append(hintTitle, hintCopy);
  challengeDetail.append(kicker, title, score, description, materials, hint);
  if (currentUser?.solved?.includes(challenge.id)) {
    const solved = document.createElement("p"); solved.className = "solved-message"; solved.textContent = "你已經解出這一題。解題紀錄已保存。"; challengeDetail.append(solved);
  } else if (!currentUser) {
    const gate = document.createElement("div"); gate.className = "challenge-gate"; const text = document.createElement("p"); text.textContent = "登入後就可以提交 flag 並保存解題紀錄。"; const login = document.createElement("button"); login.className = "button button-primary"; login.type = "button"; login.textContent = "登入後提交"; login.addEventListener("click", () => { challengeDialog.close(); openAuth("login"); }); gate.append(text, login); challengeDetail.append(gate);
  } else {
    const form = document.createElement("form"); form.className = "flag-form"; const label = document.createElement("label"); label.htmlFor = "flag-input"; label.textContent = "提交你的 flag"; const inputRow = document.createElement("div"); inputRow.className = "flag-row"; const input = document.createElement("input"); input.id = "flag-input"; input.name = "flag"; input.placeholder = "flag{...}"; input.autocomplete = "off"; input.required = true; const submit = document.createElement("button"); submit.className = "button button-primary"; submit.type = "submit"; submit.textContent = "送出 flag"; inputRow.append(input, submit); const feedback = document.createElement("p"); feedback.className = "form-feedback"; feedback.setAttribute("role", "status"); const backendNote = document.createElement("p"); backendNote.className = "api-notice"; backendNote.textContent = apiAvailable ? "每題只會記錄首次正確解答。" : "GitHub Pages 展示版無法驗證 flag，請啟動 Python 伺服器。"; form.append(label, inputRow, feedback, backendNote);
    form.addEventListener("submit", async (event) => {
      event.preventDefault(); if (!input.value.trim()) { feedback.textContent = "請輸入 flag。"; input.focus(); return; }
      if (!apiAvailable) { feedback.textContent = "此展示版沒有連接 Python 後端，無法驗證提交。"; return; }
      submit.disabled = true; submit.textContent = "驗證中…";
      try {
        const result = await api("submit", { challengeId: challenge.id, flag: input.value.trim() });
        if (result.correct) { currentUser = result.user; updateAccount(); renderChallenges(); await refreshScoreboard(); feedback.className = "form-feedback is-success"; feedback.textContent = `Flag 正確，獲得 ${result.points} 分。`; input.disabled = true; submit.textContent = "已通過"; }
        else { feedback.textContent = "Flag 不正確，再檢查一次線索。"; submit.disabled = false; submit.textContent = "送出 flag"; }
      } catch (err) { feedback.textContent = err.message; submit.disabled = false; submit.textContent = "送出 flag"; }
    });
    challengeDetail.append(form);
  }
  challengeDialog.showModal();
}

async function refreshScoreboard() {
  if (!apiAvailable) { renderScoreboard(); return; }
  try { const result = await api("scoreboard"); renderScoreboard(result.entries); }
  catch { renderScoreboard(); }
}

document.querySelector("#challenge-search").addEventListener("input", renderChallenges);
document.querySelector("#filter-toggle").addEventListener("click", (event) => {
  const isOpen = event.currentTarget.getAttribute("aria-expanded") === "true";
  event.currentTarget.setAttribute("aria-expanded", String(!isOpen));
  filters.classList.toggle("is-open", !isOpen);
});
document.querySelector("#open-login").addEventListener("click", () => openAuth("login"));
document.querySelector("#open-register").addEventListener("click", () => openAuth("register"));
for (const dialog of [authDialog, challengeDialog]) dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });

async function init() {
  try {
    try { const health = await fetch("api/health"); apiAvailable = health.ok; } catch { apiAvailable = false; }
    const source = apiAvailable ? await api("challenges") : await fetch(CHALLENGES_URL).then((response) => { if (!response.ok) throw new Error(); return response.json(); });
    challenges = source.challenges || source;
    document.querySelector("#challenge-total").textContent = String(challenges.length).padStart(2, "0");
    renderFilters();
    if (apiAvailable) {
      try { const result = await api("me"); currentUser = result.user; } catch { currentUser = null; }
      if (currentUser) { currentUser.score = currentUser.score || 0; currentUser.solved = currentUser.solved || []; }
    }
    updateAccount(); renderChallenges(); await refreshScoreboard();
  } catch {
    challengeList.innerHTML = '<tr><td colspan="5" class="table-loading">挑戰清單目前無法載入，請重新整理。</td></tr>';
    renderScoreboard();
  }
}
init();
