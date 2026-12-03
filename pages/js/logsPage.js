const LogsPage = (() => {
  let todosLogs = [];
  let logsFiltrados = [];
  let paginaAtual = 1;
  let itensPorPagina = 15;
  let carregamentoInicialFeito = false;

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function obterEvento(log) {
    return String(log.acao || log.evento || '').trim();
  }

  function obterDataHora(log) {
    return String(log.timestamp || log.data_hora || log.data || '').trim();
  }

  function extrairIP(detalhes) {
    const match = String(detalhes || '').match(/IP:\s*([0-9a-fA-F.:]+)/i);
    return match ? match[1] : null;
  }


  function init() {
    carregamentoInicialFeito = false;
    paginaAtual = 1;
    const select = document.getElementById('logs-itens-pagina');
    if (select) itensPorPagina = Number(select.value || 15);
    verificarPermissaoAdmin();

    carregarLista(true, false);
  }

  function verificarPermissaoAdmin() {
    let nivel = '';
    if (typeof USUARIO_ATUAL !== 'undefined' && USUARIO_ATUAL?.nivel_acesso) {
      nivel = String(USUARIO_ATUAL.nivel_acesso).toLowerCase().trim();
    } else {
      try {
        const salvo = JSON.parse(localStorage.getItem('usuario_logado') || 'null');
        nivel = String(salvo?.nivel_acesso || '').toLowerCase().trim();
      } catch (e) {}
    }

    const btnLimpar = document.getElementById('btn-logs-limpar');
    if (btnLimpar) {
      btnLimpar.style.display = nivel === 'admin' ? 'inline-flex' : 'none';
    }
  }

    function renderizarSkeletonKPIs() {
    if (typeof TableSkeleton !== 'undefined' && TableSkeleton.initStyles) {
      TableSkeleton.initStyles();
    }

    ['log-kpi-total', 'log-kpi-sucesso', 'log-kpi-negados', 'log-kpi-ips'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.innerHTML = '<span class="erp-skeleton-box" style="width: 58px; height: 26px; display: inline-block; border-radius: 6px;"></span>';
      }
    });
  }

  function animarContador(idElemento, valorFinal, duracao = 550) {
    const el = document.getElementById(idElemento);
    if (!el) return;

    const destino = Number(valorFinal) || 0;
    if (destino === 0) {
      el.textContent = '0';
      return;
    }

    const inicio = performance.now();

    function atualizarFrame(agora) {
      const progresso = Math.min((agora - inicio) / duracao, 1);
      // Curva easeOutQuart para desacelerar suavemente ao chegar no número final
      const suavizado = 1 - Math.pow(1 - progresso, 4);
      const atual = Math.round(destino * suavizado);

      el.textContent = atual;

      if (progresso < 1) {
        requestAnimationFrame(atualizarFrame);
      } else {
        el.textContent = destino;
      }
    }

    requestAnimationFrame(atualizarFrame);
  }



  async function carregarLista(forcar = false, isManual = false) {
    const tbody = document.getElementById('logs-tbody');
    if (!tbody) return;

    const isPrimeiroAcesso = !carregamentoInicialFeito;

    // 1. Overlay bloqueia a tela APENAS no primeiro carregamento (F5)
    if (isPrimeiroAcesso && typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Carregando auditoria de logs...');
    }

    // 2. Trava e anima o botão Atualizar APENAS no clique manual
    if (isManual && typeof ButtonManager !== 'undefined') {
      ButtonManager.loading('btn-logs-atualizar', 'Atualizando...');
    }

    // 3. Dispara os skeletons nos 4 cards de KPIs e na tabela
    renderizarSkeletonKPIs();

    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('logs-tbody', itensPorPagina || 15, ['short', 'short', 'badge', 'badge', 'text']);
    }

    try {
      const res = await erpApiGet({ recurso: 'logs', pagina: 1, itensPorPagina: 3000 });

      if (!res || !res.success) {
        if (!res?.authError && typeof Toast !== 'undefined') {
          Toast.erro('Erro ao Listar', res?.error || 'Falha ao carregar logs.');
        }

        ['log-kpi-total', 'log-kpi-sucesso', 'log-kpi-negados', 'log-kpi-ips'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.textContent = '0';
        });

        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#ef4444; padding:20px;">Erro ao carregar registros de auditoria.</td></tr>';

        if (isManual && typeof ButtonManager !== 'undefined') {
          ButtonManager.feedback('btn-logs-atualizar', { tipo: 'error', texto: 'Falhou', duracao: 1600 });
        }
        return;
      }

      // Suporta tanto o novo retorno paginado (res.itens) quanto o antigo (res.data)
      const listaBruta = Array.isArray(res.itens)
        ? res.itens
        : Array.isArray(res.data)
          ? res.data
          : [];

      todosLogs = listaBruta;
      popularSelectEventos(todosLogs);
      aplicarFiltros();

      // 4. Restaura o botão Atualizar imediatamente ao concluir
      if (isManual && typeof ButtonManager !== 'undefined') {
        ButtonManager.reset('btn-logs-atualizar');
      }
    } catch (err) {
      if (typeof Toast !== 'undefined') {
        Toast.erro('Erro de Conexão', 'Não foi possível buscar os logs do servidor.');
      }

      ['log-kpi-total', 'log-kpi-sucesso', 'log-kpi-negados', 'log-kpi-ips'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = '0';
      });

      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#ef4444; padding:20px;">Falha de conexão com o servidor.</td></tr>';

      if (isManual && typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-logs-atualizar', { tipo: 'error', texto: 'Falhou', duracao: 1600 });
      }
    } finally {
      if (isPrimeiroAcesso) {
        carregamentoInicialFeito = true;
        if (typeof LoadingOverlay !== 'undefined') {
          LoadingOverlay.ocultar();
        }
      }
    }
  }


  function popularSelectEventos(lista) {
    const select = document.getElementById('log-filtro-evento');
    if (!select) return;

    const valorAtual = select.value;
    const eventosUnicos = [...new Set(lista.map(l => obterEvento(l).toUpperCase()).filter(Boolean))].sort();

    select.innerHTML = '<option value="">Todos os Eventos</option>' +
      eventosUnicos.map(ev => `<option value="${escapeHTML(ev)}">${escapeHTML(ev)}</option>`).join('');

    select.value = valorAtual;
  }

  function popularSelectEventos(lista) {
    const select = document.getElementById('log-filtro-evento');
    if (!select) return;

    const valorAtual = select.value;
    const eventosUnicos = [...new Set(lista.map(l => obterEvento(l).toUpperCase()).filter(Boolean))].sort();

    select.innerHTML = '<option value="">Todos os Eventos</option>' +
      eventosUnicos.map(ev => `<option value="${escapeHTML(ev)}">${escapeHTML(ev)}</option>`).join('');

    select.value = valorAtual;
  }

  function atualizarKPIsEAlertas(lista) {
    const total = lista.length;
    const loginsSucesso = lista.filter(l => obterEvento(l).toUpperCase() === 'LOGIN' && String(l.status).toUpperCase() === 'SUCESSO').length;
    const loginsNegados = lista.filter(l => obterEvento(l).toUpperCase() === 'LOGIN' && String(l.status).toUpperCase() !== 'SUCESSO').length;

    const ipsSet = new Set();
    const ipsPorUsuario = {};

    lista.forEach((l) => {
      const ip = extrairIP(l.detalhes);
      if (ip && ip !== 'Não' && ip !== 'N/D') {
        ipsSet.add(ip);
        const usr = String(l.usuario || '').toLowerCase().trim();
        if (usr && obterEvento(l).toUpperCase() === 'LOGIN') {
          if (!ipsPorUsuario[usr]) ipsPorUsuario[usr] = new Set();
          ipsPorUsuario[usr].add(ip);
        }
      }
    });

    const usuariosMultiIP = Object.entries(ipsPorUsuario)
      .filter(([, setIps]) => setIps.size > 1)
      .map(([usr, setIps]) => `<strong>${escapeHTML(usr)}</strong> (${setIps.size} IPs)`);

      animarContador('log-kpi-total', total);
      animarContador('log-kpi-sucesso', loginsSucesso);
      animarContador('log-kpi-negados', loginsNegados);
      animarContador('log-kpi-ips', ipsSet.size);


    const alertaEl = document.getElementById('log-alerta-seguranca');
    if (!alertaEl) return;

    const avisos = [];
    if (loginsNegados > 0) {
      avisos.push(`🚨 <strong>${loginsNegados} tentativa(s) de login negada(s)</strong> detectada(s) nos registros atuais.`);
    }
    if (usuariosMultiIP.length > 0) {
      avisos.push(`🌐 <strong>Acessos de múltiplos IPs:</strong> ${usuariosMultiIP.join(', ')}.`);
    }

    if (avisos.length > 0) {
      alertaEl.style.display = 'block';
      alertaEl.innerHTML = avisos.map(a => `<div style="font-size:0.88rem; color:var(--erp-text); margin:2px 0;">${a}</div>`).join('');
    } else {
      alertaEl.style.display = 'none';
    }
  }

  function normalizarDataParaISO(dataStr) {
    // 1. Converte primeiro para o horário local no formato "dd/mm/yyyy - hh:mm:ss"
    const formatadaBR = formatarDataHoraBR(dataStr);
    if (!formatadaBR || formatadaBR === '-') return '';

    // 2. Extrai "dd/mm/yyyy" antes do " - " e inverte para "yyyy-mm-dd" (padrão do input type="date")
    const parteData = formatadaBR.split(' - ').at(0).trim();
    if (parteData.includes('/')) {
      const [dia, mes, ano] = parteData.split('/');
      if (ano && mes && dia) {
        return `${ano}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;
      }
    }

    return parteData;
  }


  function aplicarFiltros() {
    const busca = (document.getElementById('log-filtro-busca')?.value || '').toLowerCase().trim();
    const evento = (document.getElementById('log-filtro-evento')?.value || '').toUpperCase().trim();
    const status = (document.getElementById('log-filtro-status')?.value || '').toUpperCase().trim();
    const dataFiltro = (document.getElementById('log-filtro-data')?.value || '').trim();

    logsFiltrados = todosLogs.filter((l) => {
      const evLog = obterEvento(l).toUpperCase();
      const stLog = String(l.status || '').toUpperCase().trim();
      const dataLogISO = normalizarDataParaISO(obterDataHora(l));

      const matchBusca = !busca ||
        String(l.usuario || '').toLowerCase().includes(busca) ||
        evLog.toLowerCase().includes(busca) ||
        String(l.detalhes || '').toLowerCase().includes(busca);

      const matchEvento = !evento || evLog === evento;
      const matchStatus = !status || stLog === status;
      const matchData = !dataFiltro || dataLogISO === dataFiltro;

      return matchBusca && matchEvento && matchStatus && matchData;
    });

    paginaAtual = 1;
    atualizarKPIsEAlertas(logsFiltrados);
    renderizarTabela();
  }


  function limparFiltros() {
    ['log-filtro-busca', 'log-filtro-evento', 'log-filtro-status', 'log-filtro-data'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    aplicarFiltros();
  }

  function formatarDetalhesHTML(detalhesRaw) {
    const texto = String(detalhesRaw || '').trim();
    if (!texto) return '-';

    // Separa a mensagem principal dos metadados técnicos ("Mensagem • IP: ... | Nav: ...")
    const partes = texto.split('•');
    const mensagemPrincipal = escapeHTML(partes.at(0).trim());

    if (partes.length === 1) {
      return `<span>${mensagemPrincipal}</span>`;
    }

    const metaItens = partes.slice(1).join('•').split('|').map(s => s.trim()).filter(Boolean);
    const badgesHtml = metaItens.map(item => {
      let estilo = 'background:var(--erp-control-bg); color:var(--erp-text); border:1px solid var(--erp-border);';
      if (item.startsWith('IP:')) {
        estilo = 'background:rgba(37,99,235,0.12); color:var(--erp-primary); border:1px solid rgba(37,99,235,0.25); font-family:monospace;';
      }
      return `<span style="display:inline-block; font-size:0.74rem; padding:2px 7px; border-radius:6px; margin:3px 4px 0 0; ${estilo}">${escapeHTML(item)}</span>`;
    }).join('');

    return `
      <div style="font-weight:500; margin-bottom:2px;">${mensagemPrincipal}</div>
      <div>${badgesHtml}</div>
    `;
  }

  function renderizarTabela() {
    const tbody = document.getElementById('logs-tbody');
    if (!tbody) return;

    const totalRegistros = logsFiltrados.length;
    const totalPaginas = Math.max(1, Math.ceil(totalRegistros / itensPorPagina));
    if (paginaAtual > totalPaginas) paginaAtual = totalPaginas;

    const inicio = (paginaAtual - 1) * itensPorPagina;
    const fatia = logsFiltrados.slice(inicio, inicio + itensPorPagina);

    if (!fatia.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--erp-muted); padding:22px;">Nenhum registro de auditoria encontrado para os filtros aplicados.</td></tr>';
    } else {
      tbody.innerHTML = fatia.map((l) => {
        const dataHoraTexto = formatarDataHoraBR(obterDataHora(l));

        const evento = (obterEvento(l) || '-').toUpperCase();
        const status = String(l.status || '-').toUpperCase();
        const isNegado = status === 'NEGADO' || status === 'ERRO' || status === 'FALHA';
        const isExclusao = evento.includes('EXCLUIR');

        let rowStyle = '';
        if (isNegado) rowStyle = 'background: rgba(239, 68, 68, 0.08);';
        else if (isExclusao) rowStyle = 'background: rgba(245, 158, 11, 0.07);';

        const badgeStatusClass = status === 'SUCESSO' ? 'ativo' : 'inativo';

        let badgeEventoStyle = 'background:var(--erp-control-bg); color:var(--erp-text); border:1px solid var(--erp-border);';
        if (evento === 'LOGIN') badgeEventoStyle = 'background:rgba(37,99,235,0.14); color:var(--erp-primary);';
        else if (isExclusao) badgeEventoStyle = 'background:rgba(239,68,68,0.14); color:#ef4444;';

        return `
          <tr style="${rowStyle}">
            <td style="white-space:nowrap; font-size:0.84rem;">${escapeHTML(dataHoraTexto)}</td>
            <td><strong>${escapeHTML(l.usuario || 'sistema')}</strong></td>
            <td><span class="erp-badge" style="${badgeEventoStyle}">${escapeHTML(evento)}</span></td>
            <td><span class="erp-badge ${badgeStatusClass}">${escapeHTML(status)}</span></td>
            <td style="max-width:440px; white-space:normal;">${formatarDetalhesHTML(l.detalhes)}</td>
          </tr>
        `;

      }).join('');
    }

    const de = totalRegistros === 0 ? 0 : inicio + 1;
    const ate = Math.min(inicio + fatia.length, totalRegistros);

    const infoEl = document.getElementById('logs-paginacao-info');
    if (infoEl) infoEl.textContent = `Exibindo ${de}–${ate} de ${totalRegistros} registros`;

    const pagEl = document.getElementById('logs-pagina-atual');
    if (pagEl) pagEl.textContent = `Página ${paginaAtual} de ${totalPaginas}`;

    ['logs-btn-first', 'logs-btn-prev'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual <= 1;
    });
    ['logs-btn-next', 'logs-btn-last'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual >= totalPaginas;
    });
  }

  function alterarTamanhoPagina() {
    itensPorPagina = Number(document.getElementById('logs-itens-pagina')?.value || 15);
    paginaAtual = 1;
    renderizarTabela();
  }

  function mudarPagina(destino) {
    const totalPaginas = Math.max(1, Math.ceil(logsFiltrados.length / itensPorPagina));
    let nova = paginaAtual;

    if (destino === 'prev') nova = paginaAtual - 1;
    else if (destino === 'next') nova = paginaAtual + 1;
    else if (destino === 'last') nova = totalPaginas;
    else nova = Number(destino);

    if (nova < 1 || nova > totalPaginas || nova === paginaAtual) return;
    paginaAtual = nova;
    renderizarTabela();
  }

  function formatarDataHoraBR(valor) {
    const str = String(valor || '').trim();
    if (!str) return '-';

    // 1. Formato brasileiro já vindo da planilha: "29/11/2026 23:32:13"
    const matchBR = str.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[\s-]+(\d{2}:\d{2}(?::\d{2})?))?/);
    if (matchBR) {
      const [, dia, mes, ano, hora] = matchBR;
      return hora ? `${dia}/${mes}/${ano} - ${hora}` : `${dia}/${mes}/${ano}`;
    }

    // 2. Formato americano/SQL vindo como texto: "2026-11-29 23:32:13"
    const matchSQL = str.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)$/);
    if (matchSQL) {
      const [, ano, mes, dia, hora] = matchSQL;
      return `${dia}/${mes}/${ano} - ${hora}`;
    }

    // 3. Formato ISO ("2026-11-30T02:32:13.000Z") ou Date string ("Sun Nov 29 2026...")
    const dt = new Date(str);
    if (!isNaN(dt.getTime())) {
      const pad = (n) => String(n).padStart(2, '0');
      const dia = pad(dt.getDate());
      const mes = pad(dt.getMonth() + 1);
      const ano = dt.getFullYear();
      const hora = pad(dt.getHours());
      const min = pad(dt.getMinutes());
      const seg = pad(dt.getSeconds());
      return `${dia}/${mes}/${ano} - ${hora}:${min}:${seg}`;
    }

    return str;
  }

    async function limparLogs() {
    const confirmou = await ModalAlert.confirmar(
      'Limpar Histórico de Auditoria',
      'Deseja realmente apagar todos os registros anteriores da tabela de logs? Um novo registro desta limpeza será gravado automaticamente.',
      'Sim, limpar tudo',
      'Cancelar'
    );

    if (!confirmou) return;

    if (typeof ButtonManager !== 'undefined') {
      ButtonManager.loading('btn-logs-limpar', 'Limpando...');
    }

    try {
      const res = await erpApiPost({ acao: 'limpar_logs' });

      if (!res || !res.success) {
        if (typeof ButtonManager !== 'undefined') {
          ButtonManager.feedback('btn-logs-limpar', { tipo: 'error', texto: 'Erro', duracao: 1600 });
        }
        if (!res?.authError && typeof Toast !== 'undefined') {
          Toast.erro('Acesso Negado ou Erro', res?.error || 'Não foi possível limpar os logs.');
        }
        return;
      }

      if (typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-logs-limpar', { tipo: 'success', texto: 'Limpo!', duracao: 1200 });
      }

      if (typeof Toast !== 'undefined') {
        Toast.sucesso('Auditoria Limpa', res.message || 'Registros removidos com sucesso.');
      }

      // Recarrega a lista para exibir o novo registro "LIMPAR_LOGS" criado pelo servidor
      await carregarLista(true, false);
    } catch (err) {
      if (typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-logs-limpar', { tipo: 'error', texto: 'Falha', duracao: 1600 });
      }
      if (typeof Toast !== 'undefined') {
        Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      }
    }
  }


  return {
    init,
    carregarLista,
    aplicarFiltros,
    limparFiltros,
    alterarTamanhoPagina,
    mudarPagina,
    limparLogs
  };
})();
