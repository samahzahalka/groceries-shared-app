const loginPanel = document.querySelector("#loginPanel");
const loginForm = document.querySelector("#loginForm");
const codeInput = document.querySelector("#codeInput");
const visitorInput = document.querySelector("#visitorInput");
const welcomeText = document.querySelector("#welcomeText");
const workspaceWelcome = document.querySelector("#workspaceWelcome");
const workspace = document.querySelector("#workspace");
const addForm = document.querySelector("#addForm");
const storeInput = document.querySelector("#storeInput");
const addedByInput = document.querySelector("#addedByInput");
const shoppingList = document.querySelector("#shoppingList");
const itemTemplate = document.querySelector("#itemTemplate");
const emptyState = document.querySelector("#emptyState");
const counter = document.querySelector("#counter");
const status = document.querySelector("#status");
const searchInput = document.querySelector("#searchInput");
const storeFilter = document.querySelector("#storeFilter");
const quickStoreButtons = document.querySelectorAll(".store-chip");

let code = new URLSearchParams(location.search).get("code") || localStorage.getItem("shoppingCode") || "";
let visitorName = localStorage.getItem("visitorName") || "";
let items = [];
let events;
let pollTimer;

visitorInput.value = visitorName;
updateWelcome();

if (code) {
  codeInput.value = code;
  start();
}

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  code = codeInput.value.trim();
  visitorName = visitorInput.value.trim();
  localStorage.setItem("shoppingCode", code);
  localStorage.setItem("visitorName", visitorName);
  const nextUrl = new URL(location.href);
  nextUrl.searchParams.delete("code");
  history.replaceState(null, "", nextUrl);
  updateWelcome();
  start();
});

visitorInput.addEventListener("input", () => {
  visitorName = visitorInput.value.trim();
  updateWelcome();
});

addForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(addForm);
  const payload = Object.fromEntries(formData.entries());
  await api("/api/items", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  addForm.reset();
  addedByInput.value = visitorName || "";
  updateSelectedStoreChip();
  document.querySelector("#nameInput").focus();
});

searchInput.addEventListener("input", render);
storeFilter.addEventListener("change", render);
storeInput.addEventListener("input", updateSelectedStoreChip);

quickStoreButtons.forEach((button) => {
  button.addEventListener("click", () => {
    storeInput.value = button.dataset.store;
    updateSelectedStoreChip();
    document.querySelector("#quantityInput").focus();
  });
});

async function start() {
  try {
    status.textContent = "Checking access...";
    const data = await api("/api/items");
    items = data.items;
    loginPanel.classList.add("is-hidden");
    workspace.classList.remove("is-hidden");
    updateWelcome();
    render();
    connectEvents();
  } catch (error) {
    status.textContent = "No access";
    loginPanel.classList.remove("is-hidden");
    workspace.classList.add("is-hidden");
  }
}

function updateWelcome() {
  const text = visitorName ? `Hello ${visitorName}` : "Hello Belal and Samah";
  welcomeText.textContent = text;
  workspaceWelcome.textContent = text;
  if (!addedByInput.value.trim()) addedByInput.value = visitorName;
}

async function api(path, options = {}) {
  const separator = path.includes("?") ? "&" : "?";
  const response = await fetch(`${path}${separator}code=${encodeURIComponent(code)}`, options);
  if (!response.ok) throw new Error((await response.json()).error || "Request failed");
  return response.json();
}

function connectEvents() {
  if (events) events.close();
  if (pollTimer) clearInterval(pollTimer);
  events = new EventSource(`/api/events?code=${encodeURIComponent(code)}`);
  events.onopen = () => {
    status.textContent = "Connected";
    status.classList.remove("is-offline");
  };
  events.onmessage = (event) => {
    items = JSON.parse(event.data).items;
    render();
  };
  events.onerror = () => {
    events.close();
    status.textContent = "Connected";
    status.classList.remove("is-offline");
    pollTimer = setInterval(refreshItems, 2500);
  };
}

async function refreshItems() {
  try {
    const data = await api("/api/items");
    items = data.items;
    render();
    status.textContent = "Connected";
    status.classList.remove("is-offline");
  } catch {
    status.textContent = "Trying to reconnect";
    status.classList.add("is-offline");
  }
}

function render() {
  const query = searchInput.value.trim().toLowerCase();
  const selectedStore = storeFilter.value;
  const stores = [...new Set(items.map((item) => item.store).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he"));

  storeFilter.innerHTML = '<option value="">All stores</option>';
  for (const store of stores) {
    const option = document.createElement("option");
    option.value = store;
    option.textContent = store;
    option.selected = store === selectedStore;
    storeFilter.append(option);
  }

  const visibleItems = items.filter((item) => {
    const text = `${item.name} ${item.store} ${item.quantity} ${item.addedBy}`.toLowerCase();
    return (!query || text.includes(query)) && (!selectedStore || item.store === selectedStore);
  });

  shoppingList.innerHTML = "";
  emptyState.classList.toggle("is-hidden", visibleItems.length > 0);
  counter.textContent = `${visibleItems.length} ${visibleItems.length === 1 ? "item" : "items"}`;

  for (const item of visibleItems) {
    const node = itemTemplate.content.firstElementChild.cloneNode(true);
    node.dataset.storeTone = getStoreTone(item.store);
    node.querySelector("strong").textContent = item.name;
    node.querySelector(".quantity-badge").textContent = item.quantity;
    node.querySelector(".item-subtitle").textContent = `Added by ${item.addedBy}`;
    node.querySelector(".store-pill").textContent = item.store;
    node.querySelector(".added-by").textContent = timeAgo(item.createdAt);
    node.querySelector("button").addEventListener("click", async () => {
      await api(`/api/items/${item.id}`, { method: "DELETE" });
    });
    shoppingList.append(node);
  }
}

function updateSelectedStoreChip() {
  const selectedStore = storeInput.value.trim().toLowerCase();
  quickStoreButtons.forEach((button) => {
    button.classList.toggle("is-selected", button.dataset.store.toLowerCase() === selectedStore);
  });
}

function getStoreTone(store = "") {
  const text = store.toLowerCase();
  if (text.includes("pharm")) return "blue";
  if (text.includes("bak")) return "peach";
  if (text.includes("market")) return "green";
  if (text.includes("super")) return "gold";
  const tones = ["gold", "green", "blue", "peach"];
  const total = [...store].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return tones[total % tones.length];
}

function timeAgo(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just added";
  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return "Just added";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}
