// Ícones da Central: traço de 1,5 em grade de 20, desenhados aqui (nada externo).
import React from 'react'

const DESENHOS = {
  central: (
    <>
      <circle cx="10" cy="10" r="6.5" />
      <circle cx="10" cy="10" r="2.2" />
      <path d="M10 1.5v2.6M10 15.9v2.6M1.5 10h2.6M15.9 10h2.6" />
    </>
  ),
  sono: <path d="M15.8 12.6A6.6 6.6 0 0 1 7.4 4.2a6.6 6.6 0 1 0 8.4 8.4z" />,
  coracao: (
    <>
      <path d="M10 16.6S3 12.5 3 7.7a3.6 3.6 0 0 1 7-1.4 3.6 3.6 0 0 1 7 1.4c0 4.8-7 8.9-7 8.9z" />
      <path d="M5.2 10h2.1l1.1-1.9 1.7 3.5 1.2-1.6h3.4" />
    </>
  ),
  habitos: (
    <>
      <circle cx="10" cy="10" r="7.5" />
      <circle cx="10" cy="10" r="4.6" />
      <circle cx="10" cy="10" r="1.6" />
    </>
  ),
  treinos: (
    <>
      <circle cx="4.6" cy="15.4" r="1.8" />
      <circle cx="15.4" cy="4.6" r="1.8" />
      <path d="M6.4 15.4H12a2.5 2.5 0 0 0 0-5H8a2.5 2.5 0 0 1 0-5h5.6" />
    </>
  ),
  tendencias: (
    <>
      <path d="M2.5 16.8h15" />
      <path d="M3.5 13.2l4-4.4 3 2.4 5.6-6.6" />
      <path d="M13.2 4.6h2.9v2.9" />
    </>
  ),
  // engrenagem da família (o mesmo desenho do Sistema no Timesheet, na grade de 20)
  sistema: (
    <>
      <path d="M8.13 3.95L8.43 1.82L11.58 1.82L11.88 3.95A6.33 6.33 0 0 1 12.96 4.4L14.68 3.1L16.9 5.33L15.6 7.04A6.33 6.33 0 0 1 16.05 8.13L18.18 8.43L18.18 11.58L16.05 11.88A6.33 6.33 0 0 1 15.6 12.96L16.9 14.68L14.68 16.9L12.96 15.6A6.33 6.33 0 0 1 11.88 16.05L11.58 18.18L8.43 18.18L8.13 16.05A6.33 6.33 0 0 1 7.04 15.6L5.33 16.9L3.1 14.68L4.4 12.96A6.33 6.33 0 0 1 3.95 11.88L1.82 11.58L1.82 8.43L3.95 8.13A6.33 6.33 0 0 1 4.4 7.04L3.1 5.33L5.33 3.1L7.04 4.4A6.33 6.33 0 0 1 8.13 3.95z" />
      <circle cx="10" cy="10" r="2.7" />
    </>
  ),
  noite: (
    <>
      <path d="M3 8.2c2.3-2.2 4.4 2.2 7 0s4.7-2.2 7 0" />
      <path d="M3 12.6c2.3-2.2 4.4 2.2 7 0s4.7-2.2 7 0" />
    </>
  ),
  hrv: <path d="M2.5 10.5h3l1.6-4.2 2.1 8.4 2.1-6.2 1.4 2h4.8" />,
  ambiente: <path d="M4 8.2v3.6M7 6v8M10 3.8v12.4M13 6.8v6.4M16 8.8v2.4" />,
  atividade: (
    <>
      <circle cx="11.5" cy="3.8" r="1.6" />
      <path d="M8.2 18l2.2-5.2 2.6 2.4V18" />
      <path d="M6 9.4l2.8-2.6h3.2l2.2 3 2.4.6" />
      <path d="M10.4 12.8l.8-6" />
    </>
  ),
  'seta-esq': <path d="M12.4 4.6L7 10l5.4 5.4" />,
  'seta-dir': <path d="M7.6 4.6L13 10l-5.4 5.4" />,
  'seta-baixo': <path d="M4.6 7.4L10 12.8l5.4-5.4" />,
  calendario: (
    <>
      <rect x="3" y="4.4" width="14" height="12.6" rx="1.6" />
      <path d="M3 8.4h14M7 2.6v3.4M13 2.6v3.4" />
    </>
  ),
  tema: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 3a7 7 0 0 1 0 14z" fill="currentColor" stroke="none" />
    </>
  ),
  fechar: <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />,
  info: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 9.2v4.6M10 6.4v.1" />
    </>
  ),
  alerta: (
    <>
      <path d="M10 3.2l7.4 13H2.6z" />
      <path d="M10 8.4v3.6M10 14.2v.1" />
    </>
  ),
  importar: (
    <>
      <path d="M10 3v9.4M6.4 9l3.6 3.6L13.6 9" />
      <path d="M3.5 13.6v2.9h13v-2.9" />
    </>
  ),
  pessoa: (
    <>
      <circle cx="10" cy="6.6" r="3.4" />
      <path d="M3.4 17c.5-3.500 3.200-5.400 6.600-5.400s6.100 1.900 6.600 5.400" />
    </>
  ),
  celular: (
    <>
      <rect x="5.6" y="2.6" width="8.8" height="14.8" rx="2" />
      <path d="M8.8 15h2.4" />
    </>
  ),
  ok: <path d="M4.4 10.4l3.6 3.4 7.6-7.6" />,
  // o painel de conversa (interface/conversa)
  conversa: (
    <>
      <path d="M3 5.400a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6.200a2 2 0 0 1-2 2H9.400L5.600 16.800v-3.200H5a2 2 0 0 1-2-2z" />
      <path d="M7 7.300h6M7 9.900h3.600" />
    </>
  ),
  enviar: <path d="M10 16V4.400M5.400 8.800L10 4.200l4.600 4.600" />,
  // dos agentes (servidor/zay/agentes_app.py, ICONES)
  gota: <path d="M10 2.8c2.6 3.2 4.8 5.9 4.8 8.7a4.8 4.8 0 0 1-9.6 0c0-2.800 2.200-5.500 4.800-8.700z" />,
  balanca: (
    <>
      <rect x="3" y="3" width="14" height="14" rx="3" />
      <path d="M6.6 8.200a4.800 4.800 0 0 1 6.800 0M10 8.6l1.300-1.900" />
    </>
  ),
}

export function Icone({ nome, tamanho = 18, className = '' }) {
  return (
    <svg className={`ic ${className}`} viewBox="0 0 20 20" width={tamanho} height={tamanho}
      aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round">
      {DESENHOS[nome] || null}
    </svg>
  )
}
