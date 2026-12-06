/**
 * NexusSecurityUtils.js (v1.0)
 * Utilitário central de sanitização, validação de entradas e proteção contra XSS / CSV Injection — Nexus ERP
 * Padrão Nexus ERP: IIFE + window.NexusSecurityUtils
 */
(function (window) {
  'use strict';

  /**
   * Escapa caracteres perigosos para prevenir ataques XSS ao renderizar strings dinâmicas no DOM.
   * Substitui as implementações duplicadas de escapeHTML() nas páginas do sistema.
   *
   * @param {*} str - Valor a ser sanitizado.
   * @returns {string} String segura para inserção via innerHTML.
   */
  function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Sanitiza células de exportação CSV/Excel contra CSV Injection (Formula Injection).
   * Prefixos como =, +, -, @, tab (\t) ou retorno (\r) no início da célula são neutralizados
   * com uma aspa simples (') para impedir que o Excel execute comandos ou fórmulas externas.
   *
   * @param {*} valor - Conteúdo bruto da célula.
   * @returns {string} Conteúdo seguro para exportação em planilhas.
   */
  function sanitizarCelulaCSV(valor) {
    if (valor === null || valor === undefined) return '';
    const texto = String(valor)
      .replace(/\r?\n|\r/g, ' ')
      .trim();

    if (!texto) return '';

    // Caracteres que disparam interpretação de fórmulas no Excel / LibreOffice Calc
    const gatilhosFormula = /^[=+\-@\t\r]/;
    if (gatilhosFormula.test(texto)) {
      return `'${texto}`;
    }

    return texto;
  }

  /**
   * Remove tags HTML e espaços excedentes de entradas de formulário antes do envio ao backend.
   *
   * @param {*} str - Texto digitado pelo usuário.
   * @returns {string} Texto limpo.
   */
  function limparTextoEntrada(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/<[^>]*>/g, '') // Remove tags HTML injetadas
      .replace(/\s+/g, ' ')    // Normaliza espaços múltiplos
      .trim();
  }

  /**
   * Valida formato básico de e-mail institucional ou pessoal.
   */
  function validarEmail(email) {
    const val = String(email || '').trim();
    if (!val) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  }

  /**
   * Valida dígitos verificadores de CPF brasileiro (aceita formatado ou apenas números).
   */
  function validarCPF(cpfBruto) {
    const cpf = String(cpfBruto || '').replace(/\D/g, '');
    if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;

    let soma = 0;
    for (let i = 0; i < 9; i++) {
      soma += parseInt(cpf.charAt(i), 10) * (10 - i);
    }
    let resto = (soma * 10) % 11;
    if (resto === 10 || resto === 11) resto = 0;
    if (resto !== parseInt(cpf.charAt(9), 10)) return false;

    soma = 0;
    for (let i = 0; i < 10; i++) {
      soma += parseInt(cpf.charAt(i), 10) * (11 - i);
    }
    resto = (soma * 10) % 11;
    if (resto === 10 || resto === 11) resto = 0;
    return resto === parseInt(cpf.charAt(10), 10);
  }

  /**
   * Valida e normaliza telefone/WhatsApp brasileiro (10 ou 11 dígitos, ou 12/13 com DDI 55).
   * Retorna objeto { valido, limpo, comDDI }.
   */
  function normalizarTelefone(telefoneBruto) {
    const digitos = String(telefoneBruto || '').replace(/\D/g, '');
    if (digitos.length === 10 || digitos.length === 11) {
      return {
        valido: true,
        limpo: digitos,
        comDDI: `55${digitos}`
      };
    }
    if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith('55')) {
      return {
        valido: true,
        limpo: digitos.slice(2),
        comDDI: digitos
      };
    }
    return {
      valido: false,
      limpo: digitos,
      comDDI: digitos
    };
  }

  /**
   * Valida URLs externas (como links de redirecionamento ou WhatsApp) para bloquear protocolos perigosos (javascript:, data:).
   */
  function validarUrlSegura(url) {
    const val = String(url || '').trim();
    if (!val) return false;
    try {
      const parsed = new URL(val, window.location.origin);
      return ['http:', 'https:'].includes(parsed.protocol);
    } catch (e) {
      return false;
    }
  }

  // Exposição global no padrão Nexus ERP
  window.NexusSecurityUtils = {
    escapeHTML,
    sanitizarCelulaCSV,
    limparTextoEntrada,
    validarEmail,
    validarCPF,
    normalizarTelefone,
    validarUrlSegura
  };
})(window);
