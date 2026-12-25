// SOBRE MIM: quem a pessoa é e o peso dela. As outras áreas leem daqui (zonas de treino, meta de água, idade biológica).
import React from 'react'
import { JanelaPeso, SecaoPeso } from './peso.jsx'
import { FormPerfil, Quem } from './quem.jsx'
import './estilo.css'

export default {
  id: 'perfil',
  partes: {
    perfil: () => [
      { id: 'quem', nome: 'Os seus dados', toda: true, corpo: <Quem /> },
      { id: 'peso', nome: 'Peso', nota: 'entra na meta de água e na idade biológica', toda: true, corpo: <SecaoPeso /> },
    ],
  },
  janelas: {
    perfil: j => ({ titulo: 'Editar perfil', corpo: <FormPerfil n={j.n} /> }),
    peso: () => ({ titulo: 'Peso', corpo: <JanelaPeso /> }),
  },
}
