# Contexto do Projeto: Nexus ERP (v4.0)

## 1. Visão Geral e Arquitetura
* **Sistema:** Nexus ERP (Gestão Escolar).
* **Stack Frontend:** HTML5, CSS3 modular (`styles.css`), Vanilla JS (ES6+) com padrão de módulos globais (`window.<Manager>`).
* **Stack Backend:** Google Apps Script (GAS) + Google Sheets como banco de dados (`Code.gs`, `UsuariosService.gs`, `ImpressaoService.gs`, `LogsService.gs`, `LixeiraService.gs`, etc.).
* **Regra de Código:** Sempre entregar arquivos ou blocos com **no máximo 200 linhas** para facilitar a leitura e evitar truncamentos.

---

## 2. Gerenciadores Globais Ativos (`js/`)
* **`ToolbarManager.js` (v1.2):** Barra contextual (`ToolbarManager.criar(target, opcoes)`), busca com debounce, atalhos (`Alt+N`, `Alt+F`, `Ctrl+S`), controle de permissões por perfil (`perfis`), densidade persistente (`sm`/`md`/`lg`) e injeção dinâmica (`adicionarOuAtualizarAcao`).
* **`FilterBarManager.js` (v1.4):** Filtros recolhíveis vinculados à toolbar (`FilterBarManager.criar(target, opcoes)`), tipos `select`, `boolean` (switch), `date` e `text`, com suporte a `aplicarManual: true` e persistência em `localStorage`.
* **`TableColumnManager.js`:** Gerencia colunas visíveis/fixas e persistência por tabela (`TableColumnManager.criar({ id, toolbarVinculada, colunas, onChange })`).
* **`ModalManager.js`:** Carrega modais HTML externos (`ModalManager.abrir({ id, arquivo, titulo, subtitulo, tamanho, dados, onOpen, onSubmit })`), extrai/preenche formulários automaticamente e fornece diálogos nativos (`confirmar`, `alerta`, `prompt`).
* **`PrintManager.js` (v1.2):** Carrega modelos da aba `Config_Impressoes`, vincula botões/dropdowns às toolbars (`vincularToolbar`), exige autorização por PIN **antes** de buscar registros quando `exige_pin === true` (com flag `pinValidado`), aplica configuração `@page` (`A4`/`A5` + `retrato`/`paisagem`) e grava auditoria em `Logs_Impressao`.
* **`PinAuthManager.js`:** Modal moderno com backdrop blur, animação de shake e olho para revelar PIN (`PinAuthManager.solicitarAutorizacao({ titulo, mensagem, exigirPerfil, contexto })`), validando via ação `validar_pin_usuario`.
* **`MeuPerfilManager.js`:** Injeta pílula de status do PIN (`🔒 PIN Ativo` / `⚠️ Definir PIN`) no topo do painel e abre `pages/modals/modal-meu-perfil.html` para o próprio usuário atualizar foto, senha e PIN pessoal (`acao: 'atualizar_meu_perfil'`).
* **Utilitários de UI:** `TableSkeleton`, `EmptyStateManager`, `TableRowHighlight`, `ContextMenuManager`, `DrawerManager`, `DirtyFormGuard`, `NetworkStatusManager`, `NexusExportUtils`, `NexusSecurityUtils`, `Toast`, `LoadingOverlay`.

---

## 3. Estado Atual dos Módulos (Roadmap v4.0)
* **[CONCLUÍDO] Alunos (`pages/alunos.html` + `js/alunosPage.js`):** Toolbar, FilterBar, Colunas dinâmicas, Drawer de resumo rápido, Ficha individual, Exportação CSV/Excel e Impressão integrada ao `PrintManager`.
* **[CONCLUÍDO] Configurações & Impressões (`ConfigImpressoesTab.js` + `modals/modal-sys-impressao.html` + `ImpressaoService.gs`):** CRUD completo de modelos de impressão com opção **`exige_pin` (Sim/Não)**, fechamento imediato do modal ao salvar e auditoria com campo `autorizado_por` em `Logs_Impressao`.
* **[CONCLUÍDO] Usuários & Perfil Pessoal (`pages/usuarios.html` + `js/usuariosPage.js` + `modals/modal-cadastro-usuario.html` + `UsuariosService.gs` + `MeuPerfilManager.js`):**
  * Tela migrada para `ToolbarManager` + `FilterBarManager` + `TableColumnManager`.
  * Chave primária de usuário é `login`; colunas `cargo` e `pin` criadas automaticamente na planilha; PIN armazenado via `gerarHashSenha` e nunca exposto na listagem (retorna apenas `possui_pin`).
  * Validação de PIN (`validar_pin_usuario`) e atualização do próprio perfil (`atualizar_meu_perfil`) operacionais.
* **[PENDENTE] Ocorrências:** Falta criar o template `pages/relatorios/imprimir-lista-ocorrencias.html` (com `PrintManager.aplicarConfiguracaoPagina`) e conectar o `PrintManager.vincularToolbar` no `js/ocorrenciasPage.js`.
* **[PENDENTE] Frequência & Busca Ativa:** Migrar `pages/frequencia.html` e `js/frequenciaPage.js` para a arquitetura modular (`ToolbarManager` + `FilterBarManager` + `TableColumnManager` + `PrintManager`).
* **[PENDENTE] Atendimentos:** Migrar `pages/atendimentos.html` e `js/atendimentosPage.js` para a arquitetura modular.
