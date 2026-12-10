# Prompt para recriar o Almox Logística com qualquer IA de programação

> Como usar: copie **tudo abaixo da linha** e cole numa IA que programa (Claude Code, Cursor, Copilot, ChatGPT, Gemini…).
> Se a IA não aguentar tudo de uma vez, peça por etapas: "faça a Etapa 1", depois "faça a Etapa 2" e assim por diante.
> Para mudar o produto, edite as seções 2 (público), 6 (telas) e 9 (dados de exemplo) antes de colar.

---

## 1. Missão

Crie do zero um **aplicativo mobile de almoxarifado e agenda logística**, chamado **Almox Logística**, todo em **português do Brasil**. Ele deve funcionar **100% offline**, com banco local, e ficar pronto para uma sincronização futura com servidor. Entregue o projeto rodando, com dados de exemplo e instruções para abrir no celular.

## 2. Público e regra de ouro de usabilidade

Os usuários são **almoxarifes, muitas vezes com mais idade e pouca familiaridade com celular**. Toda decisão de interface segue isto:

- **Letras grandes**: texto comum com no mínimo 17 px, títulos com 27 px ou mais e nada abaixo de 13 px.
- **Botões grandes**: no mínimo 54 px de altura, com bom espaço entre eles.
- **Palavras do dia a dia**: "Chegou material" em vez de "Entrada", "Retirar material" em vez de "Saída", "Pedidos de material" em vez de "Requisições", "Contar estoque" em vez de "Inventário".
- **Uma tarefa por botão**, com ícone grande e cor fixa: entrada verde, saída vermelha, leitura de código amarela.
- **Confirmação clara** depois de cada ação ("Entrada de 10 UN registrada").
- **Erros em linguagem simples** ("Saldo insuficiente no endereço, disponível: 3").
- **Tutorial passo a passo** que abre sozinho no primeiro uso e pode ser reaberto pela tela Início.
- Alto contraste e área de toque grande. Nunca depender só de cor: sempre ícone e texto juntos.

## 3. Stack obrigatória

- **Expo** (SDK mais recente) + **React Native** + **TypeScript** (strict).
- **expo-sqlite** com API síncrona (`openDatabaseSync`, `runSync`, `getAllSync`, `withTransactionSync`).
- **expo-camera** (`CameraView` com `onBarcodeScanned`) para ler EAN‑13/8, Code128/39, UPC, ITF‑14, QR e DataMatrix. Não use o `expo-barcode-scanner`, que foi descontinuado.
- **React Navigation**: abas inferiores + pilha nativa.
- `@expo/vector-icons` (Ionicons) e `expo-haptics`.
- Sempre instale pacotes com `npx expo install` para pegar versões compatíveis com o SDK.
- Tem que rodar no **Expo Go**, sem build nativo.

Opcional, para demonstração no navegador: no web, o expo-sqlite precisa chamar `await openDatabaseAsync()` uma vez antes das chamadas síncronas. O HTML também precisa ser servido com os cabeçalhos `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: require-corp`. Faça um servidor estático pequeno em Node para a pasta `dist` gerada por `expo export -p web`.

## 4. Modelo de dados (SQLite)

Todo `id` é **UUID texto gerado no aparelho**. Datas são texto ISO‑8601. Use `PRAGMA user_version` para migrações.

```sql
locations(id PK, code UNIQUE, street, shelf, position, description)
  -- code = RUA-PRAT-POS, ex.: A-01-03

materials(id PK, sku UNIQUE, name, description, category, unit DEFAULT 'UN', barcode,
          default_location_id -> locations, min_stock DEFAULT 0, max_stock, unit_cost DEFAULT 0,
          created_at, updated_at, deleted DEFAULT 0)

stock_balances(material_id, location_id, quantity, updated_at, PK(material_id, location_id))
  -- saldo POR ENDEREÇO; o saldo total do material é a soma

movements(id PK, material_id, type CHECK IN ('ENTRADA','SAIDA','TRANSFERENCIA','AJUSTE'),
          quantity, from_location_id, to_location_id, balance_after, reason, document,
          user_name, requisition_id, created_at)
  -- livro razão imutável: nunca editar nem apagar

requisitions(id PK, number UNIQUE (começa em 1001), requester, department,
             status IN ('PENDENTE','APROVADA','ATENDIDA','REJEITADA','CANCELADA'),
             priority IN ('BAIXA','NORMAL','ALTA','URGENTE'), notes, needed_by, created_at, updated_at)
requisition_items(id PK, requisition_id ON DELETE CASCADE, material_id, qty_requested, qty_served DEFAULT 0)

docks(id PK, name, type IN ('RECEBIMENTO','EXPEDICAO','MISTA'), open_time 'HH:MM', close_time 'HH:MM',
      slot_minutes DEFAULT 60, active DEFAULT 1)

appointments(id PK, type IN ('RECEBIMENTO','EXPEDICAO'), dock_id, partner, carrier, vehicle_plate,
             driver, document, volumes, start_at, end_at,
             status IN ('AGENDADO','CHEGOU','EM_DOCA','CONCLUIDO','NAO_COMPARECEU','CANCELADO'),
             arrived_at, finished_at, notes, created_at, updated_at)

inventory_counts(id PK, name, status IN ('ABERTO','FINALIZADO'), created_at, finished_at)
inventory_count_items(id PK, count_id ON DELETE CASCADE, material_id, location_id, expected, counted NULL)

sync_outbox(seq AUTOINCREMENT, entity, entity_id, op IN ('UPSERT','DELETE'), created_at, synced_at)
  -- toda gravação insere aqui (padrão outbox), para sincronizar no futuro

settings(key PK, value)  -- user_name, seeded, tutorial_done
```

## 5. Regras de negócio (camada `repo.ts`, sem React)

1. **Entrada**: precisa de endereço de destino e soma no saldo desse endereço.
2. **Saída**: precisa de endereço de origem. Bloqueie se a quantidade for maior que o saldo do endereço.
3. **Transferência**: origem diferente do destino, saldo suficiente na origem. Não muda o total.
4. **Ajuste**: recebe o saldo contado e grava a diferença, positiva ou negativa. Se a diferença for zero, não grava nada.
5. Todo movimento grava `balance_after` (o total do material depois do movimento) e `user_name`. Cada operação roda numa transação.
6. **Material**: SKU único (gravado em maiúsculas), código de barras único entre os ativos e máximo ≥ mínimo. Só pode ser excluído com saldo zero, e a exclusão é lógica.
7. **Busca por código**: procura pelo código de barras **ou** pelo SKU, sem diferenciar maiúsculas.
8. **Requisição**: o fluxo é PENDENTE → APROVADA ou REJEITADA → ATENDIDA (ou CANCELADA). Ao **atender**, gere saídas começando pelo endereço padrão do material e depois pelos endereços de maior saldo. Se faltar saldo, o atendimento é **parcial** e a requisição continua APROVADA.
9. **Agenda**: o horário final tem que ser depois do inicial. Uma doca RECEBIMENTO ou EXPEDICAO só aceita o próprio tipo; a MISTA aceita os dois. **Bloqueie sobreposição** na mesma doca com AGENDADO, CHEGOU, EM_DOCA e CONCLUIDO. As janelas de horário são geradas por doca e por dia (abertura até fechamento, em blocos de `slot_minutes`), marcando cada uma como livre, ocupada ou passada.
10. **Status do agendamento**: CHEGOU e EM_DOCA gravam `arrived_at` (só na primeira vez). CONCLUIDO grava `finished_at`.
11. **Inventário**: ao abrir, congele o saldo esperado de cada material e endereço (com filtro opcional por rua ou categoria). A contagem é **cega**: o esperado só aparece depois de digitar. Só finalize com todos os itens contados; as divergências viram movimentos AJUSTE.
12. **Indicadores do painel**: itens com saldo ≤ mínimo, itens zerados, valor em estoque (saldo × custo), SKUs ativos, movimentos do dia por tipo, requisições pendentes e aprovadas, agendamentos de hoje, ocupação de cada doca hoje (minutos agendados ÷ minutos abertos), acurácia do último inventário (% de itens sem divergência), pontualidade nas docas (% chegou até 15 min após o horário, nos últimos 30 dias) e saídas dos últimos 7 dias.

## 6. Telas

Abas inferiores, com rótulos legíveis e uma barra alta (~68 px): **Início · Materiais · [Ler código] · Agenda · Mais**. O botão central é amarelo, redondo e elevado, e abre o leitor.

1. **Início (modo fácil)**: "Olá, {nome}!" e a data. Se houver itens abaixo do mínimo, uma **faixa vermelha** "N itens precisam de reposição — toque para ver". Abaixo, uma **grade 2×4 de botões grandes** (ícone de 44 px, rótulo de 21 px em negrito e uma dica curta): Chegou material (verde), Retirar material (vermelho), Ler código (amarelo), Procurar material, Pedidos de material (com contador de pendentes), Agenda de docas (com contador do dia), Contar estoque e Resumo do dia. No rodapé, o botão "Como usar o aplicativo".
2. **Tutorial**: tela cheia com 10 páginas e uma barra de progresso "Passo X de 10". Cada página tem um ícone grande num círculo colorido, um título de 30 px, um texto de 21 px e passos numerados. Botões "Voltar", "Próximo" e "Começar a usar", e "Pular" no topo. Grava `tutorial_done`. Assuntos: boas-vindas, tela Início, chegou material, retirar material, ler código (permissão, quadro amarelo, lanterna, digitar), pedidos, contar estoque, agenda de docas, avisos de estoque baixo e "Pronto!".
3. **Resumo do dia (painel)**: os indicadores em cartões de 2 colunas, um gráfico de barras das saídas em 7 dias, a ocupação das docas, os próximos agendamentos e os alertas.
4. **Materiais**: busca por nome, SKU ou código; filtros por categoria e "abaixo do mínimo". Cada cartão mostra nome, SKU, endereço, categoria, saldo (vermelho se ≤ mínimo) e uma barrinha de nível. Botão "+" para cadastrar.
5. **Detalhe do material**: saldo, mínimo, máximo e custo; um selo "ABAIXO DO MÍNIMO" ou "SEM ESTOQUE"; a sugestão de reposição (máximo − saldo); botões Entrada, Saída e Transferir; o saldo por endereço; o histórico (tipo, quantidade, data, origem → destino, saldo após, documento, motivo e usuário); e excluir.
6. **Cadastro de material**: SKU, descrição, código de barras (com botão "Ler código pela câmera"), categoria, unidade (UN, PC, PR, CX, KG, M, L, RL, BR, GL, RM, PCT), endereço (seletor com busca), mínimo, máximo, custo e observações.
7. **Movimentação**: tipo (Entrada, Saída ou Transferência), material (seletor com busca e botão de leitura), um cartão com o saldo atual, origem e destino sugeridos automaticamente, quantidade, documento e motivo. Depois de salvar, um alerta com "Nova" ou "Concluir", e um aviso se o item ficou abaixo do mínimo.
8. **Leitor**: câmera com moldura amarela, lanterna e campo para digitar o código. No modo "consulta", abre o material ou oferece o cadastro com o código preenchido. No modo "selecionar", devolve o código para o formulário que abriu o leitor.
9. **Pedidos de material**: lista com filtro por status, número REQ‑xxxx, status, prioridade e quantidade de itens. **Formulário** com solicitante, setor, prioridade e itens (busca ou leitura, quantidade). **Detalhe** com os itens (pedido, atendido e disponível, e um ícone de falta) e os botões Aprovar, Rejeitar, Atender e Cancelar.
10. **Agenda**: cabeçalho com mês, uma faixa da semana com pontinhos por dia e alternância para a grade do mês (↓ recebimentos e ↑ expedições por dia). Filtro Todos / Receb. / Exped. A lista do dia vem agrupada por doca, com cartões coloridos por tipo (horário, parceiro, transportadora, placa, documento e status). Botão flutuante "Agendar".
11. **Agendamento**: tipo, doca (só as compatíveis), dia (14 dias em lista horizontal), **grade de janelas** (livre, ocupado em vermelho, passou em cinza), duração (1 a 4 janelas), validação ao vivo "✓ disponível" ou "✗ conflito", fornecedor ou cliente, transportadora, placa, volumes, motorista, NF ou pedido e observações.
12. **Detalhe do agendamento**: dados do caminhão, chegada com atraso em minutos e um botão para o próximo passo do fluxo (Registrar chegada → Encostou na doca → Concluir). Também Não compareceu, Cancelar e Reagendar. Num recebimento concluído, mostre um atalho "Lançar entrada dos materiais".
13. **Contar estoque**: um formulário para abrir a contagem (nome, rua, categoria) e a lista de contagens com progresso e acurácia. Na **tela da contagem**: progresso, aviso de contagem cega, leitura de código que destaca o item, campo de quantidade por item, diferença em vermelho, filtros (todos, pendentes e divergentes) e "Finalizar e ajustar estoque".
14. **Mais**: Como usar o aplicativo, Resumo do dia, Pedidos, Contar estoque, Alertas, Histórico geral, Transferência, Endereços (cadastro de rua, prateleira e posição), Docas (cadastro com tipo, horários e tamanho da janela, ativar e desativar), nome do operador, contador de alterações na fila de sincronização e "Restaurar dados de exemplo" com confirmação.

Paleta: petróleo `#0E5E6F` (principal), `#0A4552` (escuro), amarelo de sinalização `#F2A900`, fundo `#F3F4F1`, texto `#16202A`, cinza `#5E6B76`, vermelho `#C0392B`, verde `#2E7D4F` e azul `#2F5DA8`. Cabeçalhos em petróleo com texto branco e cartões brancos com borda suave.

## 7. Estrutura de pastas

```
App.tsx                         abre o banco (async), migra, faz o seed, navegação, abre o tutorial no 1º uso
src/db/database.ts              openDb(), db (proxy), migrate(), uuid(), track() (outbox), settings
src/db/types.ts                 tipos do modelo
src/db/repo.ts                  TODAS as regras de negócio + indicadores (sem React)
src/db/seed.ts                  dados de exemplo determinísticos
src/screens/*.tsx               telas
src/components/ui.tsx          Screen, Card, Button, Field, Chips, Badge, Stat, ListItem, Section, Bar
src/components/Picker.tsx      seletor com busca em modal + botão de leitura
src/utils/                      format.ts (datas, R$, quantidade pt-BR), labels.ts, hooks.ts (useFocusData, attempt), scanBus.ts
scripts/test-db.ts              testes das regras num SQLite em memória
```

## 8. Testes obrigatórios

Crie `npm run test:db`: use esbuild para empacotar `scripts/test-db.ts` trocando `expo-sqlite` por um *shim* em `node:sqlite` (Node 22+). O teste deve provar:

- o seed cria 24 SKUs, alertas de estoque baixo e pelo menos 6 agendamentos hoje;
- a busca por EAN funciona;
- a entrada soma no saldo; a transferência não muda o total e cria saldo no destino;
- a saída maior que o saldo lança erro;
- a requisição criada → aprovada → atendida baixa o estoque e termina como ATENDIDA;
- a sobreposição na mesma doca lança "Conflito"; o tipo errado numa doca exclusiva lança "exclusiva";
- o inventário com 1 divergência gera 1 ajuste e corrige o saldo;
- o SKU duplicado (com outra caixa de letras) lança erro.

Também rode `npx tsc --noEmit` sem erros e `npx expo export --platform android` compilando.

## 9. Dados de exemplo (seed)

Gere com um gerador determinístico (LCG com semente 42):

- **Endereços**: ruas A–D × prateleiras 1–3 × posições 1–3 (36 endereços).
- **24 materiais** em EPI, Elétrico, Hidráulico, Fixação, Mecânico, Lubrificante, Embalagem, Limpeza e Escritório, com EAN fictício `789100…`, mínimo, máximo e custo. Cada categoria fica numa rua.
- Entrada inicial há 20 dias, depois 14 dias de movimentos aleatórios (70% saídas, 20% entradas, 10% transferências), e **5 itens forçados abaixo do mínimo**.
- **3 docas**: Doca 01 (recebimento, 07:00–17:00, janelas de 60 min), Doca 02 (mista, 07:00–18:00, 60 min) e Doca 03 (expedição, 08:00–18:00, 30 min).
- **Agenda** de 7 dias para trás e 7 para frente, sem domingos, com fornecedores, clientes, transportadoras, placas e motoristas fictícios. Os agendamentos passados recebem status e horários de chegada (alguns atrasados e alguns "não compareceu").
- **Requisições** em todos os status: urgente pendente, normal pendente, aprovada, atendida e rejeitada.
- **Inventário**: um finalizado (rua A, com 2 divergências) e um aberto (rua C).
- Limpe a `sync_outbox` no fim do seed e grave `seeded=1`.

## 10. Entregáveis

1. O projeto rodando com `npx expo start` e as instruções para abrir no **Expo Go** (mesma Wi‑Fi ou `--tunnel`).
2. Um README em português com as funções, a estrutura, as decisões e os comandos.
3. Testes passando.
4. *(Opcional)* Um vídeo de venda vertical 1080×1920 feito em HTML com `window.seek(t)`, renderizado quadro a quadro com Chrome headless (puppeteer-core) + ffmpeg, narrado com a voz neural **pt-BR-ThalitaMultilingualNeural** (Microsoft, via `edge-tts`) a partir de um `narracao.json` com início, fim e texto de cada fala; a fala acelera no máximo +15% para caber na cena. Trilha de fundo **original** composta em Python/numpy (pad, arpejo, baixo e percussão leve, C–G–Am–F a 104 BPM), mixada com *ducking* (`sidechaincompress`) uns 10–14 dB abaixo da voz e `loudnorm` em −16 LUFS. Não use MusicGen: os pesos dele têm licença não comercial.
5. *(Opcional)* Slides de treinamento para vendedores em HTML 1920×1080 exportados para PDF com puppeteer: o que é, o problema do cliente, facilidade de uso, tutorial, um roteiro de demonstração de 5 minutos, perguntas frequentes, fala de 30 segundos e preço.

## 11. Etapas sugeridas (se a IA precisar ir por partes)

1. Criar o projeto Expo TypeScript, instalar as dependências e configurar o `app.json` (nome, permissão de câmera em pt‑BR, plugins `expo-sqlite` e `expo-camera`).
2. Banco: `database.ts`, `types.ts`, `repo.ts` e `seed.ts`, mais o `test-db` passando.
3. Componentes de UI e navegação (abas + pilha).
4. Telas Início, Tutorial, Materiais, Detalhe, Cadastro, Movimentação e Leitor.
5. Pedidos, Contar estoque, Alertas e Histórico.
6. Agenda, Agendamento, Detalhe do agendamento, Docas e Endereços.
7. Resumo do dia (painel) e Mais.
8. Revisão de acessibilidade (tamanhos, contraste e textos simples), typecheck, export e README.
