# Contexto Técnico — Nexus ERP (v4.0)

## 1. Regras e Padrões do Projeto
* **Arquitetura Frontend:** Vanilla JS modular orientado a objetos globais (`window.<Manager>`), sem bundlers, carregado sob demanda via `ScriptLoader.js`.
* **Arquitetura Backend:** Google Apps Script (`.gs`) conectado ao Google Sheets. Roteamento via `doGet(e)` e `doPost(e)` no `Code.gs` usando `jsonResponse(...)`, `body` e `usuarioToken.login`.
* **Regra Estrita de Entrega:** Todos os blocos de código ou arquivos gerados devem ter **no máximo 180 a 200 linhas** (divididos em partes numeradas quando necessário).

---

## 2. O que foi Implementado e Ajustado nesta Sessão

### A. Layout da Topbar e Cabeçalhos de Página
* **`js/PerfilManager.js`:** Atualizado para injetar a pílula de status do PIN (`🔒 PIN Ativo` / `⚠️ Definir PIN`) diretamente dentro de `<div class="pin"></div>` na topbar.
* **Cabeçalhos de Páginas (`pages/usuarios.html`, `pages/configuracoes.html`, etc.):** Padronizados com `display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;`, mantendo título/descrição agrupados à esquerda (`flex: 1 1 320px`) e `#atalhos-pagina` colado à direita (`margin-left: auto`).

### B. Configuração de Cabeçalho, Rodapé e Repetição na Impressão
* **Planilha e Backend (`ImpressaoService.gs` & `js/PrintManager.js`):**
  * Adicionados os campos `cabecalho`, `repete_cabecalho` e `rodape` na aba `Config_Impressoes`.
  * Regra de omissão: se `cabecalho` ou `rodape` ficarem em branco (`""`), o sistema não injeta nem exibe cabeçalho/rodapé na folha.
* **Modal de Modelos de Impressão (`pages/modals/modal-sys-impressao.html` & `js/ConfigImpressoesTab.js`):**
  * Campos organizados em grid responsivo com rolagem interna (`max-height: 64vh`) e botões de ação fixos no rodapé.
  * Controles booleanos (`repete_cabecalho`, `exige_selecao`, `exige_pin`, `ativo`) convertidos para **Switch Buttons** estilizados.

### C. Motor de Renderização Dinâmica na Impressão (`js/PrintLayoutRenderer.js`)
* Criado o módulo `window.PrintLayoutRenderer` integrado ao `PrintManager.js` e ao template `pages/relatorios/imprimir-lista-alunos.html`.
* **Substituição Nativa:** Oculta automaticamente `.school-header`, `.signatures` e `.doc-footer` nativos do template e injeta o layout configurado (`institucional`, `duas_colunas`, `minimalista`, `assinaturas`, `auditoria` ou `custom:<id>`).
* **Repetição de Cabeçalho:** Quando `repete_cabecalho` está ativo, insere um `<thead class="nexus-repeat-thead">` dentro da `table.print-layout` do template para repetir o cabeçalho em todas as páginas impressas sem quebrar o fluxo da Página 1.

### D. Estúdio Visual de Cabeçalhos e Rodapés Personalizados
* **Backend (`LayoutsImpressaoService.gs` + `Code.gs`):**
  * CRUD completo na aba `Config_Layouts_Impressao` (`listar_layouts_impressao`, `salvar_layout_impressao`, `excluir_layout_impressao`).
  * Liberadas as ações `acoesLayouts` no filtro `usuarioTemPermissao` do `doPost(e)` no `Code.gs`.
* **Frontend (`pages/modals/modal-sys-layouts-impressao.html` & `js/ConfigLayoutsImpressaoModal.js`):**
  * Botão **Layouts** adicionado na `ToolbarManager` da aba **Configurações → Impressões**.
  * Estúdio com pré-visualização em tempo real no topo, seleção de estrutura base, estilo de borda, texto complementar, cargos de assinatura e switches de exibição (Logotipo, CNPJ/INEP, Endereço, Carimbo de Emissão).
  * Carregamento automático dos modelos personalizados (prefixo `custom:<id>`) nos `<select>` de Cabeçalho e Rodapé do modal de Impressões.

---

## 3. Próximos Passos Pendentes no Roadmap
1. **Ocorrências:** Criar `pages/relatorios/imprimir-lista-ocorrencias.html` (usando `PrintLayoutRenderer`) e vincular o `PrintManager` no `js/ocorrenciasPage.js`.
2. **Frequência & Busca Ativa:** Migrar `pages/frequencia.html` e `js/frequenciaPage.js` para a arquitetura modular (`ToolbarManager`, `FilterBarManager`, `PrintManager`).
3. **Atendimentos:** Migrar `pages/atendimentos.html` e `js/atendimentosPage.js` para a arquitetura modular.
