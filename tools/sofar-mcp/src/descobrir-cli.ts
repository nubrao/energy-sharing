#!/usr/bin/env node
/** Uso: npm run descobrir  (ou  npm run descobrir -- --tcp  para varrer a porta 8899) */
import { descobrirTcp, descobrirUdp } from "./descobrir.js";

const udp = await descobrirUdp();
const tcp = process.argv.includes("--tcp") ? await descobrirTcp() : [];
const todos = [...udp, ...tcp.filter((t) => !udp.some((u) => u.ip === t.ip))];
if (todos.length === 0) {
	console.log("Nenhum logger encontrado. Tente com --tcp e confira se está na mesma rede Wi-Fi do inversor.");
} else {
	for (const l of todos) console.log(`${l.ip}${l.serial ? `  SN ${l.serial}` : ""}${l.mac ? `  MAC ${l.mac}` : ""}  (${l.via})`);
}
