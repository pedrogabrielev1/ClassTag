"use strict";



const titles = {
  student: ["Minha presença", "Veja seus horários de entrada e suas chamadas."],
  family: ["Acompanhamento familiar", "Consulte a chegada à escola e à sala de sua dependente."],
  teacher: ["Presença da turma", "Consulte as entradas dos alunos da sua turma."],
  direction: ["Movimento escolar", "Acompanhe os horários de entrada na escola e nas salas."],
  admin: ["Estação de presença", "Vincule um estudante e acompanhe os dois pontos de registro."]
};
const timeFormat = new Intl.DateTimeFormat("pt-BR", { timeStyle: "medium", timeZone: "America/Fortaleza" });
const showTime = stamp => stamp ? timeFormat.format(new Date(stamp)) : "—";
const managesStation = () => ["admin", "direction"].includes(user?.key);

function passages() {
  return cloud.ledger;
}

function stationStudent() {
  return db.students.find(student => student.id === cloud.student);
}

function configureArea() {
  document.querySelectorAll(".nav").forEach(button => {
    button.hidden = !user.pages.includes(button.dataset.page);
  });
  const direction = user.key === "direction";
  document.querySelectorAll("#dashboard [data-go]").forEach(button => {
    button.dataset.go = direction ? "journey" : "attendance";
    button.textContent = direction ? "Consultar entradas" : "Abrir frequência";
  });
  $("dashboard").querySelector("h1").textContent = direction ? "Visão da direção" : "Visão geral";
  $("attendance").querySelector("h1").textContent = user.key === "teacher" ? "Chamada da turma" : "Frequência";
  $("station").hidden = !managesStation();
  $("personalCalls").hidden = !user.studentId;
  marks = {};
}

function rowsOrEmpty(rows, columns, message) {
  return rows.join("") || '<tr><td colspan="' + columns + '">' + message + '</td></tr>';
}

function renderJourney() {
  renderNotes();
  const ledger = passages();
  const allowed = db.students.filter(student =>
    (!user.studentId || student.id === user.studentId) &&
    (!user.classId || student.classId === user.classId));
  const selected = managesStation() ? stationStudent() : user.studentId ? allowed[0] :
    allowed.find(student => student.id === stationStudent()?.id) || allowed[0];
  const entry = ledger[today()]?.[selected?.id] || {};
  const [title, intro] = titles[user.key];
  $("area").textContent = "PORTAL • " + user.role.toLocaleUpperCase("pt-BR");
  $("journeyTitle").textContent = title;
  $("journeyIntro").textContent = intro;
  $("person").textContent = selected?.name || "Sem estudante vinculado";
  $("enrollment").textContent = selected ? cls(selected.classId) + " · Matrícula " + selected.registration : "";
  $("presenceState").textContent = entry.SALA ? "Presente em sala" : entry.ESCOLA ? "Presente na escola" : "Aguardando chegada";
  for (const [element, stamp] of [["schoolTime", entry.ESCOLA], ["roomTime", entry.SALA]]) {
    $(element).textContent = stamp ? showTime(stamp) : "Aguardando registro";
    $(element).parentElement.classList.toggle("registered", Boolean(stamp));
  }
  if (managesStation()) {
    $("target").replaceChildren(...allowed.filter(student => /^s[1-9]$/.test(student.id)).map(student => new Option(student.name, student.id)));
    $("target").value = selected?.id || "";
  }
  const rows = [];
  for (const date of Object.keys(ledger).sort().reverse()) {
    for (const student of allowed) {
      const item = ledger[date][student.id];
      if (item) rows.push('<tr><td>'+dateBR(date)+'</td><td>'+esc(student.name)+'</td><td>'+showTime(item.ESCOLA)+'</td><td>'+showTime(item.SALA)+'</td></tr>');
    }
  }
  $("passages").innerHTML = rowsOrEmpty(rows, 4, "Nenhuma passagem registrada.");
  if (user.studentId) {
    const calls = [];
    for (const session of db.sessions.slice().sort((a,b) => b.date.localeCompare(a.date))) {
      const record = session.records.find(item => item.studentId === user.studentId);
      if (record) calls.push('<tr><td>'+dateBR(session.date)+'</td><td>'+esc(session.period)+'</td><td>'+(record.present ? "Presente" : "Ausente")+'</td></tr>');
    }
    $("personalRows").innerHTML = rowsOrEmpty(calls, 3, "Nenhuma chamada publicada.");
  }
}

$("target").onchange = event => sendCommand("TARGET", event.target.value);
$("schoolButton").onclick = () => sendCommand("ESCOLA");
$("roomButton").onclick = () => sendCommand("SALA");
$("resetButton").onclick = () => sendCommand("RESET");
window.addEventListener("storage", event => {
  if (!user) return;
  if (event.key === "presencaNfcData") { db = readDB(); marks = {}; render(); }
  if (event.key === notesKey) renderNotes();
});

const notesKey = "classtag.notes.v1";

function updateTraffic() {
  const entries = Object.values(passages()[today()] || {});
  $("gateCount").textContent = entries.filter(item => item.ESCOLA).length;
  $("roomCount").textContent = entries.filter(item => item.SALA).length;
}

function readNotes() {
  try { return JSON.parse(localStorage.getItem(notesKey)) || []; }
  catch { return []; }
}

function renderNotes() {
  const family = user.key === "family";
  $("notesPanel").hidden = user.key === "teacher";
  $("noteForm").hidden = !family;
  $("noteDate").max = today();
  if (!$("noteDate").value) $("noteDate").value = today();
  const notes = readNotes().filter(note => managesStation() || note.student === user.studentId);
  $("notesList").replaceChildren();
  for (const note of notes.reverse()) {
    const card = document.createElement("div");
    card.className = "note";
    const title = document.createElement("strong");
    const student = db.students.find(item => item.id === note.student);
    title.textContent = [student?.name || "Aluno removido", dateBR(note.date), note.status].join(" · ");
    const reason = document.createElement("p");
    reason.textContent = note.reason;
    card.append(title, reason);
    if (managesStation() && note.status === "Enviada") {
      const review = document.createElement("button");
      review.className = "secondary";
      review.textContent = "Registrar ciência";
      review.onclick = () => {
        if (!managesStation()) return;
        const updated = readNotes().map(item => item.id === note.id ? {...item, status:"Ciente"} : item);
        localStorage.setItem(notesKey, JSON.stringify(updated));
        renderNotes();
      };
      card.append(review);
    }
    $("notesList").append(card);
  }
  if (!notes.length) $("notesList").textContent = "Nenhuma justificativa registrada.";
}

$("noteForm").onsubmit = event => {
  event.preventDefault();
  const reason = $("noteText").value.trim();
  if (user?.key !== "family" || !reason || !$("noteDate").value || $("noteDate").value > today()) return;
  const notes = readNotes();
  notes.push({id: crypto.randomUUID(), student: user.studentId, date: $("noteDate").value, reason, status:"Enviada"});
  localStorage.setItem(notesKey, JSON.stringify(notes));
  $("noteText").value = "";
  renderNotes();
  toast("Justificativa enviada à escola.");
};

restoreSession();
setInterval(() => { if (user && !document.hidden) refreshCloud(); }, 3000);
window.addEventListener("focus", refreshCloud);
