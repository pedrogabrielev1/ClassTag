"use strict";

const ACCOUNTS = [
  { key: "student", role: "Aluno", name: "Ana Clara Souza", studentId: "s1", email: "aluno@classtag.com", pass: "Aluno123", pages: ["journey"] },
  { key: "family", role: "Responsável", name: "Marina Souza", studentId: "s1", email: "pais@classtag.com", pass: "Familia123", pages: ["journey"] },
  { key: "teacher", role: "Professor", name: "Professor(a)", classId: "c1", email: "professor@presenca.com", pass: "Professor123", pages: ["attendance", "journey"] },
  { key: "direction", role: "Direção", name: "Direção escolar", email: "direcao@classtag.com", pass: "Direcao123", pages: ["dashboard", "journey", "reports"] },
  { key: "admin", role: "Administrador", name: "Administrador", email: "admin@presenca.com", pass: "Admin123", pages: ["journey", "dashboard", "attendance", "students", "classes", "reports"] }
].map(account => ({
  ...account,
  home: account.pages[0],
  initials: account.name.split(" ").slice(0, 2).map(word => word[0]).join("").toUpperCase()
}));

for (const account of ACCOUNTS) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "use-account";
  button.dataset.email = account.email;
  button.dataset.password = account.pass;
  button.textContent = account.role;
  document.getElementById("accounts").append(button);
}
