# sofar-mcp

Servidor MCP que lê o inversor **Sofar** direto pela rede local, sem nuvem (Solarman, SolarZ ou integrador).

O stick Wi-Fi da Sofar é um logger **Solarman**: ele aceita conexões TCP na porta **8899** e repassa comandos Modbus para o inversor (protocolo "Solarman V5"). O único "login" é o **número de série do logger** (etiqueta `SN:` no stick). A senha `PWD` da etiqueta é a do Wi-Fi de configuração do stick e **não** é usada aqui.

> Testado com um simulador de logger. O mapa de registradores do perfil `g3` (KTLM-G3/KTLX-G3) segue as definições públicas da comunidade e ainda precisa ser conferido no inversor real. Use `ler_registradores` se algum valor vier estranho.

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
| `SOFAR_HOST` | — | IP do logger na rede local |
| `SOFAR_LOGGER_SN` | — | número de série do logger (etiqueta `SN:`) |
| `SOFAR_PORT` | `8899` | porta TCP do logger |
| `SOFAR_SLAVE` | `1` | endereço Modbus do inversor |
| `SOFAR_PERFIL` | `g3` | `g3` (KTLM-G3, KTLX-G3, HYD-G3) ou `legacy` (KTL-X antigo) |
| `SOFAR_DADOS` | `~/.sofar-mcp/historico.json` | histórico diário local |

Não versione o SN nem o IP: deixe-os só na configuração local.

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
