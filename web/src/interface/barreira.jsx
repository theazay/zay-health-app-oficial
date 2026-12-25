// Um pedaço que quebra ao desenhar não leva a tela inteira junto. `chave`: o que ele mostra (o dia, por exemplo). Quando ela
// muda, o pedaço que tinha quebrado é tentado de novo; o que estava inteiro segue na tela, com o foco e o que a pessoa abriu nele.
import React, { Component } from 'react'

export default class Barreira extends Component {
  state = { erro: null }
  static getDerivedStateFromError(erro) { return { erro } }
  componentDidUpdate(antes, estadoAntes) {
    const { erro } = this.state
    if (erro && erro === estadoAntes.erro && antes.chave !== this.props.chave) this.setState({ erro: null })
  }
  render() {
    if (!this.state.erro) return this.props.children
    return this.props.quebrou ? this.props.quebrou(this.state.erro) : <p className="z-p z-fraco">Esta parte não pôde ser desenhada. Os dados estão intactos; recarregar costuma resolver.</p>
  }
}
