// TABELA DE ALIMENTOS embutida (1.1): o básico da mesa brasileira, por 100 g, com porções
// caseiras. Valores APROXIMADOS, na ordem de grandeza das tabelas de composição (como a TACO,
// da UNICAMP) e de rótulos comuns — preparo, marca e receita mudam o número. Para precisão,
// o dono cadastra o alimento dele (com o rótulo) em "meus alimentos" (vai para o diario.db).
// Campos: kcal, prot, carb, gord por 100 g; porcoes [rótulo, gramas].

const A = (id, nome, grupo, kcal, prot, carb, gord, porcoes = []) => ({
  id, nome, grupo, kcal, prot, carb, gord, porcoes: porcoes.map(([rotulo, gramas]) => ({ rotulo, gramas })),
})

export const ALIMENTOS = [
  // cereais, pães e tubérculos
  A('arroz-branco-cozido', 'Arroz branco cozido', 'Cereais e pães', 128, 2.5, 28.1, 0.2, [['colher de servir', 45], ['escumadeira', 90]]),
  A('arroz-integral-cozido', 'Arroz integral cozido', 'Cereais e pães', 124, 2.6, 25.8, 1.0, [['colher de servir', 45], ['escumadeira', 90]]),
  A('macarrao-cozido', 'Macarrão cozido', 'Cereais e pães', 157, 5.8, 30.9, 0.9, [['pegador', 110], ['prato raso', 220]]),
  A('pao-frances', 'Pão francês', 'Cereais e pães', 300, 8.0, 58.6, 3.1, [['unidade', 50]]),
  A('pao-de-forma', 'Pão de forma', 'Cereais e pães', 253, 12.0, 44.1, 2.7, [['fatia', 25]]),
  A('pao-integral', 'Pão integral', 'Cereais e pães', 253, 9.4, 49.9, 3.7, [['fatia', 25]]),
  A('pao-de-queijo', 'Pão de queijo', 'Cereais e pães', 363, 5.1, 34.2, 24.6, [['unidade média', 20]]),
  A('tapioca', 'Tapioca (goma pronta)', 'Cereais e pães', 240, 0.2, 60.0, 0.1, [['unidade', 60]]),
  A('cuscuz-milho', 'Cuscuz de milho cozido', 'Cereais e pães', 113, 2.2, 25.3, 0.7, [['fatia', 120]]),
  A('aveia', 'Aveia em flocos', 'Cereais e pães', 394, 13.9, 66.6, 8.5, [['colher de sopa', 15]]),
  A('granola', 'Granola', 'Cereais e pães', 420, 10.0, 64.0, 14.0, [['colher de sopa', 12], ['xícara', 50]]),
  A('farinha-mandioca', 'Farinha de mandioca / farofa simples', 'Cereais e pães', 365, 1.2, 89.2, 0.3, [['colher de sopa', 16]]),
  A('batata-cozida', 'Batata inglesa cozida', 'Cereais e pães', 52, 1.2, 11.9, 0.1, [['unidade média', 140]]),
  A('batata-frita', 'Batata frita', 'Cereais e pães', 267, 5.0, 35.6, 13.1, [['porção pequena', 100]]),
  A('batata-doce-cozida', 'Batata-doce cozida', 'Cereais e pães', 77, 0.6, 18.4, 0.1, [['unidade média', 150]]),
  A('mandioca-cozida', 'Mandioca cozida', 'Cereais e pães', 125, 0.6, 30.1, 0.3, [['pedaço', 100]]),
  A('milho-verde', 'Milho verde (conserva)', 'Cereais e pães', 98, 3.2, 17.1, 2.4, [['colher de sopa', 25]]),
  A('biscoito-cream-cracker', 'Biscoito cream cracker', 'Cereais e pães', 432, 10.1, 68.7, 14.4, [['unidade', 6]]),

  // leguminosas e pratos
  A('feijao-carioca', 'Feijão carioca cozido', 'Feijões e pratos', 76, 4.8, 13.6, 0.5, [['concha', 100]]),
  A('feijao-preto', 'Feijão preto cozido', 'Feijões e pratos', 77, 4.5, 14.0, 0.5, [['concha', 100]]),
  A('lentilha', 'Lentilha cozida', 'Feijões e pratos', 93, 6.3, 16.3, 0.5, [['concha', 100]]),
  A('grao-de-bico', 'Grão-de-bico cozido', 'Feijões e pratos', 164, 8.9, 27.4, 2.6, [['colher de sopa', 25]]),
  A('feijoada', 'Feijoada', 'Feijões e pratos', 117, 8.7, 11.6, 6.5, [['concha', 150]]),
  A('strogonoff-frango', 'Strogonoff de frango', 'Feijões e pratos', 157, 13.0, 3.5, 10.0, [['colher de servir', 70]]),
  A('pizza-mussarela', 'Pizza de mussarela', 'Feijões e pratos', 270, 12.0, 30.0, 11.5, [['fatia', 110]]),
  A('hamburguer', 'Hambúrguer (sanduíche)', 'Feijões e pratos', 250, 13.0, 25.0, 11.0, [['unidade', 220]]),
  A('coxinha', 'Coxinha frita', 'Feijões e pratos', 283, 9.6, 34.5, 11.8, [['unidade', 80]]),
  A('sopa-legumes', 'Sopa de legumes', 'Feijões e pratos', 40, 1.5, 6.0, 1.0, [['prato fundo', 300]]),

  // carnes, ovos e peixes
  A('frango-peito-grelhado', 'Peito de frango grelhado', 'Carnes, ovos e peixes', 159, 32.0, 0, 2.5, [['filé', 120]]),
  A('frango-coxa-assada', 'Coxa de frango assada', 'Carnes, ovos e peixes', 215, 28.5, 0, 10.4, [['unidade', 90]]),
  A('patinho-grelhado', 'Patinho grelhado', 'Carnes, ovos e peixes', 219, 35.9, 0, 7.3, [['bife', 100]]),
  A('alcatra-grelhada', 'Alcatra grelhada', 'Carnes, ovos e peixes', 241, 31.9, 0, 11.6, [['bife', 100]]),
  A('carne-moida', 'Carne moída refogada', 'Carnes, ovos e peixes', 212, 26.7, 0, 10.9, [['colher de sopa', 25]]),
  A('picanha', 'Picanha assada', 'Carnes, ovos e peixes', 289, 26.4, 0, 19.5, [['fatia', 100]]),
  A('lombo-porco', 'Lombo de porco assado', 'Carnes, ovos e peixes', 210, 35.7, 0, 6.4, [['fatia', 100]]),
  A('calabresa', 'Linguiça calabresa', 'Carnes, ovos e peixes', 330, 18.0, 1.0, 28.0, [['gomo', 60]]),
  A('tilapia', 'Tilápia grelhada', 'Carnes, ovos e peixes', 128, 26.2, 0, 2.7, [['filé', 120]]),
  A('salmao', 'Salmão grelhado', 'Carnes, ovos e peixes', 206, 22.1, 0, 12.4, [['posta', 120]]),
  A('atum-lata', 'Atum em lata (em água)', 'Carnes, ovos e peixes', 116, 25.5, 0, 0.8, [['lata drenada', 120]]),
  A('sardinha-lata', 'Sardinha em lata (óleo)', 'Carnes, ovos e peixes', 208, 24.6, 0, 11.5, [['lata drenada', 85]]),
  A('ovo-cozido', 'Ovo cozido', 'Carnes, ovos e peixes', 146, 13.3, 0.6, 9.5, [['unidade', 50]]),
  A('ovo-frito', 'Ovo frito', 'Carnes, ovos e peixes', 240, 15.6, 1.2, 18.6, [['unidade', 50]]),
  A('ovo-mexido', 'Ovo mexido', 'Carnes, ovos e peixes', 149, 10.0, 1.6, 11.0, [['2 ovos', 100]]),
  A('presunto', 'Presunto', 'Carnes, ovos e peixes', 94, 14.3, 2.1, 2.7, [['fatia', 15]]),
  A('peito-peru', 'Peito de peru defumado', 'Carnes, ovos e peixes', 104, 18.0, 2.0, 2.5, [['fatia', 15]]),
  A('tofu', 'Tofu', 'Carnes, ovos e peixes', 76, 8.0, 1.9, 4.8, [['fatia', 50]]),

  // leite e derivados
  A('leite-integral', 'Leite integral', 'Leite e derivados', 61, 3.2, 4.7, 3.3, [['copo', 200]]),
  A('leite-desnatado', 'Leite desnatado', 'Leite e derivados', 35, 3.4, 4.9, 0.1, [['copo', 200]]),
  A('iogurte-natural', 'Iogurte natural integral', 'Leite e derivados', 51, 4.1, 1.9, 3.0, [['pote', 170]]),
  A('iogurte-grego', 'Iogurte grego (adoçado)', 'Leite e derivados', 130, 5.0, 14.0, 6.0, [['pote', 100]]),
  A('queijo-mussarela', 'Queijo mussarela', 'Leite e derivados', 330, 22.6, 3.0, 25.2, [['fatia', 20]]),
  A('queijo-minas', 'Queijo minas frescal', 'Leite e derivados', 264, 17.4, 3.2, 20.2, [['fatia', 30]]),
  A('queijo-prato', 'Queijo prato', 'Leite e derivados', 360, 22.7, 1.9, 29.1, [['fatia', 20]]),
  A('requeijao', 'Requeijão cremoso', 'Leite e derivados', 257, 9.6, 2.4, 23.4, [['colher de sopa', 30]]),
  A('whey', 'Whey protein', 'Leite e derivados', 400, 78.0, 8.0, 6.0, [['dosador', 30]]),

  // verduras e legumes
  A('alface', 'Alface', 'Verduras e legumes', 11, 1.3, 1.7, 0.2, [['prato de salada', 50]]),
  A('tomate', 'Tomate', 'Verduras e legumes', 15, 1.1, 3.1, 0.2, [['unidade', 100]]),
  A('cenoura', 'Cenoura crua', 'Verduras e legumes', 34, 1.3, 7.7, 0.2, [['colher de sopa ralada', 12], ['unidade', 80]]),
  A('brocolis', 'Brócolis cozido', 'Verduras e legumes', 25, 2.1, 4.4, 0.5, [['ramo', 30]]),
  A('abobrinha', 'Abobrinha cozida', 'Verduras e legumes', 15, 1.1, 3.0, 0.2, [['colher de sopa', 30]]),
  A('pepino', 'Pepino', 'Verduras e legumes', 10, 0.9, 2.0, 0.1, [['fatia', 10]]),

  // frutas
  A('banana', 'Banana prata', 'Frutas', 98, 1.3, 26.0, 0.1, [['unidade', 70]]),
  A('maca', 'Maçã', 'Frutas', 56, 0.3, 15.2, 0.1, [['unidade', 130]]),
  A('laranja', 'Laranja', 'Frutas', 37, 1.0, 8.9, 0.1, [['unidade', 140]]),
  A('mamao', 'Mamão papaia', 'Frutas', 40, 0.5, 10.4, 0.1, [['meia unidade', 150]]),
  A('manga', 'Manga', 'Frutas', 51, 0.9, 12.8, 0.2, [['unidade', 200]]),
  A('abacaxi', 'Abacaxi', 'Frutas', 48, 0.9, 12.3, 0.1, [['fatia', 75]]),
  A('melancia', 'Melancia', 'Frutas', 33, 0.9, 8.1, 0.1, [['fatia', 200]]),
  A('uva', 'Uva', 'Frutas', 53, 0.7, 13.6, 0.2, [['cacho pequeno', 100]]),
  A('morango', 'Morango', 'Frutas', 30, 0.9, 6.8, 0.3, [['unidade', 12]]),
  A('abacate', 'Abacate', 'Frutas', 96, 1.2, 6.0, 8.4, [['colher de sopa', 30]]),
  A('acai-polpa', 'Açaí (polpa, sem açúcar)', 'Frutas', 58, 0.8, 6.2, 3.9, [['pacote', 100]]),

  // bebidas
  A('cafe', 'Café sem açúcar', 'Bebidas', 2, 0.1, 0.3, 0, [['xícara', 50], ['caneca', 200]]),
  A('suco-laranja', 'Suco de laranja natural', 'Bebidas', 45, 0.7, 10.4, 0.2, [['copo', 200]]),
  A('refrigerante', 'Refrigerante comum', 'Bebidas', 42, 0, 10.6, 0, [['lata', 350], ['copo', 200]]),
  A('refrigerante-zero', 'Refrigerante zero', 'Bebidas', 0, 0, 0, 0, [['lata', 350]]),
  A('cerveja', 'Cerveja', 'Bebidas', 41, 0.3, 3.3, 0, [['lata', 350], ['long neck', 355]]),
  A('vinho-tinto', 'Vinho tinto', 'Bebidas', 85, 0.1, 2.6, 0, [['taça', 150]]),

  // gorduras, doces e outros
  A('acucar', 'Açúcar', 'Gorduras, doces e outros', 387, 0, 99.5, 0, [['colher de chá', 5], ['colher de sopa', 12]]),
  A('mel', 'Mel', 'Gorduras, doces e outros', 309, 0, 84.0, 0, [['colher de sopa', 20]]),
  A('achocolatado', 'Achocolatado em pó', 'Gorduras, doces e outros', 400, 4.2, 91.0, 2.2, [['colher de sopa', 15]]),
  A('azeite', 'Azeite / óleo', 'Gorduras, doces e outros', 884, 0, 0, 100, [['colher de sopa', 13]]),
  A('manteiga', 'Manteiga', 'Gorduras, doces e outros', 726, 0.4, 0.1, 82.4, [['ponta de faca', 5]]),
  A('margarina', 'Margarina', 'Gorduras, doces e outros', 596, 0, 0, 67.0, [['ponta de faca', 5]]),
  A('maionese', 'Maionese', 'Gorduras, doces e outros', 360, 0.6, 2.0, 39.0, [['colher de sopa', 15]]),
  A('pasta-amendoim', 'Pasta de amendoim', 'Gorduras, doces e outros', 588, 25.0, 20.0, 50.0, [['colher de sopa', 15]]),
  A('amendoim', 'Amendoim torrado', 'Gorduras, doces e outros', 606, 22.5, 18.7, 54.0, [['punhado', 30]]),
  A('castanha-caju', 'Castanha de caju', 'Gorduras, doces e outros', 570, 18.5, 29.1, 46.3, [['punhado', 30]]),
  A('castanha-para', 'Castanha-do-pará', 'Gorduras, doces e outros', 643, 14.5, 15.1, 63.5, [['unidade', 4]]),
  A('chocolate-leite', 'Chocolate ao leite', 'Gorduras, doces e outros', 540, 7.2, 59.6, 30.3, [['barra pequena', 25]]),
  A('biscoito-recheado', 'Biscoito recheado', 'Gorduras, doces e outros', 472, 6.4, 70.5, 19.6, [['unidade', 13]]),
  A('bolo-simples', 'Bolo caseiro simples', 'Gorduras, doces e outros', 330, 5.0, 52.0, 11.0, [['fatia', 60]]),
  A('sorvete', 'Sorvete de massa', 'Gorduras, doces e outros', 210, 3.5, 25.0, 11.0, [['bola', 60]]),
]

const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Busca por nome (sem acento, por palavras), na tabela + nos alimentos do dono (que vêm primeiro). */
export function buscarAlimentos(termo, meus = [], limite = 8) {
  const palavras = semAcento(termo).split(/\s+/).filter(Boolean)
  const todos = [...meus.map(a => ({ ...a, grupo: 'Meus alimentos', meu: true })), ...ALIMENTOS]
  if (!palavras.length) return []
  return todos
    .map(a => {
      const n = semAcento(a.nome)
      if (!palavras.every(p => n.includes(p))) return null
      return { a, nota: (n.startsWith(palavras[0]) ? 0 : 1) + (a.meu ? -1 : 0) }
    })
    .filter(Boolean)
    .sort((x, y) => x.nota - y.nota || x.a.nome.localeCompare(y.a.nome, 'pt-BR'))
    .slice(0, limite)
    .map(x => x.a)
}
