const DATA_URL = "missions.json";
const STORAGE_KEY = "cyber-city-progress-v1";
const grid = document.querySelector("#machine-grid");
const dialog = document.querySelector("#mission-dialog");
const dialogContent = document.querySelector("#dialog-content");
const toast = document.querySelector("#toast");
const progressBar = document.querySelector(".progress-track");
const progressFill = document.querySelector("#progress-fill");
const progressCount = document.querySelector("#progress-count");
const progressCaption = document.querySelector("#progress-caption");
const machineIcons = ["✉", "⌑", "◈", "⌁", "◎"];
const colors = ["mint", "violet", "blue", "coral", "gold"];
let missions = [];
let completed = loadProgress();
let activeMission = null;
let questionIndex = 0;
let answered = false;
let apiAvailable = false;

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : [];
  } catch { return []; }
}

function saveProgress() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(completed)); } catch { /* Progress still works for this visit. */ }
}

function updateProgress() {
  const count = Math.min(completed.length, missions.length);
  progressCount.textContent = String(count);
  progressBar.setAttribute("aria-valuemax", String(missions.length));
  progressBar.setAttribute("aria-valuenow", String(count));
  progressFill.style.width = missions.length ? `${count / missions.length * 100}%` : "0%";
  progressCaption.textContent = count === missions.length && count > 0
    ? "太好了！所有任務都完成了，安全習慣也跟著升級。"
    : count > 0 ? `已完成 ${count} 個任務，繼續累積日常防護力。` : "準備好開始第一個任務了嗎？";
  grid.querySelectorAll(".machine-card").forEach((card) => {
    const done = completed.includes(card.dataset.missionId);
    card.classList.toggle("is-complete", done);
    const status = card.querySelector(".machine-status");
    if (status) status.textContent = done ? "已通關" : "開始任務";
  });
}

function renderMissions() {
  grid.replaceChildren();
  missions.forEach((mission, index) => {
    const card = document.createElement("article");
    card.className = `machine-card ${colors[index % colors.length]}`;
    card.dataset.missionId = mission.id;
    const button = document.createElement("button");
    button.className = "machine-button";
    button.type = "button";
    button.setAttribute("aria-label", `${mission.title}：${mission.description}`);
    const head = document.createElement("div"); head.className = "machine-head";
    const tag = document.createElement("span"); tag.className = "machine-tag"; tag.textContent = mission.tag;
    const status = document.createElement("span"); status.className = "machine-status"; status.textContent = "開始任務";
    head.append(tag, status);
    const screen = document.createElement("div"); screen.className = "machine-screen";
    const art = document.createElement("span"); art.className = "machine-art"; art.setAttribute("aria-hidden", "true"); art.textContent = machineIcons[index % machineIcons.length];
    const screenName = document.createElement("span"); screenName.className = "screen-name"; screenName.textContent = mission.screen;
    const screenLight = document.createElement("span"); screenLight.className = "screen-light"; screenLight.setAttribute("aria-hidden", "true");
    screen.append(art, screenName, screenLight);
    const title = document.createElement("h3"); title.className = "machine-title"; title.textContent = mission.title;
    const desc = document.createElement("p"); desc.className = "machine-description"; desc.textContent = mission.description;
    const bottom = document.createElement("span"); bottom.className = "machine-enter";
    const enterLabel = document.createElement("span"); enterLabel.textContent = "進入機台";
    const enterIcon = document.createElement("b"); enterIcon.setAttribute("aria-hidden", "true"); enterIcon.textContent = "↗";
    bottom.append(enterLabel, enterIcon);
    button.append(head, screen, title, desc, bottom);
    button.addEventListener("click", () => startMission(mission));
    card.append(button);
    grid.append(card);
  });
  updateProgress();
}

function startMission(mission) {
  activeMission = mission;
  questionIndex = 0;
  answered = false;
  renderQuestion();
  dialog.showModal();
}

function renderQuestion() {
  const question = activeMission.questions[questionIndex];
  dialogContent.replaceChildren();
  const eyebrow = document.createElement("p"); eyebrow.className = "dialog-eyebrow"; eyebrow.textContent = `${activeMission.tag} / 安全判斷`;
  const title = document.createElement("h2"); title.id = "dialog-title"; title.textContent = activeMission.title;
  const count = document.createElement("p"); count.className = "question-count"; count.textContent = `情境 ${questionIndex + 1} / ${activeMission.questions.length}`;
  const prompt = document.createElement("p"); prompt.className = "question-prompt"; prompt.textContent = question.prompt;
  const options = document.createElement("div"); options.className = "answer-options"; options.setAttribute("role", "group"); options.setAttribute("aria-label", "選擇你的做法");
  question.options.forEach((option, index) => {
    const button = document.createElement("button"); button.className = "answer-option"; button.type = "button";
    const key = document.createElement("span"); key.className = "option-key"; key.textContent = String.fromCharCode(65 + index);
    const label = document.createElement("span"); label.textContent = option;
    button.append(key, label); button.addEventListener("click", () => chooseAnswer(index, question, button)); options.append(button);
  });
  const feedback = document.createElement("div"); feedback.className = "answer-feedback"; feedback.id = "answer-feedback"; feedback.setAttribute("aria-live", "polite");
  dialogContent.append(eyebrow, title, count, prompt, options, feedback);
}

async function chooseAnswer(selected, question, selectedButton) {
  if (answered) return;
  answered = true;
  const options = [...dialogContent.querySelectorAll(".answer-option")];
  options.forEach((button) => { button.disabled = true; });
  let correct = selected === question.answer;
  let explanation = question.explanation;
  if (apiAvailable) {
    try {
      const response = await fetch("api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ missionId: activeMission.id, questionIndex, answer: selected }),
      });
      if (response.ok) {
        const result = await response.json();
        correct = result.correct;
        explanation = result.explanation;
      }
    } catch { /* Keep local answer checking if the local API becomes unavailable. */ }
  }
  options[question.answer].classList.add("is-correct");
  if (!correct) selectedButton.classList.add("is-incorrect");
  const feedback = dialogContent.querySelector("#answer-feedback");
  const heading = document.createElement("strong"); heading.textContent = correct ? "判斷正確" : "再記住這個線索";
  const explanationText = document.createElement("p"); explanationText.textContent = explanation;
  const next = document.createElement("button"); next.className = "primary-button feedback-button"; next.type = "button";
  const isLast = questionIndex === activeMission.questions.length - 1;
  next.textContent = correct ? (isLast ? "完成任務" : "下一個情境") : "再試一次";
  next.addEventListener("click", () => {
    if (!correct) { answered = false; renderQuestion(); }
    else if (isLast) finishMission();
    else { questionIndex += 1; answered = false; renderQuestion(); }
  });
  feedback.classList.add(correct ? "feedback-correct" : "feedback-review");
  feedback.append(heading, explanationText, next);
  feedback.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function finishMission() {
  if (!completed.includes(activeMission.id)) completed.push(activeMission.id);
  saveProgress();
  updateProgress();
  dialogContent.replaceChildren();
  const icon = document.createElement("div"); icon.className = "finish-icon"; icon.setAttribute("aria-hidden", "true"); icon.textContent = "✦";
  const eyebrow = document.createElement("p"); eyebrow.className = "dialog-eyebrow"; eyebrow.textContent = "MISSION CLEAR";
  const title = document.createElement("h2"); title.id = "dialog-title"; title.textContent = "任務完成！";
  const copy = document.createElement("p"); copy.className = "finish-copy"; copy.textContent = activeMission.takeaway;
  const close = document.createElement("button"); close.className = "primary-button feedback-button"; close.type = "button"; close.textContent = "回到任務大廳"; close.addEventListener("click", () => dialog.close());
  dialogContent.append(icon, eyebrow, title, copy, close);
  showToast(`已通過「${activeMission.title}」，新知識已收入你的防護力。`);
}

let toastTimer;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3000);
}

document.querySelector("#reset-progress").addEventListener("click", () => {
  completed = [];
  saveProgress();
  updateProgress();
  showToast("任務進度已重設。準備好再出發！");
});
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});

async function init() {
  try {
    try {
      const health = await fetch("api/health");
      apiAvailable = health.ok;
    } catch { apiAvailable = false; }
    const response = await fetch(apiAvailable ? "api/missions" : DATA_URL);
    if (!response.ok) throw new Error("missions unavailable");
    missions = await response.json();
    if (!Array.isArray(missions) || !missions.length) throw new Error("empty missions");
    completed = completed.filter((id) => missions.some((mission) => mission.id === id));
    renderMissions();
  } catch {
    grid.innerHTML = '<p class="load-error">任務暫時無法載入，請重新整理頁面再試一次。</p>';
  }
}
init();
