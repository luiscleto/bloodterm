// A page whose terminal comes from React. react.mjs bundles it and renders into it.
import { Component, StrictMode, createElement, createRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Terminal } from '../web/react.js'
class Boundary extends Component {
  state = {}
  static getDerivedStateFromError = (e) => ({ failed: e.message })
  render() { return this.state.failed ?? this.props.children }
}
const root = createRoot(document.getElementById('a'))
window.ref = createRef()
window.opened = []
// Without props the terminal goes.
window.render = (props) => root.render(createElement(StrictMode, null, createElement(Boundary, null, props &&
  createElement(Terminal, { ref, wasm: '/web/bloodterm.wasm', className: 'mine', style: { height: 280 }, onReady: (t) => opened.push(t === ref.current), ...props }))))
window.ready = true
