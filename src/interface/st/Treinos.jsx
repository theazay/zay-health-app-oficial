// TREINOS (refeita na 1.5). Em cima, a pergunta que importa: "estou evoluindo?", respondida só entre
// treinos comparáveis. Embaixo, a lista e o treino inteiro, como no app da Apple: números, curva por
// minuto, zonas, parciais, recuperação, rota. Toda conta vem de src/motor/treinos.js.
import React, { useMemo, useState } from 'react'
import {
  TREINOS, afastamento, ambienteDe, cargaDeTreino, chaveDe, contraAnteriores, derivaCardiaca, diaCurto, duracaoH, evolucaoDe,
  hora, metrosPorBatimento, numero, recordesDe, ritmoS, semanasDeTreino, tempoPorZona, tiposComparaveis, zonasDe, MEDIDAS_EVOLUCAO,
} from '../../nucleo/consultas.js'
import { Chaves, Ic, Janela, LinhaStatus, Vazio, useStatus } from './pecas.jsx'
import { Rota } from './graficos.jsx'
import { BarrasSemanas, CurvaTreino, Sessoes, curvasDe, relogioDe } from './treino-graficos.jsx'
import { baseDia, diaAno, diasDeDistancia, fmtValor, medidasAvulsas, semanaCurta } from './dados.js'
import './treinos.css'

const ok = Number.isFinite
const nomeDe = t => TREINOS[Number(t.tipoCodigo)] || t.nome || 'Treino'
const ritmo = s => (ok(s) ? `${relogioDe(s)} /km` : '—')

/** Um valor de medida da evolução, escrito. */
function escrever(id, v, curto = false) {
  if (!ok(v)) return '—'
  if (id === 'ritmo') return curto ? relogioDe(v) : ritmo(v)
  if (id === 'duracao') return `${numero(v)} min`
  const m = MEDIDAS_EVOLUCAO.find(x => x.id === id)
  return `${numero(v, m.casas)}${curto || !m.un ? '' : m.un === '/10' ? ' de 10' : ` ${m.un}`}`
}
function recorde(r) {
  if (r.fmt === 'min') return duracaoH(r.valor / 60)
  if (r.fmt === 'km') return `${numero(r.valor, 2)} km`
  if (r.fmt === 'ritmo') return ritmo(r.valor)
  if (r.fmt === 'efic') return `${numero(r.valor, 2)} m/bat`
  return `${numero(r.valor)} ${r.fmt}`
}

const VEREDITO = {
  evoluindo: ['Evoluindo', 'favor'], estavel: ['Estável', 'neutro'], caindo: ['Caindo', 'contra'],
  cedo: ['Cedo para dizer', 'neutro'], parado: ['Parado', 'neutro'],
}
const juntar = xs => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`)

/** A frase do veredito, feita só do que mudou de verdade. */
function frase(e) {
  if (e.estado === 'cedo') {
    return `São ${e.sessoes.length} ${e.sessoes.length === 1 ? 'treino' : 'treinos'} nesta fase. Com mais ${e.faltam} já dá para comparar.`
  }
  if (e.estado === 'parado') return `O último deste tipo foi há ${e.parado} dias. Volte e a comparação recomeça.`
  const d = id => e.medidas.find(m => m.id === id) || {}
  const bom = []
  const ruim = []
  const igual = []
  const por = (id, b, r, i) => { const s = d(id).sinal; if (s > 0) bom.push(b); else if (s < 0) ruim.push(r); else if (s === 0 && i) igual.push(i) }
  por('eficiencia', 'cada batida rende mais', 'cada batida rende menos', 'o fôlego (metros por batida) está igual')
  por('duracao', 'você aguenta mais tempo', 'os treinos encurtaram', 'a duração está igual')
  por('queda', 'a FC cai mais rápido depois', 'a FC demora mais para cair', null)
  por('esforco', 'o treino parece mais leve', 'o treino parece mais pesado', null)
  const partes = []
  if (bom.length) partes.push(juntar(bom))
  if (ruim.length) partes.push(`${bom.length ? 'mas ' : ''}${juntar(ruim)}`)
  if (igual.length) partes.push(juntar(igual))
  const t = partes.join('; ')
  // a pausa é outra pergunta: evoluir desde a volta não quer dizer já ter voltado ao que era
  const volta = e.retorno && e.retorno.medidas.find(m => m.id === 'eficiencia')
  const pausa = volta && volta.sinal < 0 ? ` O fôlego ainda está ${numero(-volta.dif * 100)}% abaixo do de ${diaAno(e.retorno.ate)}, antes da pausa.`
    : volta && volta.sinal !== null ? ' O fôlego já voltou ao de antes da pausa.' : ''
  return `${t ? `${t[0].toUpperCase()}${t.slice(1)}.` : 'Nada mudou além do ruído normal de um treino para o outro.'}${pausa}`
}

function Comparacao({ medidas, de, para }) {
  return (
    <table className="tr-tab tr-comp">
      <thead><tr><th>Medida</th><th>{de}</th><th>{para}</th><th>Mudança</th></tr></thead>
      <tbody>
        {medidas.filter(m => m.dif !== null).map(m => {
          const tom = m.sinal > 0 ? 'favor' : m.sinal < 0 ? 'contra' : 'neutro'
          const v = m.abs ? `${m.dif > 0 ? '+' : ''}${numero(m.dif, m.casas)}` : `${m.dif > 0 ? '+' : ''}${numero(m.dif * 100)}%`
          return (
            <tr key={m.id}>
              <th scope="row" title={m.sobre}>{m.nome}</th>
              <td className="num">{escrever(m.id, m.antes)}</td>
              <td className="num forte">{escrever(m.id, m.agora)}</td>
              <td className={`num tr-tom-${tom}`}>{m.mudou ? v : 'igual'}{m.sinal ? <small> {m.sinal > 0 ? 'melhor' : 'pior'}</small> : null}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function Evolucao({ zonas, abrir }) {
  const { app } = useStatus()
  const { dados, dia } = app
  const tipos = useMemo(() => tiposComparaveis(dados, dia), [dados, dia])
  const [chave, setChave] = useState(null)
  const [medida, setMedida] = useState('eficiencia')
  const [volume, setVolume] = useState('min')
  const [contra, setContra] = useState('fase')
  const atual = tipos.find(t => t.chave === chave) || tipos[0]
  const e = useMemo(() => (atual ? evolucaoDe(dados, dia, atual.chave) : null), [dados, dia, atual])
  const semanas = useMemo(() => semanasDeTreino(dados, dia, 12, zonas), [dados, dia, zonas])
  const carga = useMemo(() => cargaDeTreino(dados, dia, zonas), [dados, dia, zonas])
  if (!atual) {
    return <Janela nome="Estou evoluindo?" ordem={0}><Vazio icone="treinos">Nenhum treino de 8 minutos ou mais no último ano.</Vazio></Janela>
  }
  const [titulo, tom] = VEREDITO[e.estado]
  const opMed = MEDIDAS_EVOLUCAO.filter(m => ['eficiencia', 'duracao', 'distancia', 'ritmo', 'queda', 'esforco'].includes(m.id)
    && e.sessoes.filter(t => ok(m.ler(t))).length >= 2)
  const med = opMed.find(m => m.id === medida) || opMed[0]
  const naFase = e.medidas.length > 0
  const ver = naFase && (contra === 'fase' || !e.retorno) ? 'fase' : e.retorno ? 'antes' : null
  return (
    <Janela nome="Estou evoluindo?" sub={`${nomeDe(atual.exemplo).toLowerCase()} ${ambienteDe(atual.exemplo)}`} className="tr-evo" ordem={0}
      acao={tipos.length > 1 ? (
        <Chaves rotulo="Tipo de treino" valor={atual.chave} onChange={setChave}
          opcoes={tipos.slice(0, 4).map(t => ({ id: t.chave, nome: `${nomeDe(t.exemplo)}${t.exemplo.local === 'Indoor' ? ' · dentro' : t.exemplo.local === 'Outdoor' ? ' · fora' : ''}` }))} />
      ) : null}>
      <div className="tr-evo-grade">
        <div className="tr-evo-ver">
          <strong className={`tr-veredito tr-tom-${tom}`}>{titulo}</strong>
          <p>{frase(e)}</p>
          <dl className="tr-fatos">
            <div><dt>Nesta fase</dt><dd>{e.sessoes.length} treinos desde {diaCurto(e.inicioFase || dia)}</dd></div>
            <div><dt>Carga em 7 dias</dt><dd>{numero(carga.aguda)} pts, {carga.texto}</dd></div>
          </dl>
          <p className="st-nota">Só comparo {nomeDe(atual.exemplo).toLowerCase()} {ambienteDe(atual.exemplo)} com outra igual. Carga = minutos × esforço (1 a 10).</p>
        </div>
        <div className="tr-evo-comp">
          {naFase && e.retorno ? (
            <Chaves rotulo="Comparar com" valor={ver} onChange={setContra}
              opcoes={[{ id: 'fase', nome: 'Começo da fase' }, { id: 'antes', nome: 'Antes da pausa' }]} />
          ) : null}
          {ver === 'fase' ? <Comparacao medidas={e.medidas} de={`${e.k} primeiros`} para={`${e.k} últimos`} />
            : ver === 'antes' ? <Comparacao medidas={e.retorno.medidas} de={`até ${diaAno(e.retorno.ate)}`} para="agora" />
              : <Vazio icone="tendencias">A comparação aparece com 6 treinos na mesma fase.</Vazio>}
        </div>
        <div className="tr-evo-graf">
          <div>
            {opMed.length > 1 ? <Chaves rotulo="Medida por treino" valor={med.id} onChange={setMedida}
              opcoes={opMed.map(m => ({ id: m.id, nome: { eficiencia: 'Fôlego', duracao: 'Duração', distancia: 'Distância', ritmo: 'Ritmo', queda: 'Recuperação', esforco: 'Esforço' }[m.id] }))} /> : null}
            {med ? <Sessoes key={atual.chave} valores={e.sessoes.map(t => ({ id: t.id, dia: t.inicio.slice(0, 10), valor: med.ler(t) }))}
              fmt={(v, curto) => escrever(med.id, v, curto)} aoEscolher={abrir} /> : null}
            {med ? <p className="st-nota">{med.nome}: {med.sobre}.</p> : null}
          </div>
          <div>
            <Chaves rotulo="Volume por semana" valor={volume} onChange={setVolume}
              opcoes={[{ id: 'min', nome: 'Minutos' }, { id: 'km', nome: 'Km' }, { id: 'sessoes', nome: 'Treinos' }, { id: 'carga', nome: 'Carga' }]} />
            <BarrasSemanas semanas={semanas} campo={volume} un={{ min: 'min', km: 'km', sessoes: 'treinos', carga: 'pts' }[volume]} casas={volume === 'km' ? 1 : 0} />
            <p className="st-nota">Todos os tipos de treino somados.</p>
          </div>
        </div>
      </div>
    </Janela>
  )
}

function numeros(t) {
  const n = (r, v, sub) => ({ r, v, sub })
  const u = (v, un, casas = 0) => `${numero(v, casas)} ${un}`
  const efic = metrosPorBatimento(t)
  const deriva = derivaCardiaca(t)
  return [
    n('Duração', relogioDe(t.duracaoS), t.pausadoS > 30 ? `mais ${relogioDe(t.pausadoS)} em pausa` : null),
    ok(t.distancia) && n('Distância', u(t.distancia, t.distanciaUnid || 'km', 2)),
    ritmoS(t) && n('Ritmo médio', ritmo(ritmoS(t))),
    ok(t.velocidadeKmh) && n('Velocidade', u(t.velocidadeKmh, 'km/h', 1), ok(t.velocidadeMaxKmh) ? `máx. ${numero(t.velocidadeMaxKmh, 1)}` : null),
    ok(t.energiaKcal) && n('Energia ativa', u(t.energiaKcal, 'kcal'), ok(t.energiaTotalKcal) ? `total ${numero(t.energiaTotalKcal)} kcal` : null),
    ok(t.fcMedia) && n('FC média', u(t.fcMedia, 'bpm'), ok(t.fcMin) && ok(t.fcMax) ? `de ${numero(t.fcMin)} a ${numero(t.fcMax)}` : null),
    ok(t.esforco) ? n('Esforço', `${numero(t.esforco)} de 10`, 'a sua nota') : ok(t.esforcoEstimado) && n('Esforço', `${numero(t.esforcoEstimado)} de 10`, 'estimado pelo relógio'),
    ok(t.cadencia) && n('Cadência', u(t.cadencia, 'ppm'), ok(t.passos) ? `${numero(t.passos)} passos` : null),
    efic && n('Fôlego', `${numero(efic, 2)} m`, 'por batimento'),
    ok(deriva) && n('Deriva da FC', `${deriva > 0 ? '+' : ''}${numero(deriva, 1)}%`, deriva > 8 ? 'cansou na 2ª metade' : deriva > 4 ? 'cansou um pouco' : 'fôlego constante'),
    ok(t.mets) && n('Intensidade', u(t.mets, 'MET', 1)),
    ok(t.subidaM) && n('Subida', u(t.subidaM, 'm'), ok(t.descidaM) ? `descida ${numero(t.descidaM)} m` : null),
    ok(t.bracadas) && n('Braçadas', numero(t.bracadas), ok(t.swolf) ? `SWOLF ${numero(t.swolf)}` : null),
    ok(t.tempC) && n('Clima', `${numero(t.tempC)} °C`, ok(t.umidade) ? `umidade ${numero(t.umidade)}%` : null),
  ].filter(Boolean)
}

function Zonas({ t, z }) {
  const tz = tempoPorZona(t, z)
  if (!tz) return null
  return (
    <section className="tr-bloco">
      <h4>Zonas de FC</h4>
      <ul className="tr-zonas">
        {[...tz].reverse().map(k => (
          <li key={k.n}>
            <span className="tr-z-nome"><i className={`z${k.n}`} />{k.n} · {k.nome}</span>
            <span className="tr-z-barra"><i className={`z${k.n}`} style={{ width: `${(k.fracao * 100).toFixed(1)}%` }} /></span>
            <span className="num">{k.seg ? relogioDe(k.seg) : '—'}</span>
            <small className="num">{k.de === null ? `até ${k.ate}` : k.ate === null ? `${k.de} ou mais` : `${k.de}–${k.ate - 1}`}</small>
          </li>
        ))}
      </ul>
      <p className="st-nota">FC máxima {z.fcMax} ({z.origem === 'idade' ? 'pela sua idade' : 'a maior vista em treino'}), repouso {numero(z.fcRepouso)}.{z.origem === 'vista' ? ' Com a data de nascimento em Idade biológica, as zonas ficam mais certas.' : ''}</p>
    </section>
  )
}

function Parciais({ t }) {
  if (!t.parciais || !t.parciais.length) return null
  const inteiros = t.parciais.filter(p => !p.parcial && ok(p.ritmoS))
  const melhor = inteiros.length > 1 ? Math.min(...inteiros.map(p => p.ritmoS)) : null
  const pior = Math.max(...t.parciais.map(p => p.ritmoS).filter(ok))
  return (
    <section className="tr-bloco">
      <h4>Parciais por km</h4>
      <table className="tr-tab">
        <thead><tr><th>Km</th><th>Tempo</th><th>Ritmo</th><th>FC</th><th>kcal</th></tr></thead>
        <tbody>
          {t.parciais.map(p => (
            <tr key={p.n}>
              <th scope="row" className="num">{p.parcial ? numero(p.km, 2) : p.n}</th>
              <td className="num">{relogioDe(p.seg)}</td>
              <td className={`num ${p.ritmoS === melhor ? 'tr-tom-favor' : ''}`}>
                <span className="tr-ritmo" style={{ '--r': ok(p.ritmoS) ? (0.35 + 0.65 * (p.ritmoS / pior)).toFixed(3) : 0 }}>{relogioDe(p.ritmoS)}</span>
              </td>
              <td className="num">{ok(p.fcMed) ? numero(p.fcMed) : '—'}</td>
              <td className="num">{ok(p.kcal) ? numero(p.kcal) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Recuperacao({ t }) {
  if (!ok(t.queda1min) && !ok(t.queda2min)) return null
  const q = t.queda1min
  return (
    <section className="tr-bloco">
      <h4>Recuperação da FC</h4>
      <div className="tr-rec">
        <div><b className="num">{ok(q) ? `−${numero(q)}` : '—'}</b><span>bpm em 1 min</span></div>
        <div><b className="num">{ok(t.queda2min) ? `−${numero(t.queda2min)}` : '—'}</b><span>bpm em 2 min</span></div>
      </div>
      <p className="st-nota">{ok(q) && q < 12 ? 'Queda pequena. Se você seguiu andando depois de encerrar, ela não vale: pare e fique quieto 1 minuto para medir.' : 'Quanto mais a FC cai logo depois do treino, melhor o condicionamento.'}</p>
    </section>
  )
}

function Detalhe({ t, zonas }) {
  const { app } = useStatus()
  const d = t.inicio.slice(0, 10)
  const curvas = useMemo(() => curvasDe(t), [t])
  const [qual, setQual] = useState('fc')
  const curva = curvas.find(c => c.id === qual) || curvas[0]
  const comp = useMemo(() => contraAnteriores(app.dados, t), [app.dados, t])
  const temRota = Array.isArray(t.rota) && t.rota.length > 1
  return (
    <Janela nome={nomeDe(t)} sub={`${semanaCurta(d)}, ${diaAno(d)} · ${hora(t.inicio)}${t.fim ? ` às ${hora(t.fim)}` : ''} · ${ambienteDe(t)}`} className="st-treino-det" ordem={1}
      acao={<button type="button" className="st-link" onClick={() => app.setDia(d)}>abrir o dia <Ic nome="dir" tam={13} /></button>}>
      <div className="tr-nums">
        {numeros(t).map(n => (
          <div key={n.r} className="st-treino-num"><span>{n.r}</span><b className="num">{n.v}</b>{n.sub ? <small>{n.sub}</small> : null}</div>
        ))}
      </div>
      {curva ? (
        <section className="tr-bloco tr-curva">
          {curvas.length > 1 ? <Chaves rotulo="Curva do treino" valor={curva.id} onChange={setQual} opcoes={curvas.map(c => ({ id: c.id, nome: c.nome }))} /> : <h4>{curva.nome}</h4>}
          <CurvaTreino key={`${t.id}-${curva.id}`} curva={curva} zonas={zonas && zonas.zonas} duracao={t.duracaoS} />
        </section>
      ) : <Vazio icone="pulso">Este treino veio do histórico do app Saúde, que só traz o resumo: sem curva por minuto.</Vazio>}
      <div className="tr-blocos">
        <Zonas t={t} z={zonas} />
        <Parciais t={t} />
        <Recuperacao t={t} />
        {comp ? (
          <section className="tr-bloco tr-contra">
            <h4>Contra os {comp.n} anteriores iguais</h4>
            <Comparacao medidas={comp.medidas} de="normal" para="este" />
          </section>
        ) : null}
        {temRota ? (
          <section className="tr-bloco">
            <h4>Rota</h4>
            <Rota key={t.id} pontos={t.rota} />
            <p className="st-nota"><i className="st-rota-leg-ini" /> início · <i className="st-rota-leg-fim" /> fim · desenhada sem mapa, nada sai da máquina</p>
          </section>
        ) : null}
      </div>
    </Janela>
  )
}

function Recordes({ chave, exemplo, abrir }) {
  const { app } = useStatus()
  const rs = useMemo(() => recordesDe(app.dados, app.dia, chave), [app.dados, app.dia, chave])
  if (!rs.length) return null
  return (
    <Janela nome="Recordes" sub={`${nomeDe(exemplo).toLowerCase()} ${ambienteDe(exemplo)}`} ordem={2}>
      <ul className="tr-recordes">
        {rs.map(r => (
          <li key={r.nome}><button type="button" onClick={() => abrir(r.id)}>
            <span>{r.nome}</span><b className="num">{recorde(r)}</b><small>{diaAno(r.dia)}</small>
          </button></li>
        ))}
      </ul>
    </Janela>
  )
}

function Condicionamento() {
  const { app } = useStatus()
  const { dados, dia } = app
  const vo2 = medidasAvulsas(dados, 'vo2max')
  const peso = medidasAvulsas(dados, 'pesoKg')
  const v = (dados.dias[dia] || {}).esforco
  const base = baseDia(dados, 'esforco', dia)
  const lista = (nome, ms, un) => (
    <div className="st-avulsa">
      <span className="st-avulsa-nome">{nome}</span>
      <span className="st-avulsa-qtd">{ms.length ? `${ms.length} ${ms.length === 1 ? 'medida' : 'medidas'}` : 'nenhuma medida'}{nome === 'VO₂ máx' && ms.length < 6 ? ': pouco para tendência' : ''}</span>
      <ul>{ms.slice(-6).reverse().map(m => <li key={m.dia}><span className="num">{diaAno(m.dia)}</span><b className="num">{numero(m.valor, 1)}</b><small>{un}</small></li>)}</ul>
    </div>
  )
  return (
    <Janela nome="Condicionamento" sub="medidas avulsas" className="st-condic" ordem={3}>
      <LinhaStatus rotulo="Esforço físico do dia" valor={fmtValor('esforco', v)} normal={base ? fmtValor('esforco', base.mediana) : null}
        z={base ? afastamento(v, base) : null} leitura="média de MET do dia, medida pelo relógio" />
      <div className="st-avulsas">{lista('VO₂ máx', vo2, 'ml/kg·min')}{lista('Peso', peso, 'kg')}</div>
      <p className="st-nota tr-dica">O relógio só estima o VO₂ máx em caminhada, trilha ou corrida ao ar livre de 20 min. Esteira não gera medida.</p>
    </Janela>
  )
}

export function Treinos() {
  const { app } = useStatus()
  const { dados, dia, hoje } = app
  const nascimento = app.diario && app.diario.perfil && app.diario.perfil.nascimento
  const lista = useMemo(() => [...(dados.treinos || [])].sort((a, b) => (a.inicio < b.inicio ? 1 : -1)), [dados])
  const [escolhido, setEscolhido] = useState(null)
  const padrao = lista.find(t => t.inicio.slice(0, 10) <= dia) || lista[0]
  const t = lista.find(x => x.id === escolhido) || padrao
  const zonasHoje = useMemo(() => zonasDe(dados, dia, nascimento), [dados, dia, nascimento])
  const diaT = t && t.inicio.slice(0, 10)
  const zonasT = useMemo(() => (diaT ? zonasDe(dados, diaT, nascimento) : null), [dados, diaT, nascimento])
  const parado = lista.length ? diasDeDistancia(lista[0].inicio.slice(0, 10), hoje) : 0
  if (!lista.length) return <div className="st-janela-area"><Janela nome="Treinos"><Vazio icone="treinos">Nenhum treino registrado ainda.</Vazio></Janela></div>
  return (
    <div className="st-janela-area">
      <Evolucao zonas={zonasHoje} abrir={setEscolhido} />
      <div className="st-treinos">
        <Janela nome="Treinos" sub={`${lista.length}, desde ${diaAno(lista[lista.length - 1].inicio.slice(0, 10))}`} className="st-treinos-lista" corpo={false} ordem={1}>
          {parado > 30 ? <p className="st-nota st-treinos-aviso">O último treino registrado foi há {parado} dias.</p> : null}
          <ul className="st-lista-treinos">
            {lista.map(x => (
              <li key={x.id}>
                <button type="button" className={x === t ? 'ativo' : ''} onClick={() => setEscolhido(x.id)} aria-pressed={x === t}>
                  <span className="st-lt-data num">{diaAno(x.inicio.slice(0, 10))}</span>
                  <span className="st-lt-nome">{nomeDe(x)}{Array.isArray(x.rota) && x.rota.length > 1 ? <Ic nome="rota" tam={14} className="st-lt-rota" /> : null}</span>
                  <span className="st-lt-dados num">
                    {duracaoH(x.duracaoS / 3600)}{ok(x.distancia) ? ` · ${numero(x.distancia, 1)} km` : ''}{ok(x.fcMedia) ? ` · ${numero(x.fcMedia)} bpm` : ''}
                  </span>
                  <span className="st-lt-kcal num">{ok(x.energiaKcal) ? `${numero(x.energiaKcal)} kcal` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        </Janela>
        <div className="st-treinos-lado">
          <Detalhe t={t} zonas={zonasT} />
          <div className="tr-par">
            <Recordes chave={chaveDe(t)} exemplo={t} abrir={setEscolhido} />
            <Condicionamento />
          </div>
        </div>
      </div>
    </div>
  )
}
