import { createContext, useContext } from 'react'

/** { app (usePonte()), area, ir(areaId) } */
export const CentralCtx = createContext(null)
export const useCentral = () => useContext(CentralCtx)

export const AREAS = [
  { id: 'central', rotulo: 'Central do dia', icone: 'central' },
  { id: 'sono', rotulo: 'Sono', icone: 'sono' },
  { id: 'coracao', rotulo: 'Coração', icone: 'coracao' },
  { id: 'habitos', rotulo: 'Hábitos', icone: 'habitos' },
  { id: 'treinos', rotulo: 'Treinos', icone: 'treinos' },
  { id: 'alimentacao', rotulo: 'Alimentação', icone: 'habitos' },
  { id: 'tendencias', rotulo: 'Tendências', icone: 'tendencias' },
]
export const SISTEMA = { id: 'sistema', rotulo: 'Sistema', icone: 'sistema' }

export const TEMAS = [
  { id: 'monarca', nome: 'Monarca', sub: 'violeta · o padrão', cor: '#b99cff' },
  { id: 'prata', nome: 'Prata', sub: 'a luz fria do Sistema', cor: '#d6e4ee' },
  { id: 'despertar', nome: 'Despertar', sub: 'ciano', cor: '#5cd6ff' },
  { id: 'ambar', nome: 'Âmbar', sub: 'âmbar', cor: '#ffbe5c' },
  { id: 'carmesim', nome: 'Carmesim', sub: 'vermelho', cor: '#ff6b83' },
  { id: 'chama', nome: 'Chama', sub: 'laranja', cor: '#ff8a47' },
]
export const temaValido = id => (TEMAS.some(t => t.id === id) ? id : 'monarca')  // padrão escolhido pelo dono em 15/11
