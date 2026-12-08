# Contexto Completo de Arquitetura e Implementação — Nexus ERP (v4.0)

Este documento consolida toda a arquitetura modular, assinaturas reais de APIs internas, componentes de UX/Segurança implementados, correções no backend Google Apps Script e o estado atual das telas do **Nexus ERP** (HTML5/CSS3/Vanilla JS + Google Apps Script). Cole este arquivo como primeira mensagem em uma nova conversa para continuar o desenvolvimento sem perda de contexto.

---

## 1. Visão Geral da Arquitetura & Roteamento (`routes.js`)

* **Stack:** HTML5, CSS3 (variáveis nativas `--erp-surface`, `--erp-text`, `--erp-border`, `--erp-primary`, `--erp-control-bg`, `--erp-control-hover`, `--erp-muted`), Vanilla JavaScript (padrão IIFE acoplado ao escopo global `window.<NomeManager>`) e Backend em **Google Apps Script** (`erpApiGet`, `erpApiPost`).
* **Perfis Reais do Sistema (`PAGINAS_ERP` & `PERMISSOES_POR_NIVEL`):**
  * `'admin'`, `'editor'` e `'usuario'`.
* **Módulos de Navegação (`routes.js`):**
  * **Rotina Escolar:** Dashboard (`#dashboard`), Alunos (`#alunos`), Ficha Individual (`#ficha-aluno`), Frequências (`#frequencia`), Ocorrências (`#ocorrencias`), Atendimentos (`#atendimentos`).
  * **Secretaria & Relatórios:** Secretaria (`#secretaria`), Documentos Emitidos (`#documentos`), Central de Relatórios (`#rel1`), Importação em Lote (`#importacao`).
  * **Institucional & Adm/Segurança:** Dados da Escola (`#escola`), Usuários (`#usuarios`), Logs de Auditoria (`#logs`), Configurações do Sistema (`#configuracoes`), Meu Perfil (`#perfil`).

---

## 2. Assinaturas Reais dos Gerenciadores de Interface

> **Atenção:** Os gerenciadores abaixo utilizam métodos estáticos `.criar()` e `.registrar()` (nunca `new Manager()`).

### A. `ToolbarManager.criar(seletor, opcoes)`
* **Configuração:** `{ id, modo: 'bloco', seletorDensidade: true, busca: { placeholder, debounce: 400, apenasNoEnter, onSearch }, acoes: [...] }`.
* **Busca com Debounce Automático (400ms):** Dispara `onSearch(termo)` 400ms após parar de digitar; dispara imediatamente no `Enter`, no botão `"X"` (`search`) ou no clique da lupa (`svg`), bloqueando chamadas duplicadas via `ultimoTermo`.
* **Controle de Botões:** `toolbarInstancia.setEstadoBotao(actionId, { desabilitado, visivel })`.

### B. `FilterBarManager.criar(seletor, opcoes)` (v1.4+)
* **Configuração:** `{ modo: 'bloco', recolhivel: true, abertoInicial: false, toolbarVinculada: toolbarInstancia, aplicarManual: true, campos: [...], onChange, onClear }`.
* **Métodos:** `alternarVisibilidade()`, `obterValores()`, `definirValor(campoId, val, dispararChange)`, `atualizarOpcoes(campoId, lista)`, `limpar(dispararChange)`, `setCarregando(bool)`.
* **Layout & Animação:**
  * Botões **Aplicar filtros** e **Limpar filtros** alinhados no canto direito via `.nexus-fb__actions-right { margin-left: auto; }`.
  * Efeito **slide up/down** (`max-height`, `opacity` e `transform: translateY(-6px)`) ao expandir/recolher via ícone de funil da `ToolbarManager`.
  * Selects dimensionados com `min-width: 135px; max-width: 175px;` para caberem em uma única linha.

### C. `TableColumnManager.criar(opcoes)`
* **Configuração:** `{ id, toolbarVinculada: toolbarInstancia, colunas: [{ id, label, fixa?, visivel?, render: (item) => html }], onChange }`.
* **Métodos:** `obterColunasVisiveis()`.

### D. `ContextMenuManager.registrar(opcoes)`
* **Configuração:** `{ id, target, seletorItem?, obterContexto?, onBeforeOpen?, titulo, itens: (ctx) => [...] }`.

---

## 3. Componentes Globais de UX, Saída e Segurança Implementados

1. **`NexusExportUtils` (`ExportUtils.js`):**
   * `NexusExportUtils.baixarCSV({ registros, colunas, extratorTexto, nomeArquivo })`: Gera CSV UTF-8 (`\uFEFF`) com separador `;` respeitando apenas colunas visíveis.
   * `NexusExportUtils.abrirImpressao({ url, storageKey, payload })`: Valida existência do template HTML via `HEAD` antes de gravar no storage e abrir nova aba.
2. **`NexusSecurityUtils.js` (v1.0):**
   * Centraliza `escapeHTML(str)`, `sanitizarCelulaCSV(valor)` (proteção contra *CSV Injection* neutralizando `=`, `+`, `-`, `@` no início de células), `limparTextoEntrada`, `validarEmail`, `validarCPF`, `normalizarTelefone` e `validarUrlSegura`.
3. **`NetworkStatusManager.js` (v1.1):**
   * Monitora conectividade (`online`/`offline`), exibe banner fixo no topo e valida antes de envios via `NetworkStatusManager.validarAntesDeEnviar()`.
4. **`EmptyStateManager.js` (v1.0):**
   * `EmptyStateManager.renderTabela({ tbody, colspan, temFiltrosAtivos, onLimparFiltros, onAtualizar })` — exibe botão **"Limpar filtros aplicados"** quando há filtro ativo.
5. **`TableRowHighlight.js` (v1.0):**
   * `TableRowHighlight.destacarPorIndice(tbody, indice, { duracao: 3000 })` — destaca suavemente em azul a linha recém-criada ou editada.
6. **`IdleSessionManager.js` (v1.0):**
   * Bloqueio de tela por inatividade (15 min padrão + aviso nos últimos 60s), persistido em `sessionStorage` (`erp_sessao_bloqueada_inatividade`) para evitar burla via `F5`. Aceita `onValidarDesbloqueio(senhaOuPin, usuario)` (fallback padrão aceita qualquer PIN com `>= 4` dígitos caso não haja callback) e `onEncerrarSessao()`.
7. **`DirtyFormGuard.js` (v1.3):**
   * Intercepta `Escape`, botões Cancelar/Fechar e cliques fora do cartão do modal (`pointerdown`/`mousedown`/`click`) perguntando antes de descartar alterações não salvas. Expõe `registrarEstadoLimpo(modal)` e `marcarComoAlterado(modal)`.
8. **`NotificationBellManager.js` (v1.0) + `AlertasService.gs`:**
   * Sino com contador no topo do `painel.html` que consulta `?recurso=alertas_operacionais` e consolida pendências do dia (ocorrências graves abertas, alertas de Busca Ativa via `FrequenciaService.obterAlertasBuscaAtiva` e turmas ativas sem chamada na data atual), redirecionando com pré-filtros (`erp_alerta_filtro_destino`).

---

## 4. Backend Google Apps Script (Estado & Correções)

* **Controle de Acesso (`Config.gs` + `doGet` + `doPost`):**
  * Utiliza `PERMISSOES_POR_NIVEL` (`telas` e `acoes` para `admin`, `editor`, `usuario`) e `usuarioTemPermissao(usuarioToken, tipo, alvo)`.
  * Suporta sincronização dinâmica via `gerarMapaPermissoesBackend()` (`routes.js`) ➔ `sincronizar_permissoes_erp` (`PropertiesService`).
  * Valida `validar_senha_sessao` no `doPost` para destravamento real do `IdleSessionManager`.
* **Correções de Estabilidade Aplicadas:**
  * Removida declaração duplicada de `const recurso` dentro de `doGet(e)` e unificada a variável `usuarioToken` (eliminando erro 500 / `Failed to fetch`).

---

## 5. Estado Atual das Telas

### A. Tela de Alunos (`alunos.html` + `alunosPage.js`) — Concluída
* **Carregamento Sob Demanda:** Inicia limpa; restaura estado via `erp_alunos_estado_lista`.
* **Filtros Dinâmicos:** Preserva valores selecionados quando `carregarOpcoesFiltrosSistema()` atualiza as opções de `serie`, `turma` e `turno`.
* **Impressão:** Grava na chave exata `'erp_impressao_alunos_payload'` (`sessionStorage` + `localStorage`) enviando `{ alunos, busca, filtros, colunas }` para `pages/relatorios/imprimir-lista-alunos.html`.

### B. Tela de Ocorrências (`ocorrencias.html` + `ocorrenciasPage.js`) — Concluída (Falta apenas o HTML de impressão da listagem)
* **Layout:** Alinhado ao `alunos.html` com `<div id="atalhos-pagina"></div>`, `<div id="toolbar-ocorrencias"></div>` e `<div id="filtros-ocorrencias"></div>`.
* **Funcionalidades:** Busca de alunos com seleção múltipla em chips (`Principal` vs `Envolvido`), `DirtyFormGuard` nos chips e modal, `TableRowHighlight` ao salvar, `EmptyStateManager`, `ContextMenuManager`, impressão individual do Termo (`../pages/imprimir-ocorrencia.html` via `erp_print_ocorrencia_payload`) e exportação/impressão da listagem (`erp_impressao_ocorrencias_payload`).
* **Colunas:** `aluno_nome` (`max-width: 220px`) e `envolvidos` (`max-width: 180px`) ajustados para evitar vazamento horizontal da coluna `Status`.

---

## 6. Próximos Passos Sugeridos para a Nova Conversa

1. **Criar `pages/relatorios/imprimir-lista-ocorrencias.html`:** Template institucional A4 (espelhado no `imprimir-lista-alunos.html`) lendo `'erp_impressao_ocorrencias_payload'` para finalizar o botão de impressão da listagem de Ocorrências.
2. **Migrar `frequencia.html` + `frequenciaPage.js`:** Aplicar a arquitetura modular completa (`ToolbarManager` + `FilterBarManager` + `TableColumnManager` + `EmptyStateManager` + `TableRowHighlight`) e conectar ao alerta de Busca Ativa.
3. **Migrar `atendimentos.html` + `atendimentosPage.js`:** Replicar o mesmo padrão visual e funcional.
