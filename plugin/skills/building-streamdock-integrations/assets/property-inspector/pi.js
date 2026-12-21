// Property inspector without dependencies.
// - Every element with data-setting="name" (and optional data-default) is bound to settings.name; a change saves
//   the whole settings object with setSettings.
// - A <select data-source="devices"> is filled from the plugin: sendToPlugin {"request": "listDevices"} is
//   answered with sendToPropertyInspector {"devices": [{"id", "name"}]} or {"error": "..."}.
// - Rows with data-controller="Knob" / "Keypad" show only for that placement.
"use strict";

let socket = null;
let inspectorUUID = null;
let actionUUID = null;
let controller = null;
let settings = {};
let devices = null; // null until the plugin answered

function send(message) {
  if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function addOption(select, value, text) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = text;
  select.appendChild(option);
}

function fillDevices() {
  const select = document.querySelector("select[data-source='devices']");
  if (!select) return;
  const saved = settings[select.dataset.setting] || "";
  select.textContent = "";
  addOption(select, "", "First device found");
  (devices || []).forEach((device) => addOption(select, device.id, device.name));
  // Keep a saved device that is not listed, so opening the panel never changes the setting.
  if (saved && !(devices || []).some((device) => device.id === saved)) {
    addOption(select, saved, devices === null ? "Saved device" : "Saved device (not connected)");
  }
}

function fill() {
  fillDevices();
  document.querySelectorAll("[data-setting]").forEach((element) => {
    const value = settings[element.dataset.setting];
    element.value = value === undefined || value === "" ? element.dataset.default || "" : value;
  });
  document.querySelectorAll("[data-controller]").forEach((row) => {
    row.hidden = controller !== null && row.dataset.controller !== controller;
  });
}

function save(element) {
  settings = { ...settings, [element.dataset.setting]: element.value };
  send({ event: "setSettings", context: inspectorUUID, payload: settings });
}

function requestDevices() {
  document.getElementById("message").textContent = "Looking for devices...";
  send({ event: "sendToPlugin", action: actionUUID, context: inspectorUUID, payload: { request: "listDevices" } });
}

// Stream Dock calls this when the property inspector opens (the name is kept for Elgato compatibility).
// eslint-disable-next-line no-unused-vars
function connectElgatoStreamDeckSocket(port, uuid, registerEvent, appInfo, actionInfo) {
  inspectorUUID = uuid;
  try {
    const info = JSON.parse(actionInfo);
    actionUUID = info.action;
    settings = (info.payload && info.payload.settings) || {};
    controller = (info.payload && info.payload.controller) || null;
  } catch (e) {
    settings = {};
  }
  fill();
  socket = new WebSocket("ws://127.0.0.1:" + port);
  socket.onopen = () => {
    send({ event: registerEvent, uuid: uuid });
    send({ event: "getSettings", context: uuid });
    requestDevices();
  };
  socket.onmessage = (message) => {
    const data = JSON.parse(message.data);
    const payload = data.payload || {};
    if (data.event === "didReceiveSettings") {
      settings = payload.settings || {};
      fill();
    } else if (data.event === "sendToPropertyInspector") {
      const status = document.getElementById("message");
      if (Array.isArray(payload.devices)) {
        devices = payload.devices;
        status.textContent = devices.length ? "" : "No devices found.";
        fill();
      } else if (payload.error) {
        status.textContent = "Cannot list devices: " + payload.error;
      }
    }
  };
}

document.addEventListener("change", (event) => {
  if (event.target.dataset && event.target.dataset.setting) save(event.target);
});

document.addEventListener("click", (event) => {
  if (event.target.id === "rescan") requestDevices();
});
