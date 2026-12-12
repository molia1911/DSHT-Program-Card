import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

import { buildDeclarativeOpeningBrowserClient } from "../build-client.mjs";

test("declarative opening browser bundle registers the continuous opening flow", async () => {
  const source = await buildDeclarativeOpeningBrowserClient({
    gameModeName: "opening",
    openingSetupEnabled: true,
  });
  assert.doesNotMatch(source, /^\s*(?:import|export)\s/m);
  assert.match(source, /registerOpeningSetupGateClient/);
  assert.match(source, /registerOpeningFlowOverlay/);
  assert.match(source, /Stage 01 \/ Opening Mode/);
  assert.match(source, /Stage 03 \/ Starting Package/);
  assert.match(source, /Stage 04 \/ Opening Text/);
  assert.match(source, /openGameplayView:/);
  assert.match(source, /op: "analyzeOpening"/);
  assert.match(source, /op: "saveSceneDraft"/);
  assert.match(source, /op: "readOpeningDraft"/);
  assert.match(source, /op: "saveOpeningDraft"/);
  assert.doesNotMatch(source, /registerOpeningWorkspaceView/);
  assert.doesNotMatch(source, /dsh-tavern-game-page > \.page-nav button/);

  let loaded;
  vm.runInNewContext(source, {
    window: {
      __ModuleLoader__: {
        load(value) {
          loaded = value;
        },
      },
    },
    console,
    setInterval() {
      return { unref() {} };
    },
    clearInterval() {},
  });
  const React = {
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
    useState(value) { return [value, () => {}]; },
    useEffect() {},
    useRef(value) { return { current: value }; },
  };
  const browserModule = loaded.factory(() => React);
  let panel;
  const dispose = browserModule.apply({
    tavernUi: {
      async callHost(name, input) {
        assert.equal(name, "dsht-program-card/opening-settings");
        assert.equal(input.op, "get");
        return {
          openingSetupEnabled: true,
          active: true,
          persisted: true,
          error: null,
          cards: [{
            cardId: "card-a",
            name: "Card A",
            revision: 1,
            linked: true,
            openingSetupState: "ready",
          }],
          cardsError: null,
        };
      },
      registerPanel(value) {
        panel = value;
        return () => {};
      },
      registerStartGroup() {
        return () => {};
      },
      getCurrentGameId() {
        return null;
      },
    },
  });
  assert.equal(browserModule.name, "dsht-program-card");
  assert.deepEqual([...browserModule.inject], ["tavernUi"]);
  assert.equal(panel.id, "opening-setup");
  assert.equal(typeof dispose, "function");
  dispose();
});
