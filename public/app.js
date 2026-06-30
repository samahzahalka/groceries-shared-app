const loginPanel = document.querySelector("#loginPanel");
const loginForm = document.querySelector("#loginForm");
const codeInput = document.querySelector("#codeInput");
const visitorInput = document.querySelector("#visitorInput");
const welcomeText = document.querySelector("#welcomeText");
const workspaceWelcome = document.querySelector("#workspaceWelcome");
const workspace = document.querySelector("#workspace");
const addForm = document.querySelector("#addForm");
const shoppingList = document.querySelector("#shoppingList");
const itemTemplate = document.querySelector("#itemTemplate");
const emptyState = document.querySelector("#emptyState");
const counter = document.querySelector("#counter");
const status = document.querySelector("#status");
const searchInput = document.querySelector("#searchInput");
const storeFilter = document.querySelector("#storeFilter");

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
  document.querySelector("#nameInput").focus();
});

searchInput.addEventListener("input", render);
storeFilter.addEventListener("change", render);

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
    node.querySelector("strong").textContent = item.name;
    node.querySelector(".item-main span").textContent = item.quantity;
    node.querySelector(".item-meta").textContent = `${item.store} · added by ${item.addedBy}`;
    node.querySelector("button").addEventListener("click", async () => {
      await api(`/api/items/${item.id}`, { method: "DELETE" });
    });
    shoppingList.append(node);
  }
}
