const defaultPeople = [];
const STORAGE_KEY = "leaf-draw-v4";
const peopleList = document.querySelector("#people-list");
const historyList = document.querySelector("#history-list");
const peopleCount = document.querySelector("#people-count");
const resultName = document.querySelector("#result-name");
const resultCaption = document.querySelector("#result-caption");
const resultKicker = document.querySelector("#result-kicker");
const resultCard = document.querySelector(".result-panel");
const drawButton = document.querySelector("#draw-button");
const drawButtonLabel = document.querySelector("#draw-button-label");
const toast = document.querySelector("#toast");

let state = loadState();
let drawing = false;
let toastTimer;

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.people) && Array.isArray(saved.history)) {
      return { people: saved.people.filter((name) => typeof name === "string"), history: saved.history.slice(0, 8) };
    }
  } catch { /* Continue with an empty list when browser storage is unavailable. */ }
  return { people: [...defaultPeople], history: [] };
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* The draw still works without browser storage. */ }
}

function renderPeople() {
  peopleCount.textContent = String(state.people.length).padStart(2, "0");
  peopleList.replaceChildren();
  if (!state.people.length) {
    const empty = document.createElement("div");
    empty.className = "list-empty";
    const title = document.createElement("p");
    title.className = "list-empty-title title-4";
    title.textContent = "名單目前是空的";
    const copy = document.createElement("p");
    copy.className = "list-empty-copy body-6";
    copy.textContent = "加入自願參與者後，即可抽出本輪代表。";
    empty.append(title, copy);
    peopleList.append(empty);
    return;
  }

  state.people.forEach((name, index) => {
    const row = document.createElement("div");
    row.className = "person-row";
    const avatar = document.createElement("span");
    avatar.className = "person-avatar caption-4";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = name.trim().slice(0, 1) || "LD";
    const label = document.createElement("span");
    label.className = "person-name title-4";
    label.textContent = name;
    const number = document.createElement("span");
    number.className = "person-index caption-5";
    number.textContent = String(index + 1).padStart(2, "0");
    const remove = document.createElement("button");
    remove.className = "remove-person button-sm";
    remove.type = "button";
    remove.setAttribute("aria-label", `移除 ${name}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      state.people.splice(index, 1);
      saveState();
      renderPeople();
      showToast(`已將 ${name} 移出派對名單。`);
    });
    row.append(avatar, label, number, remove);
    peopleList.append(row);
  });
}

function renderHistory() {
  historyList.replaceChildren();
  if (!state.history.length) {
    const empty = document.createElement("li");
    empty.className = "history-empty body-6";
    empty.textContent = "還沒有抽籤紀錄。";
    historyList.append(empty);
    return;
  }
  state.history.forEach((entry, index) => {
    const row = document.createElement("li");
    row.className = "history-item";
    const number = document.createElement("span");
    number.className = "history-number caption-5";
    number.textContent = String(state.history.length - index).padStart(2, "0");
    const name = document.createElement("span");
    name.className = "history-name title-4";
    name.textContent = entry.name;
    const time = document.createElement("time");
    time.className = "history-time caption-5";
    time.textContent = entry.time;
    row.append(number, name, time);
    historyList.append(row);
  });
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2600);
}

function addPerson(rawName) {
  const name = rawName.trim();
  if (!name) return false;
  if (state.people.some((person) => person.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    showToast("這個名字已在派對名單中。");
    return false;
  }
  state.people.push(name);
  saveState();
  renderPeople();
  showToast(`已加入 ${name}。`);
  return true;
}

function randomIndex(length) {
  if (globalThis.crypto?.getRandomValues) {
    const limit = Math.floor(0x100000000 / length) * length;
    const value = new Uint32Array(1);
    do { crypto.getRandomValues(value); } while (value[0] >= limit);
    return value[0] % length;
  }
  return Math.floor(Math.random() * length);
}

function draw() {
  if (drawing) return;
  if (!state.people.length) {
    showToast("名單是空的，請先加入自願參與者。");
    document.querySelector("#name-input").focus();
    return;
  }

  drawing = true;
  drawButton.disabled = true;
  drawButtonLabel.textContent = "抽籤中";
  resultCard.classList.remove("is-winner");
  resultCard.classList.add("is-drawing");
  resultKicker.textContent = "抽籤進行中";
  resultCaption.textContent = "正在隨機抽選。";

  let flickers = 0;
  const interval = setInterval(() => {
    resultName.textContent = state.people[randomIndex(state.people.length)];
    flickers += 1;
    if (flickers >= 8) {
      clearInterval(interval);
      const winner = state.people[randomIndex(state.people.length)];
      resultName.textContent = winner;
      resultKicker.textContent = "本輪結果";
      resultCaption.textContent = "結果只是遊戲，任何人都可以跳過。";
      resultCard.classList.remove("is-drawing");
      resultCard.classList.add("is-winner");
      state.history.unshift({ name: winner, time: new Intl.DateTimeFormat("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()) });
      state.history = state.history.slice(0, 8);
      saveState();
      renderHistory();
      showToast(`本輪代表：${winner}。結果只是遊戲。`);
      drawButton.disabled = false;
      drawButtonLabel.textContent = "再次抽出代表";
      drawing = false;
    }
  }, 90);
}

document.querySelector("#add-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#name-input");
  if (addPerson(input.value)) input.value = "";
  input.focus();
});

drawButton.addEventListener("click", draw);
document.querySelector("#clear-history").addEventListener("click", () => {
  if (!state.history.length) return showToast("目前沒有抽籤紀錄。");
  state.history = [];
  saveState();
  renderHistory();
  showToast("抽籤紀錄已清除。");
});
document.querySelector("#reset-button").addEventListener("click", () => {
  state = { people: [...defaultPeople], history: [] };
  saveState();
  renderPeople();
  renderHistory();
  resultName.textContent = "等待抽籤";
  resultKicker.textContent = "本輪抽選";
  resultCaption.textContent = "加入願意參與的人，再開始抽選。";
  resultCard.classList.remove("is-winner", "is-drawing");
  drawButton.disabled = false;
  drawButtonLabel.textContent = "抽出本輪代表";
  showToast("名單與紀錄已重設。");
});
document.addEventListener("keydown", (event) => {
  if (event.code !== "Space" || event.repeat || event.target.matches("input, textarea, button")) return;
  event.preventDefault();
  draw();
});

renderPeople();
renderHistory();

const revealTokens = document.querySelectorAll(".reveal-token");
if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.5, rootMargin: "0px 0px -10% 0px" });
  revealTokens.forEach((token) => revealObserver.observe(token));
} else {
  revealTokens.forEach((token) => token.classList.add("is-visible"));
}
