// ==================== GET ====================
function doGet(e) {

    const recurso = e?.parameter?.recurso || 'usuarios';

    // 1. Rota PÚBLICA para validação de documentos (sem exigir token de login)
    if (recurso === 'validar_documento') {
      try {
        const resultado = ValidacaoDocumentosService.consultar(e?.parameter?.codigo);
        return jsonResponse({ success: true, ...resultado });
      } catch (err) {
        return jsonResponse({ success: false, error: err.message });
      }
    }

  const tokenRecebido = e?.parameter?.token || '';
  const usuarioToken = obterUsuarioAutenticado(e);

  
  if (!usuarioToken) {
    LogsService.registrar('desconhecido', 'GET', 'NEGADO', 'Token inválido ou expirado', tokenRecebido);
    return jsonResponse({ success: false, error: 'Sessão expirada ou token inválido.', authError: true });
  }

  // Validação unificada de permissão de tela/recurso usando usuarioToken
  const recursosPublicosInternos = ['alertas_operacionais', 'sistema_config', 'escola', 'config_impressoes'];
  if (!recursosPublicosInternos.includes(recurso) && !usuarioTemPermissao(usuarioToken, 'telas', recurso)) {
    LogsService.registrar(usuarioToken.login, `GET_${recurso.toUpperCase()}`, 'NEGADO', `Sem permissão para "${recurso}"`, tokenRecebido);
    return jsonResponse({
      success: false,
      accessDenied: true,
      error: `Acesso negado à tela/recurso "${recurso}" para o perfil ${usuarioToken.nivel_acesso}.`
    });
  }

    if (recurso === 'lixeira_listar') {
      if (!usuarioTemPermissao(usuarioToken, 'telas', 'lixeira') && usuarioToken.nivel_acesso !== 'admin') {
        LogsService.registrar(usuarioToken.login, 'ACESSO_LIXEIRA', 'NEGADO', 'Sem permissão para acessar a lixeira', tokenRecebido);
        return jsonResponse({
          success: false,
          accessDenied: true,
          error: 'Acesso negado à lixeira do sistema.'
        });
      }

      const resultado = LixeiraService.listar({
        pagina: e?.parameter?.pagina,
        itensPorPagina: e?.parameter?.itensPorPagina,
        busca: e?.parameter?.busca,
        entidade: e?.parameter?.entidade,
        status: e?.parameter?.status
      });
      return jsonResponse({ success: true, ...resultado });
    }


  try {
    
    const login = e?.parameter?.login;

    if (recurso === 'escola') {
      const escola = EscolaService.obter();
      return jsonResponse({ success: true, data: escola });
    }

    if (recurso === 'config_relatorios') {
      return jsonResponse({ success: true, ...ConfigRelatoriosService.listar() });
    }

    if (recurso === 'documentos_emitidos') {
      const resultado = ValidacaoDocumentosService.listar({
        busca: e?.parameter?.busca,
        status: e?.parameter?.status
      });
      return jsonResponse({ success: true, ...resultado });
    }


    if (recurso === 'logs') {
      if (!usuarioTemPermissao(usuarioToken, 'telas', 'logs')) {
        LogsService.registrar(usuarioToken.login, 'ACESSO_LOGS', 'NEGADO', 'Sem permissão para visualizar logs', tokenRecebido);
        return jsonResponse({
          success: false,
          accessDenied: true,
          error: 'Acesso negado a este módulo.'
        });
      }

      const resultado = LogsService.listar({
        pagina: e?.parameter?.pagina,
        itensPorPagina: e?.parameter?.itensPorPagina,
        busca: e?.parameter?.busca,
        status: e?.parameter?.status,
        data: e?.parameter?.data
      });
      return jsonResponse({ success: true, ...resultado });
    }

    if (recurso === 'alunos') {
      if (!usuarioTemPermissao(usuarioToken, 'telas', 'alunos')) {
        LogsService.registrar(usuarioToken.login, 'ACESSO_ALUNOS', 'NEGADO', 'Sem permissão para visualizar alunos', tokenRecebido);
        return jsonResponse({
          success: false,
          accessDenied: true,
          error: 'Acesso negado a este módulo.'
        });
      }

      const resultado = AlunosService.listar({
        pagina: e?.parameter?.pagina,
        itensPorPagina: e?.parameter?.itensPorPagina,
        busca: e?.parameter?.busca,
        serie: e?.parameter?.serie,
        turma: e?.parameter?.turma,
        turno: e?.parameter?.turno,
        status: e?.parameter?.status,
        todos: e?.parameter?.todos
      });
      return jsonResponse({ success: true, ...resultado });
    }


    if (recurso === 'ocorrencias') {
      if (!usuarioTemPermissao(usuarioToken, 'telas', 'ocorrencias')) {
        LogsService.registrar(usuarioToken.login, 'ACESSO_OCORRENCIAS', 'NEGADO', 'Sem permissão para visualizar ocorrências', tokenRecebido);
        return jsonResponse({
          success: false,
          accessDenied: true,
          error: 'Acesso negado a este módulo.'
        });
      }

      const resultado = OcorrenciasService.listar({
        pagina: e?.parameter?.pagina,
        itensPorPagina: e?.parameter?.itensPorPagina,
        busca: e?.parameter?.busca,
        turno: e?.parameter?.turno,
        tipo: e?.parameter?.tipo,
        gravidade: e?.parameter?.gravidade,
        status: e?.parameter?.status
      });
      return jsonResponse({ success: true, ...resultado });
    }

    if (recurso === 'alertas_operacionais') {
      return jsonResponse({
        success: true,
        ...AlertasService.listarPendenciasDoDia(Number(e?.parameter?.min || 3))
      });
    }


    if (recurso === 'usuarios') {
      // Permite que o próprio usuário leia seus dados de perfil, mas exige permissão para listar todos
      if (!login && !usuarioTemPermissao(usuarioToken, 'telas', 'usuarios')) {
        return jsonResponse({ success: false, accessDenied: true, error: 'Acesso negado à gestão de usuários.' });
      }

      if (login) {
        const { senha, token, token_expira, ...dadosSeguros } = UsuariosService.buscarPorLogin(login);
        return jsonResponse({ success: true, data: dadosSeguros });
      }
      return jsonResponse({ success: true, data: UsuariosService.listar() });
    }

    if (recurso === 'sistema_config') {
      return jsonResponse({ success: true, data: SistemaConfigService.obter() });
    }

    if (recurso === 'frequencia') {
      return jsonResponse({ success: true, ...FrequenciaService.listar(e.parameter) });
    }
    
    if (recurso === 'busca_ativa') {
      return jsonResponse({ success: true, ...FrequenciaService.obterAlertasBuscaAtiva(Number(e.parameter.min || 3)) });
    }

    if (recurso === 'atendimentos') {
      return jsonResponse({ success: true, ...AtendimentosService.listar(e.parameter) });
    }

    // Dentro do try de doGet(e):
    if (recurso === 'config_impressoes') {
      return jsonResponse({ success: true, ...ImpressaoService.listar() });
    }


  

    return jsonResponse({ success: false, error: 'Recurso inválido.' });
  } catch (err) {
    return jsonResponse({ success: false, error: err.message });
  }
}