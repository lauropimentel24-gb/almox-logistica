# Almox Logística | Revisão para piloto
12 de dezembro de 2026 · Soldin Tech · Versão de avaliação

## Decisão de produto

Recomendo demonstração com dados fictícios. Para o primeiro piloto, escolher uma rua, um aparelho e um responsável por turno, mantendo a conferência em paralelo com o controle atual. A nota de 7/10 para o MVP é um julgamento de prontidão funcional. O aplicativo já cobre boa parte das tarefas diárias, mas ainda não deve ser a única fonte de saldo.

A tela inicial organiza oito tarefas com verbos familiares. Preservar esse desenho. O diferencial é encontrar o material, conhecer a posição e executar a operação no mesmo aparelho. A agenda ajuda quem também controla o recebimento. Hoje, concluir uma doca não confirma os materiais recebidos.

## O que foi verificado e alterado

| Caso no original | Tratamento na revisão |
|---|---|
| Saldo 10, físico 9, entrada posterior de 5. O fechamento gerou ajuste de −6 e terminou em 9. | A movimentação invalida a contagem do par material e endereço. O saldo fica em 15 até recontar. Se o físico for 14, o ajuste será −1. |
| Repetir o fechamento após outra entrada reaplicava o saldo antigo pela função de banco. | Fechamento transacional único e bloqueio de edição de linhas finalizadas. |
| Material zerado excluído com inventário aberto recebeu 7 unidades invisíveis na consulta. | Bloqueio de exclusão com inventário ou pedido aberto e de movimento em item inativo. |
| Mudar UN para KG alterava a interpretação do histórico. Custo negativo reduzia o valor total. | Unidade bloqueada após movimentação e validação de custos e limites. |
| Código de barras de um item podia coincidir com SKU de outro. O leitor de inventário escolhia a primeira posição pendente. | Novas colisões cruzadas são recusadas. Para múltiplas posições pendentes, o operador deve conferir a linha manualmente. |
| Gráfico somava pares, peças e rolos. | Conta lançamentos de saída. Uma requisição em dois endereços gera dois lançamentos. A ocupação da agenda foi identificada como tempo agendado. |

As proteções atuam sobre novas operações. Não corrigem saldos ou duplicidades preexistentes. O inventário passa a usar o saldo atualizado da posição movimentada. A contagem anterior daquela linha é descartada. Se a operação exigir preservação de todas as tentativas, implementar histórico de recontagens antes do piloto. Posições inteiramente novas após a abertura exigem outra rodada. Não houve migração de esquema.

## Ordem de finalização e critérios de aceite

### P0 · Antes de usar dados reais

- [ ] Separar demonstração de operação. App.tsx carrega exemplos na primeira abertura. Mais permite apagar a base e recriar exemplos após confirmação. Oferecer início vazio e isolar a restauração de exemplos em outra base.
- [ ] Criar backup e restauração verificáveis. Restaurar em instalação limpa e comparar saldos por posição, histórico, inventários e requisições. A fila sync_outbox não recupera um aparelho perdido.
- [ ] Identificar o operador por credencial individual. Hoje o nome é editável. Separar quem solicita, aprova e ajusta. Registrar autor, data, motivo e documento do estorno sem apagar o lançamento original.
- [ ] Validar quantidades segundo a unidade. Recusar fração de peça indivisível, definir casas para peso e metragem e conferir entradas com vírgula. Testar retirada fracionada até zerar.
- [ ] Conferir a baixa física. Para pedido de 8 com 3 na posição A e 5 na B, mostrar as posições e permitir confirmar 3 e 4. Baixar 7, deixar 1 pendente e identificar quem retirou. Hoje o atendimento consome automaticamente o saldo disponível, priorizando o endereço padrão.
- [ ] Testar em aparelho real, sem internet, com câmera, permissão negada, fechamento forçado, reinício e leitura de etiquetas reais. Conferir estoque físico e histórico no fim do turno.

### P1 · Fechar o fluxo operacional

- [ ] Ligar agendamento, NF, fornecedor e conferência por item. Se chegaram 98 de 100 e 3 estão avariadas, registrar 95 disponíveis, 3 segregadas e 2 faltantes. Impedir lançamento duplicado da mesma conferência. Incluir devolução vinculada à origem.
- [ ] Permitir ler primeiro o endereço e depois o produto. Exigir recontagem independente para divergências acima da tolerância definida pela operação. Registrar itens encontrados fora da lista.
- [ ] Separar físico, reservado e disponível. Com 10 físicos e 7 reservados, alertar sobre um novo pedido de 5. A aprovação atual não reserva saldo. Diferenciar atendimento parcial de pedido sem nenhuma entrega.
- [ ] Validar horários reais de doca, doca ativa e duração no banco. Separar janela prevista, chegada, início da descarga e liberação. Medir espera e duração real separadamente.
- [ ] Antes de compartilhar saldo entre aparelhos, implementar servidor com prevenção de duplicidade e tratamento de conflitos. Simular dois operadores retirando as últimas unidades offline. Definir previamente quem pode confirmar a baixa.

### P2 · Decidir com o piloto

- [ ] Reposição por consumo médio diário × prazo de fornecimento + estoque de segurança. Hoje a sugestão completa até o máximo. Considerar compras em aberto e reservas. Priorizar inventário por valor anual consumido (ABC) e criticidade de parada.
- [ ] Se houver vencimento, antecipar lote, validade e FEFO para P0. Para itens comuns, FIFO exige rastrear as entradas remanescentes. A preferência por endereço não garante rotação.
- [ ] Medir tempo de consulta com a quantidade real de SKUs. HomeScreen carrega o painel completo e InventoryScreens renderiza todas as linhas. Avaliar consultas resumidas, índice por material e endereço nas contagens e listas virtualizadas.
- [ ] Identificar o escopo da acurácia no painel. Ela representa linhas corretas sobre linhas contadas no último inventário, que pode ser de apenas uma rua. Exibir também data, abrangência e diferença em reais. O valor atual usa custo cadastrado.

## Roteiro comercial e verificação

Demonstrar a busca por SKU, uma transferência, atendimento parcial, reposição e recontagem. Oferecer inicialmente implantação assistida com cadastro de endereços, importação a desenvolver, treinamento e suporte definidos. Medir tempo de separação, divergências por posição e pedidos atendidos integralmente antes e depois. Condicionar a expansão a saldos conciliados, recuperação testada e ausência de baixas sem autor. Não prometer sincronização ou economia sem validação.

Testes executados em SQLite em memória com o adaptador Node do projeto, verificação TypeScript, ESLint, exportação web e navegação Chromium 390 × 844 pelo tutorial, consulta EPI-001 e detalhe. Não houve ensaio nativo, teste de carga, auditoria de segurança completa ou validação em campo. O ZIP contém código-fonte, documentação e material original de divulgação. Os materiais antigos não foram atualizados para a revisão.

Para reproduzir no diretório do projeto com Node 24, usar npm ci, npm run test:db, npm run typecheck, npx expo lint e npm run web:demo. A revisão inclui configuração do ESLint e ajustes nas dependências dos hooks. As regras principais estão em src/db/repo.ts e os cenários em scripts/test-db.ts.
