const SistemaConfigPage = (() => {
  const CHAVE_STORAGE = 'erp_sistema_config';

  const PADRAO = {
    tempo_sessao_horas: '8',
    intervalo_sync_dashboard: '60',
    itens_por_pagina_padrao: '10',
    tipos_ocorrencia: 'Disciplinar, Pedagógica, Atraso, Uniforme, Elogio / Mérito, Outro',
    series_disponiveis: '1º Ano, 2º Ano, 3º Ano',
    turnos_disponiveis: 'Manhã, Tarde, Noite, Integral',
    exigir_notificacao_grave: 'Sim',
    modo_manutencao: 'Não'
  };

  function obterConfig() {
    try {
      const raw = localStorage.getItem(CHAVE_STORAGE);
      return raw ? { ...PADRAO, ...JSON.parse(raw) } : { ...PADRAO };
    } catch (e) {
      return { ...PADRAO };
    }
  }

  async function init() {
    if (!document.getElementById('sistema-config-container')) return;

    let dados = obterConfig();
    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Carregando parâmetros do sistema...');

    try {
      const res = await erpApiGet({ recurso: 'sistema_config' });
      if (res && res.success && res.data) {
        dados = { ...PADRAO, ...res.data };
        localStorage.setItem(CHAVE_STORAGE, JSON.stringify(dados));
      }
    } catch (e) {
      if (typeof Toast !== 'undefined') Toast.aviso('Aviso', 'Carregado a partir do cache local.');
    } finally {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
    }

    const mapa = {
      'sys-tempo-sessao': dados.tempo_sessao_horas,
      'sys-sync-dash': dados.intervalo_sync_dashboard,
      'sys-itens-pagina': dados.itens_por_pagina_padrao,
      'sys-tipos-ocorrencia': dados.tipos_ocorrencia,
      'sys-series': dados.series_disponiveis,
      'sys-turnos': dados.turnos_disponiveis,
      'sys-notificar-grave': dados.exigir_notificacao_grave,
      'sys-modo-manutencao': dados.modo_manutencao
    };

    Object.entries(mapa).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) el.value = val ?? '';
    });
  }

  async function salvar(event) {
    event.preventDefault();

    const payload = {
      acao: 'salvar_sistema_config',
      tempo_sessao_horas: document.getElementById('sys-tempo-sessao').value,
      intervalo_sync_dashboard: document.getElementById('sys-sync-dash').value,
      itens_por_pagina_padrao: document.getElementById('sys-itens-pagina').value,
      tipos_ocorrencia: document.getElementById('sys-tipos-ocorrencia').value.trim(),
      series_disponiveis: document.getElementById('sys-series').value.trim(),
      turnos_disponiveis: document.getElementById('sys-turnos').value.trim(),
      exigir_notificacao_grave: document.getElementById('sys-notificar-grave').value,
      modo_manutencao: document.getElementById('sys-modo-manutencao').value
    };

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Salvando parâmetros...');
    try {
      const res = await erpApiPost(payload);
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res || !res.success) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', res?.error || 'Falha ao salvar parâmetros.');
        return;
      }

      const { acao, ...apenasDados } = payload;
      localStorage.setItem(CHAVE_STORAGE, JSON.stringify(apenasDados));

      if (typeof Toast !== 'undefined') Toast.sucesso('Sucesso', res.message || 'Parâmetros atualizados!');
    } catch (e) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  function limparCacheLocal() {
    const keysParaRemover = ['erp_escola', 'erp_sistema_config', 'erp_alunos_estado_lista', 'erp_ficha_aluno_dados'];
    keysParaRemover.forEach(k => localStorage.removeItem(k));
    sessionStorage.clear();
    if (typeof Toast !== 'undefined') Toast.sucesso('Cache Limpo', 'Os dados temporários locais foram limpos.');
  }

  async function limparLogsServidor() {
    const dias = document.getElementById('sys-dias-logs')?.value || '30';
    const limparTudo = dias === 'todos';

    const mensagem = limparTudo
      ? 'ATENÇÃO: Deseja excluir permanentemente TODOS os registros de auditoria da planilha? Esta ação não pode ser desfeita.'
      : `Deseja excluir permanentemente todos os registros de auditoria com mais de ${dias} dias?`;

    const ok = await ModalAlert.confirmar(
      limparTudo ? 'Limpar Todos os Logs' : 'Limpar Logs Antigos',
      mensagem,
      'Sim, limpar',
      'Cancelar'
    );
    if (!ok) return;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Limpando logs...');
    try {
      const res = await erpApiPost({ acao: 'limpar_logs', dias });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Concluído', res.message || 'Logs removidos com sucesso.');
      } else {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', res?.error || 'Não foi possível limpar os logs.');
      }
    } catch (e) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }


  return { init, salvar, limparCacheLocal, limparLogsServidor, obterConfig };
})();
