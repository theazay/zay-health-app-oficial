// Os ícones: um traço só, na cor do texto. `n` é o nome, `t` o tamanho.
import React from 'react'

const D = {
  central: 'M4 12a8 8 0 1 1 16 0M12 12l4-4M4 17h16',
  sono: 'M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z',
  coracao: 'M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 20 9.2C20 15 12 20 12 20Z',
  treinos: 'M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10',
  habitos: 'M12 3.5a8.5 8.5 0 1 0 8.5 8.5M12 7.5a4.5 4.5 0 1 0 4.5 4.5',
  alimentacao: 'M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 12.5V21M17 21v-7c-2 0-2.5-2-2.5-5S16 3 17 3v18',
  idade: 'M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9',
  tendencias: 'M4 19V5M4 19h16M7.5 15l4-4.5 3 2.5L20 7',
  perfil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c.8-3.6 3.8-5.5 7.5-5.500s6.7 1.9 7.5 5.5',
  sistema: 'M5 7h8M17 7h2M5 12h2M11 12h8M5 17h10M19 17h0M15 5v4M9 10v4M17 15v4',
  conversa: 'M4 5.500h16v11h-9l-4 3.500v-3.500H4Z',
  calendario: 'M4.5 6h15v14h-15ZM4.5 10.500h15M8.5 3.500v4M15.5 3.500v4',
  esq: 'M14.5 6 8.5 12l6 6',
  dir: 'M9.5 6l6 6-6 6',
  baixo: 'M6 9.500l6 6 6-6',
  cima: 'M6 14.500l6-6 6 6',
  fechar: 'M6 6l12 12M18 6 6 18',
  mais: 'M12 5v14M5 12h14',
  menos: 'M5 12h14',
  gota: 'M12 3.500s6 6.6 6 10.800a6 6 0 0 1-12 0C6 10.1 12 3.5 12 3.500Z',
  garrafa: 'M10 3h4v3.500l2 2.500v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-2.500ZM8 13h8',
  lapis: 'M4.5 19.500l1-4L16 5l3 3L8.5 18.500ZM14 7l3 3',
  lixo: 'M5 7h14M9.5 7V4.500h5V7M7 7l1 13h8l1-13',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5.500M12 7.500v.2',
  certo: 'M5 12.500l4.5 4.500L19 7.5',
  alerta: 'M12 4 21 19.500H3ZM12 10v4.500M12 17v.2',
  busca: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20.5 20.5',
  sair: 'M10 4H5v16h5M9.5 12H20M16 8l4 4-4 4',
  sino: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.5 1.500h-15ZM10 20.500h4',
  relogio: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3.5 2',
  copiar: 'M9 9h11v11H9ZM5 15V4h11',
  testar: 'M8 5l11 7-11 7Z',
  pausar: 'M8.5 5v14M15.5 5v14',
  som: 'M4 10v4h3.500L12 18V6L7.5 10ZM15.5 9.500a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10',
  plena: 'M12 20c4.5 0 8-3 8-6-3 0-5 1-6 2.500M12 20c-4.5 0-8-3-8-6 3 0 5 1 6 2.500M12 20c-2.5-3-3-8 0-13 3 5 2.5 10 0 13',
  atividade: 'M13.8 6.900a1.9 1.9 0 1 0 0-3.800 1.9 1.9 0 0 0 0 3.800ZM8 11.500l3.200-2.800h2.600l2.700 3.300 2.900.8M12.300 8.900l-1 5.600 3.400 2.600.6 3.700M11.300 14.500l-1.300 3-3 2.700',
  hrv: 'M3 12h4l2-6 3 12 2.5-8 1.5 2h5',
  balanca: 'M4 5h16v15H4ZM8 9.500a5.5 5.5 0 0 1 8 0L13 12',
  celular: 'M7.5 3h9v18h-9ZM10.5 18h3',
  escudo: 'M12 3l7.5 3v5.500c0 4.5-3 7.7-7.5 9.5-4.5-1.8-7.5-5-7.5-9.500V6Z',
  tinta: 'M12 21a9 9 0 1 1 9-9c0 3-2.5 3.5-4.5 3.5-2.5 0-2 2-1.5 3s-.5 2.5-3 2.500ZM8 10v.2M12 7.500v.2M16 10v.2',
  faisca: 'M12 3l1.8 6.200L20 11l-6.2 1.800L12 19l-1.8-6.200L4 11l6.2-1.800Z',
  pessoas: 'M9 11.500a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 19.500c.6-3 3-4.8 6.5-4.800s5.9 1.8 6.5 4.800M16 5a3.3 3.3 0 0 1 0 6.200M18 15c2 .6 3.2 2.2 3.5 4.5',
  enviar: 'M4 12 20 5l-5 15-3.5-6Z',
  tabela: 'M4 5h16v14H4ZM4 10h16M4 14.500h16M10 5v14',
  baixar: 'M12 4v11M7.5 11l4.5 4.500L16.5 11M5 20h14',
  lista: 'M8 7h12M8 12h12M8 17h12M4 7h.2M4 12h.2M4 17h.2',
  grade: 'M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z',
}
export default function Icone({ n, t = 20, e = 1.7, className = '' }) {
  return (
    <svg className={`ico ${className}`} width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={e}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={D[n] || D.info} />
    </svg>
  )
}
