const ConfigProcessosTab = (() => {
  function init() {
    carregarParametros();
  }

  async function carregarParametros() {
    try {
      const res = await erpApiGet({ recurso: 'config_processos' });
      if (!res || !res.success || !res.data) return;

      const cfg = res.data;
      // Preenche automaticamente qualquer input/select que tenha o atributo data-cfg-key
      document.querySelectorAll('#cfg-tab-conteudo [data-cfg-key]').forEach((el) => {
        const chave = el.getAttribute('data-cfg-key');
        if (cfg[chave] !== undefined) {
          if (el.type === 'checkbox') {
            el.checked = String(cfg[chave]).toUpperCase() === 'SIM' || cfg[chave] === true;
          } else {
            el.value = cfg[chave];
          }
        }
      });
    } catch (e) {
      // Silencioso caso a aba use apenas botões de ação direta
    }
  }

  async function salvarParametros(event) {
    if (event) event.preventDefault();

    const parametros = {};
    document.querySelectorAll('#cfg-tab-conteudo [data-cfg-key]').forEach((el) => {
      const chave = el.getAttribute('data-cfg-key');
      parametros[chave] = el.type === 'checkbox' ? (el.checked ? 'SIM' : 'NAO') : el.value;
    });

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Salvando parâmetros...');
    try {
      const res = await erpApiPost({
        acao: 'salvar_config_processos',
        parametros
      });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Salvo', res.message || 'Parâmetros atualizados com sucesso.');
      } else if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro', res?.error || 'Não foi possível salvar os parâmetros.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      }
    }
  }

  async function executarAcao(acao, textoConfirmacao = '') {
    if (textoConfirmacao && typeof ModalAlert !== 'undefined') {
      const ok = await ModalAlert.confirmar('Confirmar Operação', textoConfirmacao, 'Sim, executar', 'Cancelar');
      if (!ok) return;
    }

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Executando processo...');
    try {
      const res = await erpApiPost({ acao });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Concluído', res.message || 'Processo executado com sucesso.');
      } else if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro', res?.error || 'Falha ao executar processo.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      }
    }
  }

  return {
    init,
    carregarParametros,
    salvarParametros,
    executarAcao
  };
})();
