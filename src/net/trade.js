// A two-player session: share villages, make offers and settle trades.
// `link.send` delivers a message to the other player; `game` supplies the state.
import { GOODS } from '../sim/data.js';
import { adjust } from '../sim/game.js';
import { GREETINGS, PROTOCOL, readOffer, readSnapshot, snapshot } from './protocol.js';

export class Session {
  constructor({ send, game, name, onChange }) {
    Object.assign(this, { send, game, name, onChange });
    this.partner = null;
    this.outgoing = null;
    this.incoming = null;
    this.held = null; // what I set aside while waiting for the seller or buyer
    this.news = [];
    this.count = 0;
  }

  say(text) {
    this.news.unshift(text);
    this.news.length = Math.min(this.news.length, 8);
    this.onChange();
  }

  hello() {
    this.send({ t: 'village', village: snapshot(this.game(), this.name()) });
  }

  greet(i) {
    if (!GREETINGS[i]) return;
    this.send({ t: 'greet', i });
    this.say(`You: ${GREETINGS[i]}`);
  }

  // Do I have what my side of this trade needs?
  canPay(side, offer) {
    const s = this.game();
    return side === 'sell' ? Math.floor(s.stock[offer.good]) >= offer.kg : s.money >= offer.price;
  }

  move(side, offer, sign = 1) {
    if (side === 'sell') adjust(this.game(), { good: offer.good, kg: -offer.kg * sign });
    else adjust(this.game(), { money: -offer.price * sign });
  }

  receive(side, offer) {
    if (side === 'sell') adjust(this.game(), { money: offer.price });
    else adjust(this.game(), { good: offer.good, kg: offer.kg });
  }

  offer(side, good, kg, price) {
    if (this.outgoing) return { ok: false, reason: 'Wait for a reply to your last offer' };
    const offer = readOffer({ id: `${PROTOCOL}-${Date.now()}-${this.count += 1}`, side, good, kg, price });
    if (!offer) return { ok: false, reason: 'Enter an amount and a price' };
    if (!this.canPay(side, offer)) return { ok: false, reason: side === 'sell' ? 'You do not have that much in store' : 'You do not have that much money' };
    this.outgoing = offer;
    this.send({ t: 'offer', offer });
    this.say(`You offered to ${side} ${kg} kg of ${GOODS[good].name}`);
    return { ok: true };
  }

  // Accepting sets my side aside, then waits for the other player to confirm.
  accept() {
    const offer = this.incoming;
    if (!offer || this.held) return { ok: false, reason: 'No offer to accept' };
    const side = offer.side === 'sell' ? 'buy' : 'sell';
    if (!this.canPay(side, offer)) return { ok: false, reason: side === 'sell' ? 'You do not have that much in store' : 'You do not have enough money' };
    this.move(side, offer);
    this.held = { side, offer };
    this.send({ t: 'accept', id: offer.id });
    this.onChange();
    return { ok: true };
  }

  decline() {
    if (!this.incoming || this.held) return;
    this.send({ t: 'decline', id: this.incoming.id });
    this.incoming = null;
    this.onChange();
  }

  release() {
    if (this.held) this.move(this.held.side, this.held.offer, -1);
    this.held = null;
  }

  close() {
    this.release();
    this.partner = null;
    this.incoming = null;
    this.outgoing = null;
  }

  handle(message) {
    switch (message?.t) {
      case 'village': {
        const village = readSnapshot(message.village);
        if (!village) return;
        const first = !this.partner;
        this.partner = village;
        if (first) this.say(`${village.name} is connected`);
        else this.onChange();
        break;
      }
      case 'greet':
        if (GREETINGS[message.i]) this.say(`${this.partner?.name ?? 'Friend'}: ${GREETINGS[message.i]}`);
        break;
      case 'offer': {
        const offer = readOffer(message.offer);
        if (!offer || this.held) return;
        this.incoming = offer;
        this.say(`${this.partner?.name ?? 'Friend'} made you an offer`);
        break;
      }
      case 'accept': {
        const offer = this.outgoing;
        if (!offer || offer.id !== message.id) return this.send({ t: 'cancel', id: message.id });
        this.outgoing = null;
        if (!this.canPay(offer.side, offer)) {
          this.send({ t: 'cancel', id: offer.id });
          this.say('Trade cancelled: you no longer have enough');
          break;
        }
        this.move(offer.side, offer);
        this.receive(offer.side, offer);
        this.send({ t: 'done', id: offer.id });
        this.say('Trade complete');
        break;
      }
      case 'done':
        if (this.held?.offer.id !== message.id) return;
        this.receive(this.held.side, this.held.offer);
        this.held = null;
        this.incoming = null;
        this.say('Trade complete');
        break;
      case 'cancel':
        if (this.held?.offer.id !== message.id) return;
        this.release();
        this.incoming = null;
        this.say('The trade was cancelled');
        break;
      case 'decline':
        if (this.outgoing?.id !== message.id) return;
        this.outgoing = null;
        this.say('Your offer was declined');
        break;
      default:
        break;
    }
    return undefined;
  }
}
