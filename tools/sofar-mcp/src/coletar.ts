#!/usr/bin/env node
/**
 * Coletor para agendar (cron / Agendador de Tarefas) a cada 15–30 min durante o dia.
 * Lê o inversor e grava a geração do dia no histórico local.
 * À noite o inversor desliga e o logger não responde — isso não é erro.
 */

import { criarHistorico, lerConfig } from "./config.js";
import { comLogger } from "./conexao.js";
import { lerSofar } from "./sofar.js";

try {
	const perfil = lerConfig().perfil;
	const r = await comLogger((c) => lerSofar(c, perfil));
	const leitura = r.resultado;
	if (r.redescoberto) console.log(`Logger encontrado em novo IP: ${r.host}`);
	const dia = criarHistorico().registrar(leitura.geracaoHojeKwh, leitura.geracaoTotalKwh);
	console.log(
		`${leitura.lidoEm} ${leitura.estado} ${leitura.potenciaAtivaW ?? "?"} W · hoje ${dia.geracaoKwh} kWh · total ${leitura.geracaoTotalKwh} kWh`
	);
} catch (e) {
	console.error(`Sem leitura: ${e instanceof Error ? e.message : e}`);
	process.exitCode = 1;
}
