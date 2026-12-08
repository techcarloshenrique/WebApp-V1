function obterUsuarioAutenticado(e, body = {}) {
  if (!CONFIG.EXIGIR_TOKEN) return { login: 'publico', nivel_acesso: 'admin' };
  const tokenRecebido = e?.parameter?.token || body?.token;
  return UsuariosService.validarTokenUsuario(tokenRecebido);
}

function autorizarRequisicoesExternas() {
  UrlFetchApp.fetch('https://www.google.com');
}


function buscarTelefonePorMatricula(matricula) {
  if (!matricula) return '';
  const matLimpa = String(matricula).trim().toLowerCase();

  try {
    // Tenta buscar via AlunosService se existir o método
    if (typeof AlunosService !== 'undefined' && typeof AlunosService.listar === 'function') {
      const res = AlunosService.listar({ pagina: 1, itensPorPagina: 50, busca: matLimpa });
      const encontrado = (res.data || []).find(a => String(a.matricula || '').trim().toLowerCase() === matLimpa);
      if (encontrado && encontrado.whatsapp) return encontrado.whatsapp;
    }

    // Fallback direto na aba "Alunos" da planilha caso a busca acima não retorne
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const aba = ss.getSheetByName(CONFIG.ABAS.ALUNOS);
    if (!aba) return '';

    const dados = aba.getDataRange().getValues();
    if (dados.length < 2) return '';

    const cabecalho = dados[0].map(c => String(c).toLowerCase().trim());
    const idxMat = cabecalho.indexOf('matricula');
    const idxTel = cabecalho.indexOf('whatsapp');
    if (idxMat === -1 || idxTel === -1) return '';

    for (let i = 1; i < dados.length; i++) {
      if (String(dados[i][idxMat] || '').trim().toLowerCase() === matLimpa) {
        return String(dados[i][idxTel] || '').trim();
      }
    }
  } catch (e) {
    // Silencioso para não travar o salvamento da ocorrência
  }
  return '';
}

function dispararWhatsAppMetaCloud(dadosOcorrencia, telefone, contexto = {}) {
  const usuarioLog = contexto.usuario || 'SISTEMA';
  const tokenLog = contexto.token || '';
  const alunoInfo = `${dadosOcorrencia.aluno_nome || 'Aluno'} (Mat: ${dadosOcorrencia.matricula || '-'})`;

  // 1. Limpa caracteres e garante o DDI 55 (Brasil)
  let foneLimpo = String(telefone || '').replace(/\D/g, '');
  if (foneLimpo.length === 10 || foneLimpo.length === 11) {
    foneLimpo = '55' + foneLimpo;
  }

  if (foneLimpo.length < 12) {
    LogsService.registrar(
      usuarioLog,
      'WHATSAPP_META_API',
      'AVISO',
      `Disparo ignorado para ${alunoInfo}: telefone ausente ou inválido (${telefone || 'vazio'}).`,
      tokenLog
    );
    return { enviado: false, motivo: 'Telefone inválido ou ausente' };
  }

  // 2. Credenciais da Meta Cloud API (preencha após liberar sua conta no Meta Developers)
  const PHONE_NUMBER_ID = '1510406165481701';
  const ACCESS_TOKEN = 'EAAlmXorUYPIBTC25cy5t931RrDuDxs63ZA5joRoB0Y888ImZBZBS9mTfdExMvYSsGcmwAnUY8h7z3BGGH8K9aT7OqcjotateLZB3d73J3uT1hFQuMthIgaHxKoRiKH4V1H2MjqbCUMZC2PWbdzvBLaEZB499X05ugNfxw5w0Eekd9MkszoEW5sdIitppwXHRZBgZAQZDZD';
  const DOMINIO_META = ['https://', 'graph', '.facebook.com', '/v21.0/'].join('');
  const URL_META = DOMINIO_META + PHONE_NUMBER_ID + '/messages';



  // Formata a data para DD/MM/AAAA
  const partesData = String(dadosOcorrencia.data_ocorrencia || '').split('T')[0].split('-');
  const dataBR = partesData.length === 3 ? `${partesData[2]}/${partesData[1]}/${partesData[0]}` : (dadosOcorrencia.data_ocorrencia || '-');

  // Remove quebras de linha do relato (exigência da Meta para parâmetros de template)
  const relatoLimpo = String(dadosOcorrencia.descricao || 'Sem detalhes').replace(/[\r\n]+/g, ' ').trim();

  // 3. Monta o payload oficial do Template 'notificacao_ocorrencia'
  const payload = {
    messaging_product: 'whatsapp',
    to: foneLimpo,
    type: 'template',
    template: {
      name: 'hello_world',
      language: { code: 'en_US' }
    }
  };


  const options = {
    method: 'post',
    contentType: 'application/json',
    headers: {
      'Authorization': `Bearer ${ACCESS_TOKEN}`
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  try {
    const response = UrlFetchApp.fetch(URL_META, options);
    const statusCode = response.getResponseCode();
    const respostaTexto = response.getContentText();
    const sucesso = statusCode >= 200 && statusCode < 300;

    LogsService.registrar(
      usuarioLog,
      'WHATSAPP_META_API',
      sucesso ? 'SUCESSO' : 'ERRO',
      sucesso
        ? `Template enviado via Meta API para ${foneLimpo} | Aluno: ${alunoInfo}`
        : `Erro Meta API (${statusCode}) para ${foneLimpo} | Retorno: ${respostaTexto.slice(0, 180)}`,
      tokenLog
    );

    return { enviado: sucesso, status: statusCode, resposta: respostaTexto };
  } catch (erro) {
    LogsService.registrar(
      usuarioLog,
      'WHATSAPP_META_API',
      'ERRO',
      `Falha de rede Meta API para ${foneLimpo} | Erro: ${erro.message}`,
      tokenLog
    );
    return { enviado: false, motivo: erro.message };
  }
}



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

// ==================== POST ====================
function doPost(e) {
  let body = {};
  try {
    body = e?.postData?.contents ? JSON.parse(e.postData.contents) : {};
  } catch (err) {
    return jsonResponse({ success: false, error: 'JSON inválido no corpo da requisição.' });
  }

  const tokenRecebido = e?.parameter?.token || body?.token || '';

  try {
    // 1. Rota pública de LOGIN
    if (body.acao === 'login') {
      const usuarioAutenticado = UsuariosService.autenticar(body.login, body.senha);
      return jsonResponse({
        success: true,
        message: `Bem-vindo, ${usuarioAutenticado.nome}!`,
        data: usuarioAutenticado
      });
    }

    // 2. Validação do token para todas as demais rotas
    const usuarioToken = obterUsuarioAutenticado(e, body);
    if (!usuarioToken) {
      LogsService.registrar(
        body.login || 'desconhecido',
        body.acao || 'POST',
        'NEGADO',
        'Token inválido ou expirado',
        tokenRecebido
      );
      return jsonResponse({ success: false, error: 'Sessão expirada ou token inválido.', authError: true });
    }

    // Valida se o nível de acesso pode executar a ação solicitada
    if (body.acao !== 'logout' && !usuarioTemPermissao(usuarioToken, 'acoes', body.acao)) {
      LogsService.registrar(
        usuarioToken.login,
        body.acao || 'ACAO_POST',
        'NEGADO',
        `Nível "${usuarioToken.nivel_acesso}" sem permissão`,
        tokenRecebido
      );
      return jsonResponse({ success: false, error: 'Você não tem permissão para realizar esta operação.' });
    }

    // No doPost(e) — após validar o token e obter usuarioToken:
    if (body.acao === 'sincronizar_permissoes_erp') {
      return jsonResponse(sincronizarPermissoesBackend(usuarioToken, body.mapa));
    }

    // Sincronização de permissões (somente admin)
    if (body.acao === 'sincronizar_permissoes_erp') {
      return jsonResponse(sincronizarPermissoesBackend(usuarioToken, body.mapa));
    }


    // Sincronização de permissões (somente admin)
    if (body.acao === 'sincronizar_permissoes_erp') {
      return jsonResponse(sincronizarPermissoesBackend(usuarioToken, body.mapa));
    }

    // Valida se o nível de acesso pode executar a ação solicitada
    if (body.acao !== 'logout' && body.acao !== 'validar_senha_sessao' && !usuarioTemPermissao(usuarioToken, 'acoes', body.acao)) {
      LogsService.registrar(
        usuarioToken.login,
        body.acao || 'ACAO_POST',
        'NEGADO',
        `Nível "${usuarioToken.nivel_acesso}" sem permissão`,
        tokenRecebido
      );
      return jsonResponse({
        success: false,
        accessDenied: true,
        error: `Acesso negado à ação "${body.acao}" para o perfil ${usuarioToken.nivel_acesso}.`
      });
    }


    if (!usuarioTemPermissao(usuarioToken, 'acoes', body.acao)) {
      return jsonResponse({
        success: false,
        accessDenied: true,
        error: `Acesso negado à ação "${body.acao}" para o perfil ${usuarioToken.nivel_acesso}.`
      });
    }

    switch (body.acao) {
      case 'logout':
        UsuariosService.revogarToken(usuarioToken.login);
        LogsService.registrar(usuarioToken.login, 'LOGOUT', 'SUCESSO', 'Token revogado e sessão encerrada', tokenRecebido);
        return jsonResponse({ success: true, message: 'Logout realizado com sucesso.' });

      case 'validar_senha_sessao': {
        const validado = UsuariosService.autenticar(usuarioToken.login, body.senha);
        return jsonResponse({ success: Boolean(validado) });
      }


      case 'criar_usuario':
        return jsonResponse({ success: true, ...UsuariosService.criar(body, tokenRecebido) });

      case 'editar_usuario':
        return jsonResponse({ success: true, ...UsuariosService.editar(body, tokenRecebido) });

      case 'excluir_usuario':
        return jsonResponse({
          success: true,
          ...UsuariosService.excluir(body.login, tokenRecebido, usuarioToken.login, body.motivo)
        });

      // No switch (acao) do Code.gs:
      case 'validar_pin_usuario':
        return jsonResponse({
          success: true,
          data: UsuariosService.validarPin(body, tokenRecebido)
        });

      // 2. Adicionar no switch (acao) do doPost no Code.gs (usando a variável do corpo do seu doPost):
      case 'atualizar_meu_perfil':
        return jsonResponse({
          success: true,
          ...UsuariosService.atualizarProprioPerfil(body, usuarioToken, token)
        });


      case 'criar_aluno':
        return jsonResponse({ success: true, ...AlunosService.criar(body, usuarioToken.login, tokenRecebido) });

      case 'editar_aluno':
        return jsonResponse({ success: true, ...AlunosService.editar(body, usuarioToken.login, tokenRecebido) });

      case 'excluir_aluno':
        return jsonResponse({ success: true, ...AlunosService.excluir(body.id, usuarioToken.login, tokenRecebido) });

      case 'criar_ocorrencia':
        return jsonResponse({ success: true, ...OcorrenciasService.criar(body, usuarioToken.login, tokenRecebido) });

      case 'editar_ocorrencia':
        return jsonResponse({ success: true, ...OcorrenciasService.editar(body, usuarioToken.login, tokenRecebido) });

      case 'excluir_ocorrencia':
        return jsonResponse({ success: true, ...OcorrenciasService.excluir(body.id, usuarioToken.login, tokenRecebido, body.motivo) });
      
      case 'registrar_validacao_documento':
        return jsonResponse({ success: true, ...ValidacaoDocumentosService.registrar(body, usuarioToken.login, tokenRecebido) });

      case 'revogar_documento':
        return jsonResponse({
          success: true,
          ...ValidacaoDocumentosService.revogar(body.codigo, body.motivo, usuarioToken.login, tokenRecebido)
      });
      case 'lixeira_restaurar':
        return jsonResponse({ success: true, ...LixeiraService.restaurar(body.id, usuarioToken.login, tokenRecebido) });

      case 'lixeira_excluir_definitivo':
        return jsonResponse({ success: true, ...LixeiraService.excluirDefinitivo(body.id, usuarioToken.login, tokenRecebido) });

      case 'expurgar_lixeira': {
        if (!usuarioTemPermissao(usuarioToken, 'telas', 'lixeira') && !usuarioTemPermissao(usuarioToken, 'telas', 'logs')) {
          LogsService.registrar(usuarioToken.login, 'EXPURGO_LIXEIRA', 'NEGADO', 'Sem permissão para expurgar lixeira', tokenRecebido);
          return jsonResponse({
            success: false,
            accessDenied: true,
            error: 'Acesso negado para executar expurgo.'
          });
        }

        const dias = body?.dias_retencao || 30;
        const resExpurgo = LixeiraService.limparLixeiraExpirada(dias);

        if (resExpurgo.success) {
          LogsService.registrar(
            usuarioToken.login,
            'EXPURGO_LIXEIRA',
            'SUCESSO',
            `Expurgo manual executado (${resExpurgo.removidos} removido(s), retenção ${dias}d)`,
            tokenRecebido
          );
        }

        return jsonResponse(resExpurgo);
      }


      case 'criar_config_relatorio':
        return jsonResponse({ success: true, ...ConfigRelatoriosService.criar(body, usuarioToken.login, tokenRecebido) });

      case 'editar_config_relatorio':
        return jsonResponse({ success: true, ...ConfigRelatoriosService.editar(body, usuarioToken.login, tokenRecebido) });

      case 'excluir_config_relatorio':
        return jsonResponse({
          success: true,
          ...ConfigRelatoriosService.excluir(body.id, usuarioToken.login, tokenRecebido, body.motivo)
        });

      case 'listar_layouts_impressao':
        return responderJson(LayoutsImpressaoService.listar());
      case 'salvar_layout_impressao':
        return responderJson(LayoutsImpressaoService.salvar(dados, usuarioLogin));
      case 'excluir_layout_impressao':
        return responderJson(LayoutsImpressaoService.excluir(dados.id));



      case 'salvar_dados_escola':
        if (!usuarioTemPermissao(usuarioToken, 'telas', 'escola')) {
          LogsService.registrar(usuarioToken.login, 'SALVAR_DADOS_ESCOLA', 'NEGADO', 'Sem permissão para alterar dados da escola', tokenRecebido);
          return jsonResponse({
            success: false,
            accessDenied: true,
            error: 'Acesso negado para alterar dados da escola.'
          });
        }
        return jsonResponse({ success: true, ...EscolaService.salvar(body, usuarioToken.login, tokenRecebido) });

      case 'salvar_sistema_config':
        return jsonResponse({ success: true, ...SistemaConfigService.salvar(body, usuarioToken.login, tokenRecebido) });


      case 'salvar_config_impressao':
        return jsonResponse({ success: true, ...ImpressaoService.salvar(body, usuarioToken.login, tokenRecebido) });

      case 'excluir_config_impressao':
        return jsonResponse({ success: true, ...ImpressaoService.excluir(body.id, usuarioToken.login, tokenRecebido) });

      case 'registrar_log_impressao':
        return jsonResponse({ success: true, ...ImpressaoService.registrarLog(body, usuarioToken.login) });


      case 'limpar_logs':
        return jsonResponse({ success: true, ...SistemaConfigService.limparLogsAntigos(body.dias, usuarioToken.login, tokenRecebido) });


      case 'registrar_log':
        LogsService.registrar(
          body.usuario || usuarioToken.login,
          body.evento,
          body.status,
          body.detalhes,
          tokenRecebido
        );
        return jsonResponse({ success: true, message: 'Log registrado com sucesso.' });

      case 'registrar_frequencia':
        return jsonResponse({ success: true, ...FrequenciaService.salvarLote(body, usuarioToken.login, tokenRecebido) });


      case 'criar_atendimento':
        return jsonResponse({ success: true, ...AtendimentosService.criar(body, usuarioToken.login, tokenRecebido) });

      case 'editar_atendimento':
        return jsonResponse({ success: true, ...AtendimentosService.editar(body, usuarioToken.login, tokenRecebido) });


      case 'importar_alunos_lote':
        return jsonResponse({ success: true, ...ImportacaoService.importarAlunosLote(body, usuarioToken.login, tokenRecebido) });

      case 'remanejar_turma':
        return jsonResponse({ success: true, ...ImportacaoService.remanejarTurmaEmMassa(body, usuarioToken.login, tokenRecebido) });


      default:
        return jsonResponse({ success: false, error: 'Ação não reconhecida.' });
    }

    
  } catch (err) {
    LogsService.registrar(body.login || 'sistema', body.acao || 'ERRO', 'FALHA', err.message, tokenRecebido);
    return jsonResponse({ success: false, error: err.message });
  }
}
