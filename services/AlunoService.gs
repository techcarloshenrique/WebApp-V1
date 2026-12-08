const AlunosService = {
  listar(params = {}) {
    const pagina = Math.max(1, parseInt(params.pagina, 10) || 1);
    const itensPorPagina = Math.max(1, parseInt(params.itensPorPagina, 10) || 10);
    const busca = (params.busca || '').toLowerCase().trim();
    const status = (params.status || '').toLowerCase().trim();
    const turno = (params.turno || '').toLowerCase().trim();

    // Verifica se a aba está vazia (apenas o cabeçalho na linha 1)
    const sheet = getSheet(CONFIG.ABAS.ALUNOS);
    if (!sheet || sheet.getLastRow() <= 1) {
      return {
        data: [],
        total: 0,
        paginaAtual: 1,
        totalPaginas: 1
      };
    }

    let todos = lerTabelaGenerica(CONFIG.ABAS.ALUNOS).reverse();

    if (busca || status || turno) {
      todos = todos.filter((item) => {
        const matchTexto = !busca ||
          String(item.nome || '').toLowerCase().includes(busca) ||
          String(item.matricula || '').toLowerCase().includes(busca) ||
          String(item.cpf || '').toLowerCase().includes(busca) ||
          String(item.curso || '').toLowerCase().includes(busca) ||
          String(item.serie || '').toLowerCase().includes(busca) ||
          String(item.turma || '').toLowerCase().includes(busca);

        const matchStatus = !status || String(item.status || '').toLowerCase() === status;
        const matchTurno = !turno || String(item.turno || '').toLowerCase() === turno;
        
        return matchTexto && matchStatus && matchTurno;
      });
    }

    const total = todos.length;
    const totalPaginas = Math.max(1, Math.ceil(total / itensPorPagina));
    const paginaSegura = Math.min(pagina, totalPaginas);
    const inicio = (paginaSegura - 1) * itensPorPagina;

    return {
      data: todos.slice(inicio, inicio + itensPorPagina),
      total,
      paginaAtual: paginaSegura,
      totalPaginas
    };
  },

  buscarPorId(id) {
    if (!id) throw new Error('ID do aluno não informado.');
    const alunos = lerTabelaGenerica(CONFIG.ABAS.ALUNOS);
    const encontrado = alunos.find(a => String(a.id) === String(id));
    if (!encontrado) throw new Error('Aluno não encontrado.');
    return encontrado;
  },

  criar(dados, usuarioLogado = 'sistema', token = '') {
    const { nome, matricula, cpf, email, telefone, curso, serie, turma, turno, status } = dados;
    if (!nome || !matricula) {
      throw new Error('Os campos "Nome" e "Matrícula" são obrigatórios.');
    }

    const existentes = lerTabelaGenerica(CONFIG.ABAS.ALUNOS);
    if (existentes.some(a => String(a.matricula).toLowerCase() === String(matricula).toLowerCase())) {
      throw new Error('Já existe um aluno cadastrado com esta matrícula.');
    }

    const sheet = getSheet(CONFIG.ABAS.ALUNOS);

    // Só verifica duplicidade se já existir pelo menos 1 aluno cadastrado
    if (sheet.getLastRow() > 1) {
      const existentes = lerTabelaGenerica(CONFIG.ABAS.LOGS);
       if (existentes.some(a => String(a.matricula).toLowerCase() === String(matricula).toLowerCase())) {
      throw new Error('Já existe um aluno cadastrado com esta matrícula.');
      }
    }

    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    const novoId = 'ALU-' + Date.now().toString().slice(-6);
    const dataCadastro = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');

    const registro = {
      id: novoId,
      nome: nome.trim(),
      matricula: String(matricula).trim(),
      cpf: cpf || '',
      email: email || '',
      telefone: telefone || '',
      curso: curso || '',
      serie: serie || '',
      turma: turma || '',
      turno: turno || '',
      status: status || 'ativo',
      data_cadastro: dataCadastro
    };

    const novaLinha = headers.map(col => registro[col] !== undefined ? registro[col] : '');
    sheet.appendRow(novaLinha);

    LogsService.registrar(usuarioLogado, 'CRIAR_ALUNO', 'SUCESSO', `Aluno ${nome} (${matricula}) cadastrado`, token);
    return { message: 'Aluno cadastrado com sucesso!' };
  },

  editar(dados, usuarioLogado = 'sistema', token = '') {
    const { id, matricula_original, nome, matricula, cpf, email, telefone, curso, serie, turma, turno, status } = dados;
    const sheet = getSheet(CONFIG.ABAS.ALUNOS);
    const todosDados = sheet.getDataRange().getValues();
    const headers = todosDados.at(0).map(h => String(h).trim());

    let alvo = null;
    if (id) {
      try {
        alvo = this.buscarPorId(id);
      } catch (e) {
        alvo = null;
      }
    }

    // Fallback: se o registro da planilha não tinha ID, localiza pela matrícula original
    if (!alvo && matricula_original) {
      const colMat = headers.indexOf('matricula');
      if (colMat !== -1) {
        for (let i = 1; i < todosDados.length; i++) {
          if (String(todosDados.at(i).at(colMat)).trim() === String(matricula_original).trim()) {
            alvo = { _row: i + 1 };
            headers.forEach((h, idx) => {
              alvo[h] = todosDados.at(i).at(idx);
            });
            break;
          }
        }
      }
    }

    if (!alvo || !alvo._row) {
      throw new Error('Aluno não encontrado para edição.');
    }

    const novaMatricula = matricula !== undefined ? String(matricula).trim() : String(alvo.matricula || '').trim();

    // Verifica se outra linha (diferente de alvo._row) já usa essa matrícula
    const colMat = headers.indexOf('matricula');
    if (colMat !== -1 && novaMatricula) {
      for (let i = 1; i < todosDados.length; i++) {
        if ((i + 1) === alvo._row) continue;
        const matLinha = String(todosDados.at(i).at(colMat) || '').trim();
        if (matLinha && matLinha.toLowerCase() === novaMatricula.toLowerCase()) {
          throw new Error('Já existe outro aluno cadastrado com esta matrícula.');
        }
      }
    }

    const linhaAtual = sheet.getRange(alvo._row, 1, 1, headers.length).getValues().at(0);
    const idFinal = String(alvo.id || id || ('AL-' + new Date().getTime())).trim();

    const atualizacoes = {
      id: idFinal,
      nome: nome !== undefined ? String(nome).trim() : alvo.nome,
      matricula: novaMatricula,
      cpf: cpf !== undefined ? cpf : alvo.cpf,
      email: email !== undefined ? email : alvo.email,
      telefone: telefone !== undefined ? telefone : alvo.telefone,
      curso: curso !== undefined ? curso : alvo.curso,
      serie: serie !== undefined ? serie : alvo.serie,
      turma: turma !== undefined ? turma : alvo.turma,
      turno: turno !== undefined ? turno : alvo.turno,
      status: status !== undefined ? status : alvo.status
    };

    headers.forEach((col, idx) => {
      if (col === 'id' && !linhaAtual.at(idx)) {
        linhaAtual[idx] = idFinal;
      } else if (col !== 'id' && col !== 'data_cadastro' && atualizacoes[col] !== undefined) {
        linhaAtual[idx] = atualizacoes[col];
      }
    });

    sheet.getRange(alvo._row, 1, 1, headers.length).setValues([linhaAtual]);

    LogsService.registrar(usuarioLogado, 'EDITAR_ALUNO', 'SUCESSO', `Aluno ${atualizacoes.nome} atualizado`, token);
    return { message: 'Dados do aluno atualizados com sucesso!', id: idFinal };
  },

  excluir(id, usuarioLogado = 'sistema', token = '') {
    const alvo = this.buscarPorId(id);
    const sheet = getSheet(CONFIG.ABAS.ALUNOS);
    sheet.deleteRow(alvo._row);

    LogsService.registrar(usuarioLogado, 'EXCLUIR_ALUNO', 'SUCESSO', `Aluno ${alvo.nome} removido`, token);
    return { message: 'Aluno excluído com sucesso!' };
  }
};

