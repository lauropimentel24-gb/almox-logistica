# Almox Central | Guia para o piloto

A versão nova é uma aplicação web instalável com servidor Node.js 24 e SQLite por empresa. A pasta central contém o servidor pronto e a interface responsiva. O projeto completo mantém o Expo original como versão independente e compartilha regras de estoque em src/db/repo.ts. A base local do Expo não é importada nem sincronizada com a Central. Os vídeos, o treinamento e a avaliação anteriores descrevem a versão de origem.

## Executar

O arquivo LEIA-ME.txt descreve o início rápido no Windows. Para usar o terminal em outro sistema, a partir da pasta central, execute uma vez o primeiro comando e guarde a senha do admin. O segundo comando inicia o servidor.

    node almox.mjs demo exemplo
    node almox.mjs

Abra http://127.0.0.1:4173 e entre com empresa exemplo. Para criar uma empresa vazia separada, use outro identificador simples, em letras minúsculas e sem espaços.

    node almox.mjs init deposito01

O comando não substitui uma empresa existente. No terminal, o padrão é central/dados, relativo ao diretório de trabalho. Para localizar a base do iniciador Windows no PowerShell, defina antes dos comandos:

    $env:ALMOX_DIR = "$env:LOCALAPPDATA\Soldin\Almox-Demo"

Para criar um administrador de recuperação com outro nome, use a conta de sistema responsável pelo servidor e execute no diretório correto:

    node almox.mjs add-admin deposito01 gestor02

Restrinja o acesso à pasta de dados e ao terminal. A credencial inicial aparece uma vez. A base do servidor contém dados pessoais, fotos e assinaturas. Proteja o disco. Evite compartilhar usuários ou o terminal do servidor. A assinatura desenhada é um registro visual de recebimento. Não há certificação de identidade, consulta de CA ou integração fiscal automática.

## Operação por perfil

| Perfil | Principais ações |
|---|---|
| Administrador | Equipe, ajustes, recebimentos, pedidos, inventário, indicadores e auditoria |
| Supervisor | Decisões de avaria, ajustes, aprovação, planejamento e fechamento |
| Almoxarife | Cadastro de materiais, transferência, entregas, devoluções, reserva e contagem |
| Conferente | Doca, fornecedor, recebimento, contagem e solicitação |
| Solicitante | Consulta de catálogo e dos próprios pedidos, abertura de requisições |

A aprovação impede que o solicitante aprove o próprio pedido. A reserva é por material. A entrega solicita endereço e quantidade reais, prioriza o lote elegível e permite atendimento parcial. Para atender outro endereço, confirme primeiro a parcela indicada pelo FIFO ou FEFO. Vencidos ficam fora do disponível. Pedido cancelado libera o que ainda estava reservado. Devoluções não reabrem pedidos.

A transferência mantém a data original do lote. A contagem verifica SKU e endereço e invalida apenas as linhas afetadas por movimento. O inventário não cobre automaticamente posições novas criadas após a abertura. A primeira divergência exige repetição por outra conta. O painel considera o último inventário fechado e pode refletir apenas uma rua. Em Reposição, indique prazo em dias, segurança e compras em aberto. As sugestões são estimativas. O giro usa saldo atual, o consumo usa saídas brutas e a análise ABC usa custos cadastrados. O histórico da tela traz 500 movimentos e a auditoria mostra 300 ações recentes.

## Rede, offline e recuperação

O acesso padrão é local. Para celulares em rede, publique por um proxy HTTPS próprio que encaminhe ao servidor local e configure ALMOX_ORIGIN com a origem HTTPS exata, sem barra no final. PORT e HOST controlam a escuta. A sessão é local ao processo. Use um único processo. Não há hospedagem externa, provisionamento de nuvem ou integração Supabase neste pacote.

Abra a aplicação online antes do primeiro uso offline. O navegador deve permitir service worker, IndexedDB e Web Crypto. O cache de consulta e a fila por empresa e usuário são cifrados. O acesso offline expira em oito horas desde a autenticação online. A revogação só é verificada pelo servidor ao reconectar. Não use o mesmo login em duas abas para operar a fila. Não limpe os dados do navegador com lançamentos pendentes.

Sem rede, a última consulta continua acessível e recebimentos, retiradas, entregas, transferências, pedidos e devoluções podem ficar pendentes. O servidor confirma cada operação em transação e usa um identificador para reconhecer reenvios. O primeiro conflito interrompe o envio. Confira o histórico, compare o saldo físico e decida se deve reenviar ou descartar e corrigir. Não há garantia de saldo offline. Demais ações exigem conexão. A data operacional usa o fuso de Fortaleza.

No terminal do servidor, defina ALMOX_BACKUP_KEY com um segredo longo e exclusivo de pelo menos 16 caracteres. Guarde a chave em separado. A partir de central, com o diretório ALMOX_DIR correto, use por exemplo:

    node almox.mjs backup deposito01 turno-001.almoxbak
    node almox.mjs restore deposito02 turno-001.almoxbak

O backup cifrado inclui a base central, fotos, assinaturas e contas. As pendências ainda nos aparelhos ficam de fora. A restauração usa empresa nova e verifica integridade e chaves estrangeiras. A rotina é manual. Para uso diário, automatize a execução no ambiente de destino com arquivo distinto por rodada, cópia externa, controle de acesso e ensaio de recuperação.

## Desenvolvimento e validação

O pacote de código inclui as fontes. Dentro de central, npm ci e npm run build recompilam servidor e navegador. Para validar os arquivos compilados, use node test.mjs, que cria empresas temporárias em uma pasta descartável e inicia um servidor de teste local. Na raiz do projeto completo, npm ci, npm run test:db, npm run typecheck e npm run lint validam a base original. A verificação TypeScript cobre o aplicativo e as regras TypeScript. A Central usa JavaScript com lint e testes de integração.

Antes de qualquer uso real, teste os aparelhos e etiquetas da operação, valide a rede, defina responsáveis e permissões, meça o desempenho com o volume real e confronte os saldos físicos no piloto. A solução usa SQLite síncrono e consultas completas de várias listas. O limite de capacidade não foi medido. Para crescer, priorize paginação, monitoramento e medição de concorrência. Não há auditoria externa, teste destrutivo ou certificação de segurança.
