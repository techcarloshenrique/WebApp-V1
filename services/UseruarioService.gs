const UsuariosService = {
  listar() {
    // Nunca expõe senha, token ou validade na listagem
    return lerTabelaGenerica(CONFIG.ABAS.USUARIOS).map(
      ({ senha, token, token_expira, ...resto }) => resto
    );
  },

  buscarPorLogin(login) {
    if (!login) throw new Error('Parâmetro "login" não informado.');
    const usuarios = lerTabelaGenerica(CONFIG.ABAS.USUARIOS);
    const encontrado = usuarios.find(
      u => String(u.login).toLowerCase() === String(login).toLowerCase()
    );
    if (!encontrado) throw new Error('Usuário não encontrado.');
    return encontrado;
  },

  autenticar(login, senha) {
    if (!login || !senha) {
      throw new Error('Informe usuário e senha.');
    }

    const usuarios = lerTabelaGenerica(CONFIG.ABAS.USUARIOS);
    const user = usuarios.find(
      u => String(u.login).toLowerCase() === String(login).toLowerCase()
    );

    const senhaCriptografada = gerarHashSenha(senha);

    if (!user || String(user.senha) !== senhaCriptografada) {
      LogsService.registrar(login, 'LOGIN', 'NEGADO', 'Usuário ou senha inválidos');
      throw new Error('Usuário ou senha inválidos.');
    }

    if (String(user.status).toLowerCase() !== 'ativo') {
      LogsService.registrar(user.login, 'LOGIN', 'NEGADO', `Usuário bloqueado (status: ${user.status})`);
      throw new Error('Usuário inativo. Contate o administrador.');
    }

    // Gera token exclusivo e calcula data/hora de expiração
    const novoToken = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    const expiraEm = Date.now() + (CONFIG.TOKEN_EXPIRACAO_HORAS * 60 * 60 * 1000);

    // Atualiza dinamicamente apenas as colunas 'token' e 'token_expira'
    const sheet = getSheet(CONFIG.ABAS.USUARIOS);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    const linhaAtual = sheet.getRange(user._row, 1, 1, headers.length).getValues()[0];

    headers.forEach((coluna, idx) => {
      if (coluna === 'token') linhaAtual[idx] = novoToken;
      if (coluna === 'token_expira') linhaAtual[idx] = expiraEm;
    });

    sheet.getRange(user._row, 1, 1, headers.length).setValues([linhaAtual]);

    LogsService.registrar(user.login, 'LOGIN', 'SUCESSO', `Acesso autorizado (${user.nivel_acesso})`, novoToken);

    const { senha: _, _row, token_expira, ...dadosSeguros } = user;
    return {
      ...dadosSeguros,
      token: novoToken,
      token_expira: expiraEm
    };
  },

    validarTokenUsuario(tokenRecebido) {
    if (!tokenRecebido) return null;
    if (CONFIG.API_TOKEN && tokenRecebido === CONFIG.API_TOKEN) {
      return { login: 'api_mestre', nivel_acesso: 'admin' };
    }

    const usuarios = lerTabelaGenerica(CONFIG.ABAS.USUARIOS);
    const user = usuarios.find(u => String(u.token) === String(tokenRecebido));

    if (!user) return null;
    if (String(user.status).toLowerCase() !== 'ativo') return null;

    const agora = Date.now();
    const expiraEm = Number(user.token_expira || 0);

    // 1. Verifica se o token já expirou
    if (expiraEm > 0 && agora > expiraEm) {
      return null;
    }

    // 2. Renovação inteligente: só estende o prazo se faltar menos de 15 minutos (900.000 ms) para vencer
    const janelaRenovacaoMs = 15 * 60 * 1000;
    if (expiraEm > 0 && (expiraEm - agora) < janelaRenovacaoMs) {
      try {
        const novoExpiraEm = agora + (CONFIG.TOKEN_EXPIRACAO_HORAS * 60 * 60 * 1000);
        const sheet = getSheet(CONFIG.ABAS.USUARIOS);
        const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
        const colExpiraIdx = headers.indexOf('token_expira');

        if (colExpiraIdx !== -1 && user._row) {
          sheet.getRange(user._row, colExpiraIdx + 1).setValue(novoExpiraEm);
          user.token_expira = novoExpiraEm;
        }
      } catch (err) {
        // Se falhar a escrita por concorrência, mantém o usuário autenticado nesta requisição
      }
    }

    return user;
  },

  revogarToken(login) {
    if (!login) return;
    try {
      const alvo = this.buscarPorLogin(login);
      const sheet = getSheet(CONFIG.ABAS.USUARIOS);
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const linhaAtual = sheet.getRange(alvo._row, 1, 1, headers.length).getValues()[0];

      headers.forEach((coluna, idx) => {
        if (coluna === 'token' || coluna === 'token_expira') {
          linhaAtual[idx] = '';
        }
      });

      sheet.getRange(alvo._row, 1, 1, headers.length).setValues([linhaAtual]);
    } catch (e) {
      // Ignora se o usuário não existir
    }
  },
  criar(dados, token = '') {
    const { login, nome, cargo, nivel_acesso, status, foto, senha } = dados;
    if (!login || !nome || !senha) {
      throw new Error('Os campos "login", "nome" e "senha" são obrigatórios.');
    }

    const existentes = lerTabelaGenerica(CONFIG.ABAS.USUARIOS);
    if (existentes.some(u => String(u.login).toLowerCase() === String(login).toLowerCase())) {
      LogsService.registrar(login, 'CRIAR_USUARIO', 'ERRO', 'Login já cadastrado', token);
      throw new Error('Este login já está em uso.');
    }

    const sheet = getSheet(CONFIG.ABAS.USUARIOS);
    const matrizHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues();
    const headers = matrizHeaders[0];

    // Garante a criação da coluna 'cargo' caso ainda não exista na planilha
    const temCargo = headers.some(h => String(h).trim().toLowerCase() === 'cargo');
    if (!temCargo) {
      const novaCol = headers.length + 1;
      sheet.getRange(1, novaCol).setValue('cargo').setFontWeight('bold');
      headers.push('cargo');
    }

    const novoRegistro = {
      login,
      nome,
      cargo: String(cargo || dados.funcao || '').trim(),
      nivel_acesso: nivel_acesso || 'usuario',
      status: status || 'ativo',
      foto: foto || '',
      senha: gerarHashSenha(senha),
      token: '',
      token_expira: ''
    };

    const novaLinha = headers.map(coluna => {
      const chave = String(coluna).trim().toLowerCase();
      return novoRegistro[chave] !== undefined ? novoRegistro[chave] : '';
    });

    sheet.appendRow(novaLinha);

    LogsService.registrar(login, 'CRIAR_USUARIO', 'SUCESSO', `Usuário ${nome} criado`, token);
    return { message: 'Usuário criado com sucesso.' };
  },

  editar(dados, token = '') {
    const { login, nome, cargo, nivel_acesso, status, foto, senha } = dados;
    const alvo = this.buscarPorLogin(login);
    const sheet = getSheet(CONFIG.ABAS.USUARIOS);

    const novaSenhaHash = (senha !== undefined && senha !== '')
      ? gerarHashSenha(senha)
      : alvo.senha;

    const matrizHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues();
    const headers = matrizHeaders[0];

    const matrizLinha = sheet.getRange(alvo._row, 1, 1, headers.length).getValues();
    const linhaAtual = matrizLinha[0];

    // Garante a criação da coluna 'cargo' caso ainda não exista na planilha
    const temCargo = headers.some(h => String(h).trim().toLowerCase() === 'cargo');
    if (!temCargo) {
      const novaCol = headers.length + 1;
      sheet.getRange(1, novaCol).setValue('cargo').setFontWeight('bold');
      headers.push('cargo');
      linhaAtual.push('');
    }

    const cargoFinal = cargo !== undefined
      ? String(cargo).trim()
      : (dados.funcao !== undefined ? String(dados.funcao).trim() : (alvo.cargo || ''));

    const atualizacoes = {
      nome: nome !== undefined ? nome : alvo.nome,
      cargo: cargoFinal,
      nivel_acesso: nivel_acesso !== undefined ? nivel_acesso : alvo.nivel_acesso,
      status: status !== undefined ? status : alvo.status,
      foto: foto !== undefined ? foto : alvo.foto,
      senha: novaSenhaHash
    };

    headers.forEach((coluna, idx) => {
      const chave = String(coluna).trim().toLowerCase();
      if (chave !== 'login' && chave !== 'token' && chave !== 'token_expira' && atualizacoes[chave] !== undefined) {
        linhaAtual[idx] = atualizacoes[chave];
      }
    });

    sheet.getRange(alvo._row, 1, 1, headers.length).setValues([linhaAtual]);

    LogsService.registrar(login, 'EDITAR_USUARIO', 'SUCESSO', 'Dados atualizados', token);
    return { message: 'Usuário atualizado com sucesso.' };
  },


    excluir(login, token = '', usuarioLogado = 'admin', motivo = 'Exclusão de usuário') {
    const loginLimpo = String(login || '').trim();
    if (!loginLimpo) {
      throw new Error('Login do usuário não informado.');
    }

    if (loginLimpo.toLowerCase() === 'admin') {
      throw new Error('O usuário administrador principal não pode ser excluído.');
    }

    const nomeAba = (CONFIG && CONFIG.ABAS && CONFIG.ABAS.USUARIOS)
      ? CONFIG.ABAS.USUARIOS
      : 'usuarios';

    const { registroExcluido } = LixeiraService.excluirComQuarentena({
      aba: nomeAba,
      entidade: 'Usuário',
      campoChave: 'login',
      valorChave: loginLimpo,
      usuarioLogado,
      motivo,
      token
    });

    LogsService.registrar(
      usuarioLogado,
      'EXCLUIR_USUARIO',
      'SUCESSO',
      `Usuário "${registroExcluido.nome || loginLimpo}" (${loginLimpo}) movido para a lixeira`,
      token
    );

    return { message: 'Usuário movido para a lixeira com sucesso!' };
  }

};
