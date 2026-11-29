function preencherBaseDeclaracao(gerarCorpoFn) {
  const raw = localStorage.getItem('erp_print_declaracao_payload');
  if (!raw) return;

  const payload = JSON.parse(raw);
  const a = payload.aluno || {};
  const obs = String(payload.observacao || '').trim();
  const emissor = payload.emissor || '';
  const esc = payload.escola || JSON.parse(localStorage.getItem('erp_escola') || 'null');

  const agora = new Date();
  const anoAtual = agora.getFullYear();
  const meses = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
  ];
  const dataExtenso = `${agora.getDate()} de ${meses.at(agora.getMonth())} de ${anoAtual}`;

  // 1. Preenche Cabeçalho da Escola
  let cidadeUf = 'Fortaleza - CE';
  if (esc && esc.nome) {
    document.getElementById('esc-nome').textContent = esc.nome;
    document.getElementById('esc-sub').textContent = esc.subtitulo || '';
    document.getElementById('esc-end').textContent = esc.endereco || '';

    const emailEsc = esc.email || esc['e-mail'] || '';
    const partesContato = [
      esc.cnpj ? `<strong>CNPJ:</strong> ${esc.cnpj}` : '',
      esc.inep ? `<strong>INEP:</strong> ${esc.inep}` : '',
      esc.telefone ? `Tel: ${esc.telefone}` : '',
      emailEsc
    ].filter(Boolean);
    document.getElementById('esc-contato').innerHTML = partesContato.join(' &nbsp;•&nbsp; ');

    const matchCidade = String(esc.endereco || '').match(/([A-Za-zÀ-ÿ\s]+-\s*[A-Z]{2})/);
    if (matchCidade) cidadeUf = matchCidade.at(1).trim();

    if (esc.logo && (esc.logo.startsWith('http') || esc.logo.startsWith('data:image'))) {
      const logoEl = document.querySelector('.school-logo');
      if (logoEl) {
        logoEl.style.background = '#ffffff';
        logoEl.style.border = '1px solid #cbd5e1';
        logoEl.innerHTML = `<img src="${esc.logo}" alt="Logo" style="width:100%; height:100%; object-fit:contain; padding:4px;">`;
      }
    }
  }

  // 2. Variáveis formatadas do aluno para o texto específico do arquivo
  const dadosFormatados = {
    anoAtual,
    nomeAluno: `<strong>${(a.nome || 'ESTUDANTE NÃO INFORMADO').toUpperCase()}</strong>`,
    docCpf: a.cpf ? `, inscrito(a) no CPF sob o nº <strong>${a.cpf}</strong>` : '',
    docMat: a.matricula ? `, matrícula nº <strong>${a.matricula}</strong>` : '',
    serieTurma: [a.serie, a.turma ? `Turma ${a.turma}` : ''].filter(Boolean).join(' - ') || 'série/turma regular',
    cursoStr: a.curso ? ` do curso de <strong>${a.curso}</strong>` : '',
    turnoStr: a.turno ? `, no turno <strong>${a.turno}</strong>` : ''
  };

  // 3. Injeta o texto específico daquele arquivo HTML
  document.getElementById('decl-corpo').innerHTML = gerarCorpoFn(a, dadosFormatados);

  document.title = `${document.getElementById('decl-titulo').textContent} - ${a.nome || 'Estudante'}`;
  document.getElementById('decl-local-data').textContent = `${cidadeUf}, ${dataExtenso}.`;
  document.getElementById('doc-emissao-rodape').textContent = agora.toLocaleString('pt-BR');
  document.getElementById('doc-codigo').textContent = 'DECL-' + agora.getTime().toString().slice(-6);

  if (emissor) {
    document.getElementById('decl-emissor').textContent = `Emitido por: ${emissor}`;
  }

  if (obs) {
    document.getElementById('decl-obs-wrap').style.display = 'block';
    document.getElementById('decl-obs').textContent = obs;
  }

  setTimeout(() => window.print(), 300);
}
