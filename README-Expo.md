# Almox Logística

App mobile **offline-first** para almoxarifes e agenda logística, em português do Brasil.
Feito com Expo (SDK 58) + React Native + TypeScript + SQLite local.

## Fácil para todas as idades

O público são almoxarifes, muitas vezes com mais idade. Por isso o app tem:
- **Tela Início** com 8 botões grandes e coloridos, um por tarefa e com palavras do dia a dia: *Chegou material*, *Retirar material*, *Ler código*, *Procurar material*, *Pedidos de material*, *Agenda de docas*, *Contar estoque* e *Resumo do dia*.
- **Faixa vermelha** na tela Início quando algum material precisa de reposição.
- **Letras e botões maiores** em todo o app (texto comum com 17 px e botões com 54 px de altura).
- **Tutorial passo a passo** (10 páginas) que abre sozinho no primeiro uso e pode ser reaberto em *Como usar o aplicativo*.

## O que o app faz

| Módulo | Funções |
|---|---|
| **Início** | Botões grandes para cada tarefa, aviso de reposição e acesso ao tutorial |
| **Resumo do dia (painel)** | Itens abaixo do mínimo, requisições pendentes, agendamentos do dia, valor em estoque, SKUs ativos, acurácia do último inventário, pontualidade nas docas (30 dias), movimentações do dia, gráfico de saídas em 7 dias, ocupação das docas |
| **Materiais** | Cadastro com SKU, descrição, categoria, unidade, código de barras/QR, **endereço rua‑prateleira‑posição**, estoque mínimo/máximo e custo. Busca, filtro por categoria e por "abaixo do mínimo" |
| **Movimentações** | Entrada, saída, transferência entre endereços e ajuste de inventário. Saldo **por endereço**, bloqueio de saída sem saldo e histórico imutável (quem, quando, documento, motivo, saldo após) |
| **Leitura de código** | Câmera lê EAN‑13/8, Code128/39, UPC, ITF‑14, QR e DataMatrix. Abre o material ou oferece cadastro com o código preenchido. Também preenche formulários (movimentação, requisição, inventário). Tem lanterna e digitação manual |
| **Requisições** | Solicitante, setor, prioridade e itens → aprovar/rejeitar → **atender** (baixa automática do endereço padrão e depois dos demais; atendimento parcial quando falta saldo) |
| **Alertas** | Itens zerados e abaixo do mínimo, com sugestão de reposição até o máximo. Aviso logo após uma saída que deixa o item abaixo do mínimo |
| **Inventário** | Contagem cíclica por rua ou categoria, **contagem cega** (o esperado só aparece depois de digitar), leitura por código e ajuste automático das divergências |
| **Agenda logística** | Recebimentos e expedições por **doca**, com horário de funcionamento e **janelas de horário**. Visão semanal e mensal. Bloqueia conflito de doca e doca exclusiva. Fluxo Agendado → Na portaria → Em doca → Concluído / Não compareceu, com hora de chegada para medir pontualidade |
| **Mais** | Endereços, docas, nome do operador e restauração dos dados de exemplo |

## Como abrir no celular (Expo Go)

1. Instale o **Expo Go** no celular (Play Store / App Store). Ele precisa ser a versão compatível com o **SDK 58**, que é a atual da loja.
2. No PC, dentro desta pasta:
   ```powershell
   npm install
   ```
   ```powershell
   npx expo start
   ```
3. Celular e PC na **mesma rede Wi‑Fi**. No Android, abra o Expo Go e escaneie o QR do terminal. No iPhone, use a câmera.
   - Se a rede bloquear a conexão (Wi‑Fi corporativo), use `npx expo start --tunnel`.
4. Na primeira abertura o app cria o banco e carrega os **dados de exemplo**. Para recomeçar: **Mais › Restaurar dados de exemplo**.

Para testar a leitura, aponte a câmera para um EAN do seed (ex.: `7891000100011`, Luva de vaqueta) gerado em qualquer gerador de código de barras, ou digite um SKU (`EPI-001`) no campo do leitor.

### Demonstração no navegador (opcional)
```powershell
npm run web:demo
```
Abre em http://localhost:8090. Use só para demonstrar: a câmera e o armazenamento definitivo são do app no celular.

## Comandos de desenvolvimento

```powershell
npm run typecheck
```
```powershell
npm run test:db
```
`test:db` roda as regras de negócio e o seed num SQLite em memória (Node 22+): saldos, transferência, saída sem saldo, requisição de ponta a ponta, conflito de doca, doca exclusiva, inventário com divergência e SKU duplicado.

## Decisões

- **Expo + React Native + TypeScript**: um código para Android e iOS, roda no Expo Go sem compilar nada, e o usuário já tem Node no Windows. `expo-camera` já traz leitura de código de barras/QR (o antigo `expo-barcode-scanner` foi descontinuado).
- **SQLite local (`expo-sqlite`) com API síncrona**: consultas instantâneas, transações reais e funcionamento 100% offline. Melhor que AsyncStorage para saldos, histórico e relatórios.
- **Pronto para sincronizar**: todos os IDs são UUID gerados no aparelho, os registros têm `created_at`/`updated_at` e cada gravação entra na tabela `sync_outbox` (padrão *outbox*). Um backend futuro só precisa consumir essa fila e devolver alterações. O painel mostra quantas estão pendentes.
- **Saldo por endereço** (`stock_balances`) em vez de um campo de quantidade no material: um item pode estar em vários endereços, e a transferência entre endereços fica correta. O total é sempre a soma.
- **Livro razão de movimentações**: nada é editado ou apagado. Ajustes de inventário viram movimentos `AJUSTE` com a diferença.
- **Agenda por janelas de capacidade da doca**: cada doca tem horário e tamanho de janela, o app só oferece horários livres e valida sobreposição. Isso segue a recomendação de basear o agendamento na capacidade real e em regras claras.
- **Navegação**: React Navigation (abas + pilha). É simples e funciona no Expo Go.

## Materiais de venda e treinamento

| Arquivo | O que é |
|---|---|
| `marketing/video/almox-venda-narrado-1080x1920.mp4` | Vídeo de venda vertical (43 s) narrado com a voz neural **Thalita** (Microsoft) e trilha original de fundo |
| `marketing/video/almox-venda-1080x1920.mp4` | O mesmo vídeo, sem narração |
| `docs/treinamento/slides.pdf` | Slides de treinamento para vendedores (14 páginas): o que é, problema do cliente, roteiro de demonstração, perguntas frequentes e fala de 30 s |
| `docs/RECRIAR-COM-IA.md` | Especificação completa para recriar este app com qualquer IA de programação |

Para refazer os materiais (dentro de `marketing/video`, depois de `npm install`):
```powershell
node capture-shots.mjs
```
captura as telas do app (precisa do `npm run web:demo` rodando);
```powershell
node render.mjs
```
renderiza o vídeo a partir de `index.html`;
```powershell
python trilha.py
```
compõe a trilha de fundo original (sem direitos de terceiros);
```powershell
.
arrar-thalita.ps1
```
gera a narração com a voz Thalita a partir de `narracao.json` e junta voz + trilha ao vídeo. Precisa de internet e, uma vez, `python -m pip install --user edge-tts numpy`. Sem internet, `.
arrar.ps1` usa a voz local do Windows, que soa mais robótica;
```powershell
node exportar-slides.mjs --previas
```
gera o PDF dos slides a partir de `docs/treinamento/slides.html`.

## Estrutura

```
App.tsx                      navegação e inicialização do banco
src/db/database.ts           abertura, migração (schema), outbox, configurações
src/db/types.ts              modelo de dados
src/db/repo.ts               regras de negócio (saldos, requisições, agenda, inventário, indicadores)
src/db/seed.ts               dados de exemplo (24 materiais, 36 endereços, 3 docas, agenda de ±7 dias…)
src/screens/                 telas (HomeScreen = Início fácil, TutorialScreen = guia)
src/components/              UI (cartões, botões, seletor com busca)
scripts/test-db.ts           testes das regras de negócio
```

## Pesquisa: fontes e o que foi aproveitado

- Cadastro e endereçamento de almoxarifado (código, descrição, unidade, categoria, localização e estoque mínimo; endereço por corredor/estante/nível/posição; alertas de mínimo): [toexceed – Sistema de almoxarifado](https://toexceed.com.br/blog/?p=14307), [Bling – O que é almoxarifado](https://blog.bling.com.br/almoxarifado/), [Tray – Controle de almoxarifado](https://tray.com.br/escola/controle-de-almoxarifado/).
- Recursos de WMS (vários endereços por produto, vários produtos por endereço, histórico de posições, mínimo e máximo de ressuprimento): [Senior – Recursos do WMS](https://www.senior.com.br/?p=72826), [Senior – Descrição dos processos WMS](https://documentacao.senior.com.br/gestaodearmazenagemwms/8.12/manuais-wms/manuais-operacionais/descricao-processos-wms.html), [Base – Controle de estoque por localização](https://base.com/pt-BR/blog/controle-estoque-por-localizacao-wms-base).
- Transações governadas com motivo e usuário, contagem cíclica rastreável por endereço e histórico: [Umbrex – WMS Capabilities and Modules](https://umbrex.com/resources/warehouse-management-system-playbook/wms-capabilities-and-modules/), [SAP – O que é um WMS](https://www.sap.com/resources/what-is-a-warehouse-management-system-wms).
- Agendamento de docas (capacidade real, regras claras, KPIs, mão de obra conforme a agenda): [SAP – Dock appointment scheduling](https://www.sap.com/blogs/why-dock-appointment-scheduling-and-freight-collaboration-matter-for-warehouse-execution), [Opendock – Best practices](https://blog.opendock.com/dock-scheduling-best-practices), [C3 Solutions – 6 best practices](https://www.c3solutions.com/wp-content/uploads/2023/10/6-best-practices-improve-dock-delivery-schedules_c3-solutions.pdf), [DataDocks – Appointment management](https://datadocks.com/posts/appointment-management-for-distribution-centers).
- Apps de mercado usados como referência (mobile-first, leitura de código, alerta de estoque baixo, trabalho offline, vários locais): [Sortly vs inFlow](https://www.sortly.com/sortly-vs-inflow/), [inFlow vs Sortly](https://www.inflowinventory.com/inflow-vs/sortly), [SafetyCulture – Inventory apps](https://safetyculture.com/apps/inventory-management).
- Leitura de código no Expo: [docs Expo Camera](https://docs.expo.dev/versions/latest/sdk/camera/).

## Próximos passos sugeridos

- Backend de sincronização (consumir `sync_outbox`) e login por usuário/perfil (almoxarife, aprovador).
- Impressão de etiquetas de endereço/material com QR.
- Lote/validade e FIFO/FEFO, se o almoxarifado tiver itens perecíveis.
- Build de loja (`eas build`) para distribuir sem o Expo Go.
