/**
 * Nexus ERP - PrintLayoutRenderer.js
 * Renderiza e substitui cabeçalhos e rodapés configuráveis nas folhas de impressão.
 */
window.PrintLayoutRenderer = window.PrintLayoutRenderer || (() => {
  const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function obterDadosEscola(payload = {}) {
    const base = {
      nome_escola: document.getElementById('esc-nome')?.textContent?.trim(),
      modalidades: document.getElementById('esc-sub')?.textContent?.trim(),
      endereco: document.getElementById('esc-end')?.textContent?.trim(),
      contatoHtml: document.getElementById('esc-contato')?.innerHTML?.trim()
    };
    if (payload?.escola && typeof payload.escola === 'object') return { ...base, ...payload.escola };
    if (window.DADOS_ESCOLA && typeof window.DADOS_ESCOLA === 'object') return { ...base, ...window.DADOS_ESCOLA };

    for (const chave of ['erp_sistema_config_filtros_alunos', 'erp_sistema_config', 'erp_dados_escola']) {
      try {
        const raw = sessionStorage.getItem(chave) || localStorage.getItem(chave);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const obj = parsed?.data || parsed || {};
        return {
          ...base,
          nome_escola: obj.escola_nome || obj.nome_escola || base.nome_escola,
          modalidades: obj.escola_modalidades || obj.modalidades || base.modalidades,
          endereco: obj.escola_endereco || obj.endereco || base.endereco,
          cnpj: obj.escola_cnpj || obj.cnpj || '',
          inep: obj.escola_inep || obj.inep || '',
          telefone: obj.escola_telefone || obj.telefone || '',
          logo: obj.escola_logo || obj.logo || obj.brasao || ''
        };
      } catch (_) {}
    }
    return base;
  }

  function formatarDataHora(iso) {
    const dt = iso ? new Date(iso) : new Date();
    return Number.isNaN(dt.getTime()) ? '' : dt.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }

  function buscarLayoutCustom(valor) {
    if (!String(valor || '').startsWith('custom:')) return null;
    const id = String(valor).slice(7).trim();
    try {
      const lista = window.NEXUS_LAYOUTS_IMPRESSAO || JSON.parse(localStorage.getItem('erp_layouts_impressao_custom') || '[]');
      return Array.isArray(lista) ? lista.find((l) => String(l.id) === id) : null;
    } catch (_) { return null; }
  }

  function montarHtmlCustom(tipo, cfg = {}, payload = {}) {
    const escola = obterDadosEscola(payload);
    const meta = payload?._metaImpressao || {};
    const bordas = { solida: '2px solid #0f172a', dupla: '4px double #0f172a', tracejada: '1px dashed #64748b', nenhuma: 'none' };
    const estiloBorda = bordas[cfg.borda] || bordas.solida;
    const nome = esc(escola.nome_escola || 'Instituição de Ensino');
    const sub = esc(cfg.texto_extra || escola.modalidades || '');
    const docs = cfg.exibir_docs ? [escola.cnpj ? `CNPJ: ${esc(escola.cnpj)}` : '', escola.inep ? `INEP: ${esc(escola.inep)}` : ''].filter(Boolean).join(' • ') : '';
    const end = cfg.exibir_end ? esc([escola.endereco, escola.telefone].filter(Boolean).join(' • ')) : '';
    const logo = (cfg.exibir_logo && escola.logo) ? `<img src="${esc(escola.logo)}" style="max-height:52px;max-width:85px;object-fit:contain;" />` : '';
    const emissao = cfg.exibir_emissao ? `Emitido por ${esc(meta.emitidoPor || 'Usuário')} em ${esc(formatarDataHora(meta.emitidoEm))}` : '';

    if (tipo === 'rodape') {
      const cargos = String(cfg.assinaturas || '').split('|').map((s) => s.trim()).filter(Boolean);
      const assHtml = (cfg.layout_base === 'assinaturas' && cargos.length)
        ? `<div class="signatures" style="display:grid;grid-template-columns:repeat(${cargos.length},1fr);gap:28px;text-align:center;font-size:11px;margin:24px 0 10px;">${cargos.map((c) => `<div><div style="border-top:1px solid #0f172a;padding-top:4px;font-weight:600;">${esc(c)}</div></div>`).join('')}</div>`
        : '';
      return `${assHtml}<div class="doc-footer" style="border-top:${estiloBorda};display:flex;justify-content:space-between;gap:12px;"><span>${esc(cfg.texto_extra) || end || nome}</span><span>${emissao}</span></div>`;
    }

    const align = cfg.layout_base === 'duas_colunas' ? 'justify-content:space-between;text-align:left;' : 'justify-content:center;text-align:center;';
    return `<div style="display:flex;align-items:center;${align}gap:14px;padding-bottom:8px;border-bottom:${estiloBorda};">${logo}<div style="font-size:11px;line-height:1.35;"><div style="font-size:14px;font-weight:700;text-transform:uppercase;">${nome}</div>${sub ? `<div style="color:#334155;font-weight:600;">${sub}</div>` : ''}${end ? `<div style="color:#475569;">${end}</div>` : ''}${docs ? `<div style="color:#475569;">${docs}</div>` : ''}</div></div>`;
  }

  function montarHtmlCabecalho(tipo, escola, meta) {
    const custom = buscarLayoutCustom(tipo);
    if (custom) return montarHtmlCustom('cabecalho', { layout_base: custom.layout_base, ...(custom.config || {}) }, { escola, _metaImpressao: meta });

    const nome = esc(escola.nome_escola || 'Instituição de Ensino');
    const mod = esc(escola.modalidades || '');
    const end = esc(escola.endereco || '');
    const docs = [escola.cnpj ? `<strong>CNPJ:</strong> ${esc(escola.cnpj)}` : '', escola.inep ? `<strong>INEP:</strong> ${esc(escola.inep)}` : '', escola.telefone ? `Tel: ${esc(escola.telefone)}` : ''].filter(Boolean).join(' • ');
    const contatoHtml = docs || escola.contatoHtml || '';
    const tituloDoc = esc(meta.rotulo || document.querySelector('h1')?.textContent || document.title || 'Relatório');
    const dataEmissao = esc(formatarDataHora(meta.emitidoEm));
    const imgHtml = escola.logo ? `<img src="${esc(escola.logo)}" alt="Logo" style="max-height:54px;max-width:90px;object-fit:contain;" />` : '';

    if (tipo === 'minimalista') {
      return `<div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:6px;border-bottom:1.5px solid #0f172a;font-size:11px;"><strong style="font-size:13px;text-transform:uppercase;">${nome}</strong><span style="color:#475569;">${tituloDoc} · ${dataEmissao}</span></div>`;
    }
    if (tipo === 'duas_colunas') {
      return `<div style="display:flex;justify-content:space-between;align-items:center;gap:14px;padding-bottom:8px;border-bottom:2px solid #0f172a;"><div style="display:flex;align-items:center;gap:10px;">${imgHtml}<div style="font-size:11px;line-height:1.35;"><div style="font-size:13px;font-weight:700;text-transform:uppercase;">${nome}</div>${end ? `<div style="color:#475569;">${end}</div>` : ''}${contatoHtml ? `<div style="color:#475569;">${contatoHtml}</div>` : ''}</div></div><div style="text-align:right;font-size:11px;line-height:1.4;"><div style="font-size:13px;font-weight:700;color:#0f172a;">${tituloDoc}</div><div style="color:#475569;">Emitido em: ${dataEmissao}</div></div></div>`;
    }
    return `<div style="display:flex;align-items:center;justify-content:center;gap:14px;padding-bottom:8px;border-bottom:2px solid #0f172a;text-align:center;">${imgHtml}<div style="font-size:11px;line-height:1.35;"><div style="font-size:14px;font-weight:700;text-transform:uppercase;">${nome}</div>${mod ? `<div style="color:#334155;font-weight:600;">${mod}</div>` : ''}${end ? `<div style="color:#475569;">${end}</div>` : ''}${contatoHtml ? `<div style="color:#475569;">${contatoHtml}</div>` : ''}</div></div>`;
  }
  function montarHtmlRodape(tipo, escola, meta) {
    const custom = buscarLayoutCustom(tipo);
    if (custom) return montarHtmlCustom('rodape', { layout_base: custom.layout_base, ...(custom.config || {}) }, { escola, _metaImpressao: meta });

    const dataEmissao = esc(formatarDataHora(meta.emitidoEm));
    const usuario = esc(meta.emitidoPor || 'Usuário');
    const autorizador = meta.autorizadoPor ? ` · Autorizado por: ${esc(meta.autorizadoPor)}` : '';
    const codigo = esc(document.getElementById('footer-codigo')?.textContent?.trim() || meta.chave || meta.id || 'NEXUS-ERP');
    const end = esc([escola.endereco, escola.telefone].filter(Boolean).join(' • '));

    if (tipo === 'assinaturas') {
      return `<div class="signatures" style="margin-top:32px;display:flex;justify-content:space-around;gap:30px;"><div class="sig-box">Secretaria Escolar</div><div class="sig-box">Coordenação Pedagógica / Direção</div></div><div class="doc-footer">Emitido por ${usuario} em ${dataEmissao}${autorizador} • Controle: <strong>${codigo}</strong></div>`;
    }
    if (tipo === 'auditoria') {
      return `<div class="doc-footer" style="display:flex;justify-content:space-between;"><span>Controle: <strong>${codigo}</strong> · Emitido por ${usuario}${autorizador}</span><span>${dataEmissao}</span></div>`;
    }
    return `<div class="doc-footer" style="display:flex;justify-content:space-between;gap:12px;"><span>${end || esc(escola.nome_escola || 'Nexus ERP')}</span><span>Emitido por ${usuario} em ${dataEmissao}</span></div>`;
  }

  function renderizar(configPagina = {}, payload = {}) {
    const cab = String(configPagina?.cabecalho || '').trim();
    const rod = String(configPagina?.rodape || '').trim();
    const escola = obterDadosEscola(payload);
    const meta = payload?._metaImpressao || {};

    document.getElementById('nexus-print-header')?.remove();
    document.getElementById('nexus-print-footer-wrap')?.remove();
    document.querySelector('table.print-layout > thead.nexus-repeat-thead')?.remove();

    const cabNativo = document.querySelector('.school-header');
    if (cabNativo) cabNativo.style.display = 'none';

    const alvoConteudo = document.querySelector('table.print-layout > tbody > tr > td') || document.body;
    const tabelaLayout = document.querySelector('table.print-layout');

    if (cab) {
      const headerEl = document.createElement('div');
      headerEl.id = 'nexus-print-header';
      headerEl.style.marginBottom = '14px';
      headerEl.innerHTML = montarHtmlCabecalho(cab, escola, meta);

      if (configPagina.repete_cabecalho && tabelaLayout) {
        const thead = document.createElement('thead');
        thead.className = 'nexus-repeat-thead';
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.style.cssText = 'border:none;padding:0;';
        td.appendChild(headerEl);
        tr.appendChild(td);
        thead.appendChild(tr);
        tabelaLayout.prepend(thead);
      } else {
        alvoConteudo.prepend(headerEl);
      }
    }

    document.querySelectorAll('.signatures, .doc-footer').forEach((el) => {
      if (!el.closest('#nexus-print-footer-wrap')) el.style.display = 'none';
    });

    if (rod) {
      const wrap = document.createElement('div');
      wrap.id = 'nexus-print-footer-wrap';
      wrap.innerHTML = montarHtmlRodape(rod, escola, meta);
      alvoConteudo.appendChild(wrap);
    }
  }

  return { renderizar, montarHtmlCustom };
})();
