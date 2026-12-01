/* The opponent-model features now live in the app (js/oppmodel.js), so the lab and the coach use exactly
 * the same code. This file re-exports them for the lab scripts. */
require('../js/oppmodel.js');
const { readyFeatures, tileFeatures, opponentFacts } = globalThis.MJ.OppModel;
module.exports = { readyFeatures, tileFeatures, opponentFacts };
