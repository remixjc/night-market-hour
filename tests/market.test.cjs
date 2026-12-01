const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { Script, runInNewContext } = require('node:vm');

const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const modelSource = html.match(/<script id="market-model">([\s\S]*?)<\/script>/)[1];
const {
  newGame, startService, advanceService, setPrice, decideOrder, nextStage, NIGHTS, CHECKOUT_TIME
} = runInNewContext(modelSource + '\n({newGame, startService, advanceService, setPrice, decideOrder, nextStage, NIGHTS, CHECKOUT_TIME})');

test('the runtime parses as a standalone HTML game', () => {
  for (const [, script] of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) {
    assert.doesNotThrow(() => new Script(script));
  }
  assert.doesNotMatch(html, /<(?:script|img|link)\b[^>]+(?:src|href)=/i);
});

test('an arriving customer keeps the quoted price while later customers see one change', () => {
  const game = newGame();
  assert.equal(startService(game, 14, 10), true);
  const [first, second] = game.service.schedule;
  const [arrival] = advanceService(game, first.at);
  assert.equal(arrival.type, 'guest');
  assert.equal(arrival.price, 10);
  assert.equal(game.cash, 64);
  assert.equal(setPrice(game, 10), false);
  assert.equal(setPrice(game, 8), true);
  assert.equal(setPrice(game, 12), false);

  const [sale] = advanceService(game, CHECKOUT_TIME);
  assert.equal(sale.type, 'sale');
  assert.equal(sale.revenue, first.quantity * 10);
  const [nextArrival, nextSale] = advanceService(game, second.at - first.at);
  assert.equal(nextArrival.price, 8);
  assert.equal(nextSale.revenue, second.quantity * 8);
});

test('a group offer stops time, consumes inventory once, and can wait through a pause', () => {
  const game = newGame();
  startService(game, 14, 10);
  const offer = advanceService(game, 60_000).at(-1);
  assert.equal(offer.type, 'offer');
  assert.equal(game.service.elapsed, offer.guest.at);
  const [cash, inventory] = [game.cash, game.inventory];

  game.service.paused = true;
  assert.equal(decideOrder(game, true), null);
  assert.equal(setPrice(game, 12), false);
  game.service.paused = false;
  assert.equal(advanceService(game, 3000).length, 0);
  assert.equal(game.service.elapsed, offer.at);

  const order = decideOrder(game, true);
  assert.equal(order.type, 'group-sale');
  assert.equal(game.cash, cash + order.revenue);
  assert.equal(game.inventory, inventory - offer.guest.quantity);
  assert.equal(decideOrder(game, true), null);
});

test('a short sale reports bought and missing quantities, and a group order short of stock can be declined', () => {
  const game = newGame(2);
  startService(game, 8, 10);
  const offer = advanceService(game, 60_000).at(-1);
  assert.equal(offer.type, 'offer');
  const cash = game.cash;
  assert.equal(decideOrder(game, true), null);
  assert.equal(decideOrder(game, false).type, 'declined');
  assert.equal(game.cash, cash);

  const events = advanceService(game, 60_000);
  const partial = events.find(event => event.type === 'short' && event.bought > 0);
  assert(partial);
  assert.equal(partial.bought + partial.missing, partial.guest.quantity);
  assert.equal(partial.revenue, partial.price * partial.bought);
  assert.equal(game.inventory, 0);
});

test('all scenario and price combinations can close three rounds with balanced cash and stock', () => {
  for (let night = 0; night < NIGHTS.length; night++) {
    for (const stock of [0, 8, 14, 20]) {
      for (const price of [8, 10, 12]) {
        const game = newGame(night);
        for (let round = 0; round < 3; round++) {
          const [cash, inventory] = [game.cash, game.inventory];
          const purchase = cash >= stock * 4 ? stock : 0;
          assert.equal(startService(game, purchase, price), true);
          assert.equal(advanceService(game, 60_000).at(-1).type, 'offer');
          if (!decideOrder(game, round !== 1)) decideOrder(game, false);
          advanceService(game, 60_000);
          assert.equal(game.stage, 'receipt');
          const receipt = game.receipts[round];
          assert.equal(game.inventory, inventory + purchase - receipt.orderSold - receipt.walkInSold);
          assert.equal(game.cash, cash - receipt.expense + receipt.orderRevenue + receipt.walkInRevenue);
          assert.equal(game.cash, cash + receipt.net);
          assert(game.cash >= 0 && game.inventory >= 0);
          nextStage(game);
        }
        assert.equal(game.stage, 'result');
        assert.equal(game.cash - 120, game.receipts.reduce((sum, receipt) => sum + receipt.net, 0));
      }
    }
  }
});
