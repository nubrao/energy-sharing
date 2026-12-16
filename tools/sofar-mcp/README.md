# sofar-mcp

Servidor MCP que lê o inversor **Sofar** direto pela rede local, sem nuvem (Solarman, SolarZ ou integrador).

O stick Wi-Fi da Sofar é um logger **Solarman**: ele aceita conexões TCP na porta **8899** e repassa comandos Modbus para o inversor (protocolo "Solarman V5"). O único "login" é o **número de série do logger** (etiqueta `SN:` no stick). A senha `PWD` da etiqueta é a do Wi-Fi de configuração do stick e **não** é usada aqui.

> O mapa do perfil `g3` foi conferido em um KTLM-G3 real (tabela abaixo). Outros modelos podem variar: use `ler_registradores` se algum valor vier estranho. O perfil `legacy` só foi testado com simulador.

### Mapa de registradores conferido (perfil `g3`)

Leitura Modbus 0x03 (holding). Valores sem sinal, salvo indicação.

| Registrador | Conteúdo | Escala |
|---|---|---|
| `0x0404` | estado (2 = gerando) | — |
| `0x0484` | frequência da rede | ×0,01 Hz |
| `0x0485` | potência ativa total (com sinal) | ×10 W |
| `0x0584`–`0x0586` | PV1: tensão, corrente, potência | ×0,1 V · ×0,01 A · ×10 W |
| `0x0587`–`0x0589` | PV2: tensão, corrente, potência | idem |
| `0x0684`–`0x0685` | geração de hoje (u32, palavra alta primeiro) | ×0,01 kWh |
| `0x0686`–`0x0687` | geração total (u32) | ×0,1 kWh |
| `0x069E`–`0x069F` | cópia da geração total | ×0,1 kWh |

- **Não há histórico diário no inversor**: só "hoje" (zera de madrugada) e o total acumulado. Por isso a coleta periódica (abaixo) é o que monta o histórico local.
- Sem medidor de energia ligado ao inversor, os blocos de consumo e exportação (`0x0688`–`0x069C`) ficam zerados.
- O app do fabricante/integrador mostra dias passados porque o logger também envia leituras para a nuvem Solarman, que guarda o histórico. Este MCP não depende dela.
- Sem coleta diária, dá para obter a geração exata de um ciclo pela **diferença do contador total** lido no dia de cada leitura da distribuidora.

## Instalação (no computador da casa, na mesma rede do inversor)

```bash
cd tools/sofar-mcp
npm install
npm run build
npm run descobrir            # broadcast UDP; acrescente "-- --tcp" para varrer a porta 8899
```

Anote o IP do logger. Dica: reserve esse IP no roteador (DHCP fixo) para ele não mudar.

## Variáveis de ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `SOFAR_HOST` | — | IP inicial do logger. Opcional: se não responder, o logger é procurado na rede pelo número de série |
| `SOFAR_LOGGER_SN` | — | número de série do logger (etiqueta `SN:`) |
| `SOFAR_PORT` | `8899` | porta TCP do logger |
| `SOFAR_SLAVE` | `1` | endereço Modbus do inversor |
| `SOFAR_PERFIL` | `g3` | `g3` (KTLM-G3, KTLX-G3, HYD-G3) ou `legacy` (KTL-X antigo) |
| `SOFAR_DADOS` | `~/.sofar-mcp/historico.json` | histórico diário local |

Não versione o SN nem o IP: deixe-os só na configuração local.

### Troca de IP (DHCP)

Se o roteador der outro IP ao logger, as leituras continuam funcionando: quando o IP não responde, o MCP faz o broadcast de descoberta, acha o logger com o **mesmo número de série** e repete a leitura no IP novo. O último IP que funcionou fica em `logger.json`, na mesma pasta do histórico, e é o primeiro a ser tentado na próxima leitura. `ler_status` informa o IP usado em `logger.ip` (`redescoberto: true` quando veio da busca).

A busca não roda quando o logger responde com erro Modbus (o logger certo foi achado). À noite, com o inversor desligado, nada é encontrado e o erro diz isso. Ainda assim, uma reserva de IP no roteador (DHCP fixo pelo MAC do logger) evita a busca a cada troca.

## Usar com o Claude Code / Claude Desktop

```bash
claude mcp add sofar -e SOFAR_HOST=192.168.0.50 -e SOFAR_LOGGER_SN=<SN do stick> -- node /caminho/para/tools/sofar-mcp/dist/server.js
```

Ferramentas:

- `descobrir_inversor`: encontra loggers na rede (IP e SN).
- `ler_status`: estado, potência, strings FV, geração de hoje e total. Também grava no histórico.
- `ler_registradores`: leitura bruta de registradores, para diagnóstico.
- `geracao_ciclo`: geração do ciclo da fatura (`leituraAnterior`, `leituraAtual` em dd/mm/aaaa). Soma do dia seguinte à leitura anterior até o dia da leitura atual, com conferência pelo contador total.
- `registrar_dia`: lança manualmente um dia (ex.: valores copiados do app).

## Coleta automática

O inversor só guarda "hoje" e "total". O histórico diário depende de leituras periódicas. À noite ele desliga e o logger não responde, o que é normal.

Linux/macOS (`crontab -e`), a cada 20 min das 6h às 20h:

```
*/20 6-20 * * * SOFAR_HOST=192.168.0.50 SOFAR_LOGGER_SN=<SN> node /caminho/tools/sofar-mcp/dist/coletar.js >> ~/.sofar-mcp/coleta.log 2>&1
```

Windows: Agendador de Tarefas → `node C:\caminho\tools\sofar-mcp\dist\coletar.js`, com as variáveis definidas no sistema.

## Se não responder

- Confira se o computador está na mesma rede do stick (não na rede de visitantes).
- Alguns firmwares só respondem enquanto o inversor está ligado (de dia).
- Se `ler_status` der "exceção Modbus", teste `SOFAR_PERFIL=legacy` ou mapeie com `ler_registradores` (ex.: início `0x0400`, quantidade 40).
