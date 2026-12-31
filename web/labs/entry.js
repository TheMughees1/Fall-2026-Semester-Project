import { laboratory } from './index.js'
import { reset } from '../ui.js'
function show() {
  reset()
  laboratory(location.hash.slice(1).split('/')[1], true)
}
window.addEventListener('hashchange', show)
show()
