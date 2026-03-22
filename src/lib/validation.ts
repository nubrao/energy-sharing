import { z } from "zod";

export const unitSchema = z.object({
	id: z.string().min(1),
	name: z.string().min(1, "Nome é obrigatório"),
	consumoKwh: z.number().min(0, "Consumo deve ser maior ou igual a 0"),
	valorCobrado: z.number().min(0, "Valor cobrado deve ser maior ou igual a 0"),
});

export const calculationInputSchema = z.object({
	energiageradaKwh: z.number().positive("Energia gerada deve ser maior que 0"),
	custoTotalEnergia: z.number().min(0).optional(),
	units: z.array(unitSchema).min(2, "Pelo menos 2 unidades são necessárias"),
});
