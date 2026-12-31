import { flights } from './flights.js'
import { $, on, modal, esc, data, textFile } from './ui.js'
import QRCode from 'qrcode-generator'
function pair() {
  const address = location.origin + location.pathname
  const qr = QRCode(0, 'M')
  qr.addData(address)
  qr.make()
  modal(`<h2>Pair your phone</h2><p>Use the same trusted Wi-Fi on your computer and phone. Scan this temporary address with your phone camera.</p>
 <div style="display:flex;justify-content:center">${qr.createSvgTag({ cellSize: 5, margin: 20, scalable: false })}</div>
 <p style="overflow-wrap:anywhere">${esc(address)}</p><p class="small">Keep the launcher open. This link only serves the flight viewer and expires when the launcher closes.</p>`)
}
on('pair', pair)
on('credits', () => textFile('Flight-credits.txt', new TextDecoder().decode(data('credits'))))
flights()
