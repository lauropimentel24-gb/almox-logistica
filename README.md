# Almox Central

Sistema da Soldin Tech para acompanhar materiais da conferência na doca à entrega no almoxarifado. O operador consulta o saldo por lote e posição, identifica avarias, separa pedidos e registra a entrega de EPIs com assinatura.

[Conheça o sistema e agende uma demonstração com Lauro](https://lauro-pimentel-portfolio-2.rhythmicmound8.chatgpt.site/projetos/almox-central.html) · [Guia de implantação](GUIA-CENTRAL.md) · [Primeiros passos](LEIA-ME.txt)

![Painel de demonstração do Almox Central](evidencias/painel.png)

## Teste com dados fictícios

Versão para piloto assistido. Requer Node.js 24. O servidor e a interface estão compilados na pasta `central`.

No Windows, extraia o [ZIP do projeto](https://github.com/lauropimentel24-gb/almox-logistica/archive/refs/heads/main.zip) e abra `INICIAR-DEMO.cmd`. Guarde a senha exibida no primeiro acesso. Entre com a empresa `demo` e o usuário `admin`.

Para iniciar pelo terminal em uma pasta de dados independente, execute no diretório do projeto.

```sh
cd central
node almox.mjs demo exemplo
node almox.mjs
```

Crie a empresa apenas uma vez. Abra [o ambiente local](http://127.0.0.1:4173) e use a empresa `exemplo`, o usuário `admin` e a senha gerada no terminal. Nos próximos acessos, basta executar `node almox.mjs` dentro de `central`.

## Experimente uma conferência

1. Cadastre um fornecedor e um material com saldo inicial zero.
2. Em “Chegou material”, registre 100 pares previstos, 98 recebidos e 3 avariados. Informe o motivo da diferença.
3. Confira os 95 pares disponíveis e os 3 segregados. No mapa 3D, localize a posição do material.
4. Entregue 2 pares de EPI e registre uma devolução em condições de uso. O saldo esperado é de 94 pares.

<table><tr><td><img src="evidencias/inicio.png" width="270" alt="Tarefas no celular"></td><td><img src="evidencias/armazem.png" width="270" alt="Posição destacada no mapa esquemático"></td></tr></table>

## Duas versões no repositório

- [Almox Central](central) reúne interface web instalável, servidor Node.js, SQLite por empresa, cinco perfis, registro de ações, indicadores e exportações. A fila offline de operações selecionadas precisa de confirmação pelo servidor.
- [Almox Logística para Expo](README-Expo.md) é a versão móvel independente com SQLite local. As duas versões compartilham regras de estoque. As bases são separadas. O [prompt original](docs/RECRIAR-COM-IA.md) e os vídeos da pasta marketing descrevem a versão Expo.

## Desenvolvimento e testes

Em `central`, execute `node test.mjs` para testar o servidor em bases temporárias. Para recompilar após editar as fontes, execute `npm ci` e `npm run build` na mesma pasta. Na raiz, use `npm ci`, `npm run test:db`, `npm run typecheck` e `npm run lint`.

[Resultados dos testes de integração](evidencias/testes-api.txt) · [Planilha de exemplo](evidencias/Estoque-teste.xlsx) · [Indicadores em PDF](evidencias/Indicadores-teste.pdf)

## Antes de operar com dados reais

Valide aparelhos, permissões, rede, carga e recuperação de backup no local. Configure HTTPS para acesso em rede. Mantenha dados operacionais, credenciais, fotos e assinaturas fora do Git. Consulte o [guia da Central](GUIA-CENTRAL.md) para entender o funcionamento offline e os limites do piloto.

[Licença do repositório](LICENSE) · [Licenças de dependências](central/LICENCAS.txt)
