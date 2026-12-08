const PortalResponsavelService = (() => {
  const MAX_TENTATIVAS_MINUTO = 8;

  function normalizarDigitos(valor) {
    return String(valor || '').replace(/\D/g, '');
  }

  function normalizarDataISO(valor) {
    if (!valor) return '';
    if (valor instanceof Date && !isNaN(valor.getTime())) {
      return Utilities.formatDate(valor, CONFIG.TIMEZONE || 'America/Fortaleza', 'yyyy-MM-dd');
    }
    const str = String(valor).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
      return str.slice(0, 10);
    }
    const br = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (br) {
      return `${br[3]}-${br[2]}-${br[1]}`;
    }
    return '';
  }

  function mascararCPF(cpfLimpo) {
    if (cpfLimpo.length !== 11) return '***.***.***-**';
    return `${cpfLimpo.slice(0, 3)}.***.***-${cpfLimpo.slice(9)}`;
  }

  function verificarRateLimit(chaveCliente) {
    const cache = CacheService.getScriptCache();
    const key = `portal_resp_rl_${chaveCliente}`;
    const atual = Number(cache.get(key) || 0);
    if (atual >= MAX_TENTATIVAS_MINUTO) {
      return false;
    }
    cache.put(key, String(atual + 1), 60);
    return true;
  }

  /**
   * Consulta pública somente leitura:
   * Exige CPF do responsável + Data de nascimento do aluno + Código verificador (matrícula ou código de acesso)
   */
  function consultar(params) {
    const cpfInformado = normalizarDigitos(params.cpf);
    const dataNascInformada = normalizarDataISO(params.data_nascimento);
    const codigoInformado = String(params.codigo || '').trim().toUpperCase();

    if (cpfInformado.length !== 11 || !dataNascInformada || !codigoInformado) {
      return jsonResponse({
        success: false,
        error: 'Preencha corretamente o CPF do responsável, a data de nascimento do estudante e o código verificador.'
      });
    }

    if (!verificarRateLimit(cpfInformado)) {
      LogsService.registrar('PORTAL_PUBLICO', 'CONSULTA_RESPONSAVEL_BLOQUEADA', 'ALERTA', `Rate limit atingido para CPF ${mascararCPF(cpfInformado)}`, '');
      return jsonResponse({
        success: false,
        error: 'Muitas tentativas em sequência. Aguarde 1 minuto e tente novamente.'
      });
    }

    const alunos = lerTabelaGenerica(CONFIG.ABAS.ALUNOS || 'alunos');
    const aluno = alunos.find((a) => {
      const status = String(a.status || 'ativo').toLowerCase().trim();
      if (status === 'excluido') return false;

      const cpfResp1 = normalizarDigitos(a.cpf_responsavel || a.responsavel_cpf || '');
      const cpfResp2 = normalizarDigitos(a.cpf_mae || a.cpf_pai || '');
      const cpfAluno = normalizarDigitos(a.cpf || '');
      const cpfBate = (cpfResp1 && cpfResp1 === cpfInformado) ||
                      (cpfResp2 && cpfResp2 === cpfInformado) ||
                      (cpfAluno && cpfAluno === cpfInformado);

      const dataPlanilha = normalizarDataISO(a.data_nascimento || a.nascimento || '');
      const dataBate = dataPlanilha && dataPlanilha === dataNascInformada;

      const matricula = String(a.matricula || '').trim().toUpperCase();
      const codPortal = String(a.codigo_portal || a.codigo_verificador || '').trim().toUpperCase();
      const codigoBate = (codPortal && codPortal === codigoInformado) || (matricula && matricula === codigoInformado);

      return cpfBate && dataBate && codigoBate;
    });

    if (!aluno) {
      LogsService.registrar('PORTAL_PUBLICO', 'CONSULTA_RESPONSAVEL_FALHA', 'AVISO', `Dados não conferem para CPF ${mascararCPF(cpfInformado)} | Código: ${codigoInformado}`, '');
      return jsonResponse({
        success: false,
        error: 'Nenhum estudante localizado com a combinação informada. Verifique os dados junto à secretaria.'
      });
    }

    const matriculaAlvo = String(aluno.matricula || '').trim();

    // 1. Dados da Escola para cabeçalho
    const escolaRows = lerTabelaGenerica(CONFIG.ABAS.ESCOLA || 'escola');
    const escola = escolaRows[0] || { nome: 'Instituição de Ensino' };

    // 2. Frequência consolidada do estudante
    const frequencias = lerTabelaGenerica(CONFIG.ABAS.FREQUENCIAS || 'frequencias')
      .filter((f) => String(f.matricula || '').trim() === matriculaAlvo);

    let totalAulas = frequencias.length;
    let totalFaltas = 0;
    let faltasJustificadas = 0;

    frequencias.forEach((f) => {
      const sit = String(f.status || f.presenca || '').toLowerCase().trim();
      if (sit === 'f' || sit === 'falta' || sit === 'ausente') {
        totalFaltas += 1;
      } else if (sit === 'fj' || sit === 'justificada') {
        faltasJustificadas += 1;
      }
    });

    const presencas = Math.max(0, totalAulas - totalFaltas - faltasJustificadas);
    const percentualPresenca = totalAulas > 0
      ? Number((((presencas + faltasJustificadas) / totalAulas) * 100).toFixed(1))
      : 100;

    // 3. Notas / Boletim (caso exista a aba notas ou boletim)
    const abaNotas = CONFIG.ABAS.NOTAS || 'notas';
    let boletim = [];
    try {
      const notasRaw = lerTabelaGenerica(abaNotas)
        .filter((n) => String(n.matricula || '').trim() === matriculaAlvo);

      boletim = notasRaw.map((n) => ({
        disciplina: n.disciplina || n.componente || '-',
        b1: n.b1 ?? n.bimestre1 ?? '-',
        b2: n.b2 ?? n.bimestre2 ?? '-',
        b3: n.b3 ?? n.bimestre3 ?? '-',
        b4: n.b4 ?? n.bimestre4 ?? '-',
        media: n.media ?? n.media_final ?? '-',
        situacao: n.situacao || 'Cursando'
      }));
    } catch (e) {
      boletim = [];
    }

    // 4. Resumo de Atendimentos / Ocorrências recentes (apenas contagem e datas públicas)
    const ocorrencias = lerTabelaGenerica(CONFIG.ABAS.OCORRENCIAS || 'ocorrencias')
      .filter((o) => String(o.matricula || '').trim() === matriculaAlvo && String(o.status || '').toLowerCase() !== 'excluido')
      .slice(-5)
      .map((o) => ({
        data: normalizarDataISO(o.data || o.data_ocorrencia),
        tipo: o.tipo || 'Registro',
        categoria: o.categoria || o.titulo || 'Acompanhamento Pedagógico'
      }));

    LogsService.registrar('PORTAL_PUBLICO', 'CONSULTA_RESPONSAVEL_OK', 'SUCESSO', `Consulta realizada para matrícula ${matriculaAlvo}`, '');

    return jsonResponse({
      success: true,
      consultado_em: Utilities.formatDate(new Date(), CONFIG.TIMEZONE || 'America/Fortaleza', 'dd/MM/yyyy HH:mm'),
      escola: {
        nome: escola.nome || 'Nexus ERP Escolar',
        telefone: escola.telefone || '',
        logo: escola.logo || ''
      },
      estudante: {
        nome: aluno.nome || '-',
        matricula: matriculaAlvo,
        curso: aluno.curso || '',
        serie: aluno.serie || '-',
        turma: aluno.turma || '-',
        turno: aluno.turno || '-',
        status: aluno.status || 'ativo',
        responsavel: aluno.responsavel_nome || aluno.nome_mae || 'Responsável Legal'
      },
      frequencia: {
        total_registros: totalAulas,
        presencas,
        faltas: totalFaltas,
        justificadas: faltasJustificadas,
        percentual: percentualPresenca
      },
      boletim,
      acompanhamentos: ocorrencias
    });
  }

  return { consultar };
})();
