"use strict";

const cloud = { student: "s1", ledger: {}, revision: null };
const operationStorage = "classtag.mqtt.codigoOperacao";
const mqttConfig = window.CLASSTAG || {};
let mqttClient;
let pendingOperation;
let lastSnapshot = 0;

function statusCloud(text) {
  $("cloudStatus").textContent = text;
}

function refreshCloud() {
  if (!user) return;
  if (!mqttConfig.topic || !window.mqtt) {
    statusCloud("Configure a estação com preparar.py");
    return;
  }
  if (!mqttClient) connectBroker();
  else if (mqttClient.connected && Date.now() - lastSnapshot > 9000) {
    statusCloud("MQTT conectado · aguardando o ESP32");
  }
}

function connectBroker() {
  statusCloud("Conectando ao MQTT…");
  const options = {
    clientId: "ct-web-" + crypto.randomUUID().slice(0, 18),
    connectTimeout: 8000,
    reconnectPeriod: 2400,
    queueQoSZero: false,
    resubscribe: false
  };
  mqttClient = window.mqtt.connect(mqttConfig.broker, options);
  mqttClient.on("connect", () => {
    statusCloud("MQTT conectado · aguardando o ESP32");
    mqttClient.subscribe([mqttConfig.topic + "/estado", mqttConfig.topic + "/confirmacao"]);
  });
  mqttClient.on("offline", () => statusCloud("Reconectando ao MQTT…"));
  mqttClient.on("error", () => statusCloud("Conexão com o MQTT indisponível"));
  mqttClient.on("message", (topic, bytes) => {
    if (!user || bytes.length > 4096) return;
    let data;
    try {
      data = JSON.parse(bytes.toString());
    } catch {
      return;
    }
    if (topic === mqttConfig.topic + "/estado") acceptSnapshot(data);
    if (topic === mqttConfig.topic + "/confirmacao" && pendingOperation?.id === data?.id &&
        typeof data.message === "string") finishOperation(data.message, true);
  });
}

function acceptSnapshot(data) {
  if (data?.protocol !== 1 || typeof data.revision !== "string" ||
      !/^s[1-9]$/.test(data.student) || !Array.isArray(data.rows)) return;
  const ledger = {};
  for (const row of data.rows) {
    if (!row || !/^\d{4}-\d{2}-\d{2}$/.test(row.day) || !/^s[1-9]$/.test(row.student) ||
        !Number.isFinite(row.school) || row.school < 1700000000000 ||
        row.school >= 4102444800000 ||
        (row.room !== null && (!Number.isFinite(row.room) || row.room < row.school || row.room >= 4102444800000))) continue;
    (ledger[row.day] ||= {})[row.student] = { ESCOLA: row.school, SALA: row.room };
  }
  const changed = cloud.revision !== data.revision || JSON.stringify(ledger) !== JSON.stringify(cloud.ledger);
  Object.assign(cloud, { student: data.student, revision: data.revision, ledger });
  lastSnapshot = Date.now();
  statusCloud("Estação Wi-Fi online");
  if (changed && user) render();
}

function setControlsDisabled(disabled) {
  for (const id of ["target", "schoolButton", "roomButton", "resetButton"]) $(id).disabled = disabled;
}

function finishOperation(message, accepted) {
  const result = pendingOperation;
  pendingOperation = null;
  if (result) clearTimeout(result.timer);
  if (accepted && result) sessionStorage.setItem(operationStorage, result.code);
  if (!accepted) sessionStorage.removeItem(operationStorage);
  setControlsDisabled(false);
  if (user) {
    renderJourney();
    if (message) toast(message);
  }
}

function clearOperationCode() {
  finishOperation("", false);
  if (mqttClient) {
    mqttClient.removeAllListeners("message");
    mqttClient.end(true);
    mqttClient = undefined;
  }
  cloud.revision = null;
  lastSnapshot = 0;
}

async function signCommand(code, command) {
  const encoder = new TextEncoder();
  const contents = [command.action, command.student, command.revision, command.id].join("\n");
  const key = await crypto.subtle.importKey("raw", encoder.encode(code),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(contents));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function sendCommand(action, student = "") {
  if (!managesStation() || pendingOperation) return;
  if (!mqttClient?.connected || !cloud.revision || Date.now() - lastSnapshot > 9000) {
    toast("Aguarde a estação Wi-Fi ficar online.");
    renderJourney();
    return;
  }
  const code = sessionStorage.getItem(operationStorage) ||
    prompt("Digite o código de operação do arquivo instalacao.txt.")?.trim();
  if (!code) {
    renderJourney();
    return;
  }
  const command = { action, student, revision: cloud.revision, id: crypto.randomUUID() };
  const current = { id: command.id, code };
  pendingOperation = current;
  setControlsDisabled(true);
  try {
    command.mac = await signCommand(code, command);
    if (pendingOperation !== current) return;
    current.timer = setTimeout(() => {
      if (pendingOperation === current) finishOperation("Confira o código e a conexão da placa.", false);
    }, 5000);
    mqttClient.publish(mqttConfig.topic + "/controle", JSON.stringify(command), { qos: 0 }, error => {
      if (error && pendingOperation === current) finishOperation("Confira a conexão com o MQTT.", false);
    });
  } catch {
    if (pendingOperation === current) finishOperation("Abra o portal pelo endereço HTTPS do GitHub Pages.", false);
  }
}
