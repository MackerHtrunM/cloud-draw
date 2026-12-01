const defaultPeople = ["小葉", "綠綠", "阿岑"];
const STORAGE_KEY = "leaf-draw-v2";
const peopleList = document.querySelector("#people-list");
const historyList = document.querySelector("#history-list");
const peopleCount = document.querySelector("#people-count");
const resultName = document.querySelector("#result-name");
const resultCaption = document.querySelector("#result-caption");
const resultKicker = document.querySelector("#result-kicker");
const resultCard = document.querySelector("#result-card");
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
  } catch { /* Start with the friendly demo list when storage is unavailable. */ }
  return { people: [...defaultPeople], history: [] };
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* The draw still works without storage. */ }
}

function renderPeople() {
  peopleCount.textContent = String(state.people.length).padStart(2, "0");
  peopleList.replaceChildren();
  if (!state.people.length) {
    const empty = document.createElement("p");
    empty.className = "list-empty";
    empty.textContent = "名單有點空，先加一位自願參與者吧";
    peopleList.append(empty);
    return;
  }

  state.people.forEach((name, index) => {
    const row = document.createElement("div");
    row.className = "person-row";
    const avatar = document.createElement("span");
    avatar.className = "person-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = name.trim().slice(0, 1) || "✿";
    const label = document.createElement("span");
    label.className = "person-name";
    label.textContent = name;
    const number = document.createElement("span");
    number.className = "person-index";
    number.textContent = String(index + 1).padStart(2, "0");
    const remove = document.createElement("button");
    remove.className = "remove-person";
    remove.type = "button";
    remove.setAttribute("aria-label", `移除 ${name}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      state.people.splice(index, 1);
      saveState();
      renderPeople();
      showToast(`已將 ${name} 移出派對名單`);
    });
    row.append(avatar, label, number, remove);
    peopleList.append(row);
  });
}

function renderHistory() {
  historyList.replaceChildren();
  if (!state.history.length) {
    const empty = document.createElement("li");
    empty.className = "history-empty";
    empty.textContent = "抽過的名字會出現在這裡";
    historyList.append(empty);
    return;
  }
  state.history.forEach((entry, index) => {
    const row = document.createElement("li");
    row.className = "history-item";
    const number = document.createElement("span");
    number.className = "history-number";
    number.textContent = String(state.history.length - index).padStart(2, "0");
    const name = document.createElement("span");
    name.textContent = entry.name;
    const time = document.createElement("time");
    time.className = "history-time";
    time.textContent = entry.time;
    row.append(number, name, time);
    historyList.append(row);
  });
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2300);
}

function addPerson(rawName) {
  const name = rawName.trim();
  if (!name) return;
  if (state.people.some((person) => person.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    showToast("這位朋友已經在派對名單裡了");
    return;
  }
  state.people.push(name);
  saveState();
  renderPeople();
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
    showToast("先加入一位自願參與者吧");
    document.querySelector("#name-input").focus();
    return;
  }

  drawing = true;
  drawButton.disabled = true;
  drawButtonLabel.textContent = "正在抽籤…";
  resultCard.classList.remove("is-winner");
  resultCard.classList.add("is-drawing");
  resultKicker.textContent = "LEAF DRAW IN PROGRESS";
  resultCaption.textContent = "隨機抽籤中⋯";

  let flickers = 0;
  const interval = setInterval(() => {
    resultName.textContent = state.people[randomIndex(state.people.length)];
    flickers += 1;
    if (flickers >= 10) {
      clearInterval(interval);
      const winner = state.people[randomIndex(state.people.length)];
      resultName.textContent = winner;
      resultKicker.textContent = "TODAY'S LEAF PICK";
      resultCaption.textContent = "本輪代表出爐；可自由跳過";
      resultCard.classList.remove("is-drawing");
      resultCard.classList.add("is-winner");
      state.history.unshift({ name: winner, time: new Intl.DateTimeFormat("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()) });
      state.history = state.history.slice(0, 8);
      saveState();
      renderHistory();
      showToast(`本輪代表：${winner}。結果僅供遊戲參考，可自由跳過。`);
      drawButton.disabled = false;
      drawButtonLabel.textContent = "再抽一位代表";
      drawing = false;
    }
  }, 90);
}

document.querySelector("#add-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#name-input");
  addPerson(input.value);
  input.value = "";
  input.focus();
});

drawButton.addEventListener("click", draw);
document.querySelector("#clear-history").addEventListener("click", () => {
  if (!state.history.length) return showToast("目前還沒有抽籤紀錄");
  state.history = [];
  saveState();
  renderHistory();
  showToast("抽籤紀錄已清除");
});
document.querySelector("#reset-button").addEventListener("click", () => {
  state = { people: [...defaultPeople], history: [] };
  saveState();
  renderPeople();
  renderHistory();
  resultName.textContent = "準備好了嗎？";
  resultKicker.textContent = "YOUR LEAF PICK";
  resultCaption.textContent = "本輪代表即將揭曉";
  resultCard.classList.remove("is-winner", "is-drawing");
  drawButtonLabel.textContent = "抽一位代表";
  showToast("名單已重設；請確認參與者都自願加入");
});
document.addEventListener("keydown", (event) => {
  if (event.code !== "Space" || event.repeat || event.target.matches("input, textarea, button")) return;
  event.preventDefault();
  draw();
});

renderPeople();
renderHistory();
